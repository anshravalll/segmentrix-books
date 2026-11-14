import os
import tempfile
from datetime import date, timedelta

import pytest

os.environ["DATABASE_URL"] = f"sqlite:///{tempfile.mkdtemp()}/test.db"

from fastapi.testclient import TestClient  # noqa: E402

from app import gst  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def api():
    with TestClient(app) as c:
        c.put("/api/business", json={
            "name": "Segmentrix Solutions LLP", "state": "Gujarat", "state_code": "24",
            "invoice_prefix": "PSI", "proforma_prefix": "PI",
        }).raise_for_status()
        yield c


def make_client(api, **kw):
    body = {"name": "RENEE COSMETICS PRIVATE LIMITED", "state": "Gujarat", "state_code": "24",
            "gstin": "24aajcr8656b1za"} | kw
    r = api.post("/api/clients", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def invoice_body(client_id, **kw):
    return {
        "client_id": client_id,
        "issue_date": "2026-10-31",
        "items": [{"name": "Wondersoft Integration", "hsn_sac": "998314", "quantity": 1,
                   "unit": "JOB", "rate": 124800, "gst_rate": 18}],
    } | kw


def test_fiscal_year():
    assert gst.fiscal_year(date(2026, 10, 31)) == "26-27"
    assert gst.fiscal_year(date(2027, 3, 31)) == "26-27"
    assert gst.fiscal_year(date(2027, 4, 1)) == "27-28"


def test_same_state_invoice_matches_sample_pdf(api):
    client = make_client(api)
    assert client["gstin"] == "24AAJCR8656B1ZA"
    r = api.post("/api/invoices", json=invoice_body(client["id"], number="PSI/26-27/00029"))
    assert r.status_code == 201, r.text
    inv = r.json()
    assert inv["supply_type"] == "intra"
    assert (inv["subtotal"], inv["cgst"], inv["sgst"], inv["igst"]) == (124800, 11232, 11232, 0)
    assert inv["total"] == 147264
    # the next number continues the series
    nxt = api.get("/api/invoices/next-number", params={"issue_date": "2026-11-12"}).json()
    assert nxt["number"] == "PSI/26-27/00030"


def test_other_state_uses_igst_and_duplicate_number_is_rejected(api):
    client = make_client(api, name="TAM Media Research Pvt. Ltd.", state="Maharashtra", state_code="27")
    inv = api.post("/api/invoices", json=invoice_body(client["id"])).json()
    assert inv["supply_type"] == "inter"
    assert inv["igst"] == 22464 and inv["cgst"] == 0
    clash = api.post("/api/invoices", json=invoice_body(client["id"], number=inv["number"]))
    assert clash.status_code == 409


def test_payments_drive_status_and_statement(api):
    client = make_client(api, name="Atlanta Electricals")
    due = (date.today() + timedelta(days=10)).isoformat()
    inv = api.post("/api/invoices", json=invoice_body(
        client["id"], issue_date=date.today().isoformat(), due_date=due)).json()
    assert inv["status"] == "unpaid"
    api.post(f"/api/invoices/{inv['id']}/payments",
             json={"paid_on": date.today().isoformat(), "amount": 100000}).raise_for_status()
    assert api.get(f"/api/invoices/{inv['id']}").json()["status"] == "partial"
    api.post(f"/api/invoices/{inv['id']}/payments",
             json={"paid_on": date.today().isoformat(),
                   "amount": 34784, "tds": 12480}).raise_for_status()
    full = api.get(f"/api/invoices/{inv['id']}").json()
    assert full["status"] == "paid" and full["balance"] == 0
    stmt = api.get(f"/api/clients/{client['id']}/statement").json()
    assert stmt["balance"] == 0 and stmt["lines"][-1]["balance"] == 0
    listed = api.get("/api/clients", params={"q": "atlanta"}).json()
    assert listed[0]["outstanding"] == 0 and listed[0]["invoice_count"] == 1


def test_overdue_and_summary(api):
    client = make_client(api, name="Falsan Industrial")
    api.post("/api/invoices", json=invoice_body(
        client["id"], issue_date="2026-09-30", due_date="2026-10-15")).raise_for_status()
    rows = api.get("/api/invoices", params={"status": "overdue", "client_id": client["id"]}).json()
    assert len(rows) == 1
    s = api.get("/api/invoices/summary").json()
    assert s["overdue_count"] >= 1 and s["overdue"] >= 147264


def test_proforma_series_and_conversion(api):
    client = make_client(api, name="Electrical Research and Development Association")
    pi = api.post("/api/invoices", json=invoice_body(client["id"], doc_type="proforma")).json()
    assert pi["number"].startswith("PI/26-27/") and pi["status"] == "open"
    inv = api.post(f"/api/invoices/{pi['id']}/convert").json()
    assert inv["doc_type"] == "invoice" and inv["converted_from_id"] == pi["id"]
    assert api.get(f"/api/invoices/{pi['id']}").json()["status"] == "converted"
    assert api.post(f"/api/invoices/{pi['id']}/convert").status_code == 409


def test_delete_restore_and_client_guard(api):
    client = make_client(api, name="Temp Client")
    inv = api.post("/api/invoices", json=invoice_body(client["id"])).json()
    assert api.delete(f"/api/clients/{client['id']}").status_code == 409
    api.delete(f"/api/invoices/{inv['id']}").raise_for_status()
    deleted = api.get("/api/invoices", params={"deleted": True}).json()
    assert any(r["id"] == inv["id"] for r in deleted)
    api.post(f"/api/invoices/{inv['id']}/restore").raise_for_status()
    api.post(f"/api/clients/{client['id']}/archive").raise_for_status()
    archived = api.get("/api/clients", params={"status": "archived"}).json()
    assert [c["name"] for c in archived] == ["Temp Client"]

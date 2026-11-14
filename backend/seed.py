"""Load a starting business profile, clients and invoices from a JSON file.

    python seed.py seed_data.json

The JSON has three optional keys: "business" (fields of Business),
"clients" (list of client fields) and "invoices" (list of invoice bodies
where "client" is the client's name instead of client_id). Existing clients
with the same name and invoices with the same number are skipped.
"""

import json
import sys

from sqlmodel import Session, select

from app.db import engine, init_db
from app.models import Client, Invoice
from app.schemas import BusinessIn, ClientIn, InvoiceIn
from app.services import apply_invoice, get_business


def main(path: str) -> None:
    data = json.load(open(path, encoding="utf-8"))
    init_db()
    with Session(engine) as s:
        if "business" in data:
            biz = get_business(s)
            for k, v in BusinessIn(**(biz.model_dump() | data["business"])).model_dump().items():
                setattr(biz, k, v)
            s.add(biz)
            s.commit()
            print("business profile saved")
        by_name = {c.name: c for c in s.exec(select(Client)).all()}
        for raw in data.get("clients", []):
            if raw["name"] in by_name:
                continue
            c = Client(**ClientIn(**raw).model_dump())
            s.add(c)
            s.commit()
            s.refresh(c)
            by_name[c.name] = c
            print("client added:", c.name)
        for raw in data.get("invoices", []):
            raw = dict(raw)
            client = by_name[raw.pop("client")]
            exists = s.exec(select(Invoice).where(Invoice.number == raw.get("number"))).first()
            if exists:
                continue
            inv = apply_invoice(s, None, InvoiceIn(client_id=client.id, **raw))
            print("invoice added:", inv.number)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "seed_data.json")

"""Load a business profile, clients, contacts, invoices and payments from JSON.

    python seed.py                      # loads seed_data.json (fictional demo data)
    python seed.py seed_data.local.json # your own private data (gitignored)

Keys, all optional:
  "business"  fields of Business
  "clients"   client fields, plus "contacts": [ContactIn, ...] and "archived": true
  "invoices"  invoice bodies where "client" is the client's name instead of client_id,
              plus "payments": [PaymentIn, ...], "cancelled": true, "deleted": true and
              "from_proforma": "<proforma number>" to record a proforma -> invoice conversion.
              List a proforma before the invoice made from it.

Clients that already exist (same name) and invoices with a number already in use for
that document type are skipped, so running it twice is safe.
"""

import json
import sys

from sqlmodel import Session, select

from app.db import engine, init_db
from app.models import Client, Contact, Invoice, Payment
from app.schemas import BusinessIn, ClientIn, ContactIn, InvoiceIn, PaymentIn
from app.services import apply_invoice, get_business


def main(path: str) -> None:
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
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
            raw = dict(raw)
            contacts = raw.pop("contacts", [])
            archived = raw.pop("archived", False)
            if raw["name"] in by_name:
                continue
            c = Client(**ClientIn(**raw).model_dump(), archived=archived)
            s.add(c)
            s.commit()
            s.refresh(c)
            for ct in contacts:
                s.add(Contact(client_id=c.id, **ContactIn(**ct).model_dump()))
            s.commit()
            by_name[c.name] = c
            print("client added:", c.name, f"({len(contacts)} contacts)")

        for raw in data.get("invoices", []):
            raw = dict(raw)
            client = by_name[raw.pop("client")]
            payments = raw.pop("payments", [])
            cancelled = raw.pop("cancelled", False)
            deleted = raw.pop("deleted", False)
            from_proforma = raw.pop("from_proforma", None)
            doc_type = raw.get("doc_type", "invoice")
            exists = s.exec(
                select(Invoice).where(Invoice.doc_type == doc_type, Invoice.number == raw.get("number"))
            ).first()
            if exists:
                continue
            inv = apply_invoice(s, None, InvoiceIn(client_id=client.id, **raw))
            for p in payments:
                s.add(Payment(invoice_id=inv.id, **PaymentIn(**p).model_dump()))
            inv.cancelled = cancelled
            inv.deleted = deleted
            if from_proforma:
                src = s.exec(
                    select(Invoice).where(Invoice.doc_type == "proforma", Invoice.number == from_proforma)
                ).one()
                inv.converted_from_id = src.id
                src.converted_to_id = inv.id
                s.add(src)
            s.add(inv)
            s.commit()
            print(f"{doc_type} added:", inv.number, f"({len(payments)} payments)" if payments else "")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "seed_data.json")

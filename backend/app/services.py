"""Shared logic: business profile, numbering, status, invoice assembly."""

from collections import defaultdict
from datetime import date

from fastapi import HTTPException
from sqlalchemy import func
from sqlmodel import Session, select

from . import gst
from .models import Business, Client, Invoice, InvoiceItem, Payment, utcnow
from .schemas import InvoiceIn, InvoiceListOut, InvoiceOut, ItemOut, PaymentOut

SNAPSHOT_CLIENT_FIELDS = (
    "name", "gstin", "pan", "street", "city", "state", "state_code", "pincode",
    "country", "email", "phone", "show_email_on_invoice", "show_phone_on_invoice",
    "tax_treatment", "entity_type",
)


def get_business(session: Session) -> Business:
    biz = session.get(Business, 1)
    if biz is None:
        biz = Business(id=1)
        session.add(biz)
        session.commit()
        session.refresh(biz)
    return biz


def prefix_for(biz: Business, doc_type: str) -> str:
    return biz.proforma_prefix if doc_type == "proforma" else biz.invoice_prefix


def next_number(session: Session, doc_type: str, issue_date: date) -> tuple[str, str, int]:
    biz = get_business(session)
    fy = gst.fiscal_year(issue_date)
    current = session.exec(
        select(func.max(Invoice.sequence)).where(
            Invoice.doc_type == doc_type, Invoice.fiscal_year == fy
        )
    ).one()
    seq = (current or 0) + 1
    return gst.format_number(prefix_for(biz, doc_type), fy, seq), fy, seq


def settled_amounts(session: Session, invoice_ids: list[int]) -> dict[int, tuple[float, date | None]]:
    """invoice_id -> (amount + tds settled, last payment date)."""
    out: dict[int, tuple[float, date | None]] = defaultdict(lambda: (0.0, None))
    if not invoice_ids:
        return out
    rows = session.exec(
        select(
            Payment.invoice_id,
            func.sum(Payment.amount + Payment.tds),
            func.max(Payment.paid_on),
        )
        .where(Payment.invoice_id.in_(invoice_ids))
        .group_by(Payment.invoice_id)
    ).all()
    for inv_id, total, last in rows:
        out[inv_id] = (round(float(total or 0), 2), last)
    return out


def status_of(inv: Invoice, paid: float, today: date | None = None) -> str:
    today = today or date.today()
    if inv.cancelled:
        return "cancelled"
    if inv.doc_type == "proforma":
        return "converted" if inv.converted_to_id else "open"
    if inv.total > 0 and paid >= inv.total - 0.005:
        return "paid"
    if inv.due_date and inv.due_date < today:
        return "overdue"
    if paid > 0:
        return "partial"
    return "unpaid"


def to_list_out(inv: Invoice, paid: float, last_paid: date | None) -> InvoiceListOut:
    return InvoiceListOut(
        id=inv.id,
        doc_type=inv.doc_type,
        number=inv.number,
        client_id=inv.client_id,
        client_name=inv.client_snapshot.get("name", ""),
        issue_date=inv.issue_date,
        due_date=inv.due_date,
        currency=inv.currency,
        subtotal=inv.subtotal,
        total=inv.total,
        paid=paid,
        balance=round(max(inv.total - paid, 0), 2) if inv.doc_type == "invoice" and not inv.cancelled else 0,
        status=status_of(inv, paid),
        last_paid_on=last_paid,
        deleted=inv.deleted,
    )


def to_full_out(session: Session, inv: Invoice) -> InvoiceOut:
    items = session.exec(
        select(InvoiceItem).where(InvoiceItem.invoice_id == inv.id).order_by(InvoiceItem.position)
    ).all()
    payments = session.exec(
        select(Payment).where(Payment.invoice_id == inv.id).order_by(Payment.paid_on, Payment.id)
    ).all()
    paid = round(sum(p.amount + p.tds for p in payments), 2)
    last = max((p.paid_on for p in payments), default=None)
    base = to_list_out(inv, paid, last)
    return InvoiceOut(
        **base.model_dump(),
        fiscal_year=inv.fiscal_year,
        client_snapshot=inv.client_snapshot,
        business_snapshot=inv.business_snapshot,
        po_number=inv.po_number,
        po_date=inv.po_date,
        place_of_supply=inv.place_of_supply,
        supply_type=inv.supply_type,
        notes_title=inv.notes_title,
        notes=inv.notes,
        terms=inv.terms,
        show_bank_details=inv.show_bank_details,
        cgst=inv.cgst,
        sgst=inv.sgst,
        igst=inv.igst,
        cancelled=inv.cancelled,
        converted_from_id=inv.converted_from_id,
        converted_to_id=inv.converted_to_id,
        items=[ItemOut(**i.model_dump()) for i in items],
        payments=[PaymentOut(**p.model_dump()) for p in payments],
        created_at=inv.created_at,
        updated_at=inv.updated_at,
    )


def client_snapshot(client: Client) -> dict:
    return {f: getattr(client, f) for f in SNAPSHOT_CLIENT_FIELDS}


def business_snapshot(biz: Business) -> dict:
    return biz.model_dump(exclude={"id"})


def apply_invoice(session: Session, inv: Invoice | None, data: InvoiceIn) -> Invoice:
    """Create or update an invoice and its lines from validated input."""
    client = session.get(Client, data.client_id)
    if client is None:
        raise HTTPException(404, "Client not found")
    biz = get_business(session)

    fy = gst.fiscal_year(data.issue_date)
    number = (data.number or "").strip()
    if not number:
        if inv is not None and inv.doc_type == data.doc_type and inv.fiscal_year == fy:
            number, seq = inv.number, inv.sequence
        else:
            number, fy, seq = next_number(session, data.doc_type, data.issue_date)
    else:
        seq = gst.parse_sequence(number, prefix_for(biz, data.doc_type), fy)
    clash = session.exec(
        select(Invoice).where(Invoice.doc_type == data.doc_type, Invoice.number == number)
    ).first()
    if clash is not None and (inv is None or clash.id != inv.id):
        label = "proforma invoice" if data.doc_type == "proforma" else "invoice"
        raise HTTPException(409, f"{number} is already used by another {label}. Choose a different number.")

    place = data.place_of_supply or (
        gst.OTHER_COUNTRY_CODE if (client.country or "India") != "India" else client.state_code
    )
    kind = gst.supply_type(biz.state_code, place)
    totals = gst.compute([i.model_dump() for i in data.items], kind)

    if inv is None:
        inv = Invoice(number=number, client_id=client.id, issue_date=data.issue_date)
    inv.doc_type = data.doc_type
    inv.number = number
    inv.fiscal_year = fy
    inv.sequence = seq
    inv.client_id = client.id
    inv.client_snapshot = client_snapshot(client)
    inv.business_snapshot = business_snapshot(biz)
    inv.issue_date = data.issue_date
    inv.due_date = data.due_date
    inv.po_number = data.po_number
    inv.po_date = data.po_date
    inv.currency = data.currency
    inv.place_of_supply = place
    inv.supply_type = kind
    inv.notes_title = data.notes_title.strip()
    inv.notes = data.notes
    inv.terms = data.terms
    inv.show_bank_details = data.show_bank_details
    inv.subtotal = float(totals.subtotal)
    inv.cgst = float(totals.cgst)
    inv.sgst = float(totals.sgst)
    inv.igst = float(totals.igst)
    inv.total = float(totals.total)
    inv.updated_at = utcnow()
    session.add(inv)
    session.flush()

    for old in session.exec(select(InvoiceItem).where(InvoiceItem.invoice_id == inv.id)).all():
        session.delete(old)
    for pos, (item, line) in enumerate(zip(data.items, totals.lines)):
        session.add(
            InvoiceItem(
                invoice_id=inv.id,
                position=pos,
                **item.model_dump(),
                amount=float(line.amount),
                tax=float(line.tax),
                total=float(line.total),
            )
        )
    session.commit()
    session.refresh(inv)
    return inv

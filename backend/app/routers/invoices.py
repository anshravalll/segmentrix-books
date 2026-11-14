from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import or_
from sqlmodel import Session, select

from ..db import get_session
from ..models import Invoice, InvoiceItem, Payment
from ..schemas import (
    InvoiceIn,
    InvoiceListOut,
    InvoiceOut,
    ItemIn,
    PaymentIn,
    PaymentOut,
    Summary,
)
from ..services import (
    apply_invoice,
    next_number,
    settled_amounts,
    to_full_out,
    to_list_out,
)

router = APIRouter(prefix="/api", tags=["invoices"])

StatusFilter = Literal["all", "unpaid", "partial", "overdue", "paid", "outstanding", "cancelled"]


def _get(session: Session, invoice_id: int) -> Invoice:
    inv = session.get(Invoice, invoice_id)
    if inv is None:
        raise HTTPException(404, "Invoice not found")
    return inv


@router.get("/invoices", response_model=list[InvoiceListOut])
def list_invoices(
    doc_type: Optional[Literal["invoice", "proforma"]] = None,
    status: StatusFilter = "all",
    client_id: Optional[int] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    q: str = "",
    deleted: bool = False,
    session: Session = Depends(get_session),
):
    stmt = select(Invoice).where(Invoice.deleted == deleted)
    if doc_type:
        stmt = stmt.where(Invoice.doc_type == doc_type)
    if client_id:
        stmt = stmt.where(Invoice.client_id == client_id)
    if date_from:
        stmt = stmt.where(Invoice.issue_date >= date_from)
    if date_to:
        stmt = stmt.where(Invoice.issue_date <= date_to)
    if q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Invoice.number.ilike(like), Invoice.po_number.ilike(like)))
    invoices = session.exec(stmt.order_by(Invoice.issue_date.desc(), Invoice.id.desc())).all()
    paid = settled_amounts(session, [i.id for i in invoices])
    rows = [to_list_out(i, *paid[i.id]) for i in invoices]
    if q.strip():
        # also match on the client's name, which lives in the snapshot
        needle = q.strip().lower()
        extra = [
            to_list_out(i, *paid[i.id])
            for i in session.exec(
                select(Invoice).where(Invoice.deleted == deleted)
            ).all()
            if (not doc_type or i.doc_type == doc_type) and needle in i.client_snapshot.get("name", "").lower()
        ]
        seen = {r.id for r in rows}
        rows += [r for r in extra if r.id not in seen
                 and (not client_id or r.client_id == client_id)
                 and (not date_from or r.issue_date >= date_from)
                 and (not date_to or r.issue_date <= date_to)]
        rows.sort(key=lambda r: (r.issue_date, r.id), reverse=True)
    if status == "outstanding":
        rows = [r for r in rows if r.status in ("unpaid", "partial", "overdue")]
    elif status != "all":
        rows = [r for r in rows if r.status == status]
    return rows


@router.get("/invoices/summary", response_model=Summary)
def summary(
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    currency: str = "INR",
    session: Session = Depends(get_session),
):
    # Totals in different currencies can't be added together, so summarise one at a time.
    stmt = select(Invoice).where(
        Invoice.doc_type == "invoice",
        Invoice.currency == currency,
        Invoice.deleted == False,  # noqa: E712
        Invoice.cancelled == False,  # noqa: E712
    )
    if date_from:
        stmt = stmt.where(Invoice.issue_date >= date_from)
    if date_to:
        stmt = stmt.where(Invoice.issue_date <= date_to)
    invoices = session.exec(stmt).all()
    paid = settled_amounts(session, [i.id for i in invoices])
    rows = [to_list_out(i, *paid[i.id]) for i in invoices]
    overdue = [r for r in rows if r.status == "overdue"]
    return Summary(
        currency=currency,
        invoiced=round(sum(r.total for r in rows), 2),
        collected=round(sum(r.paid for r in rows), 2),
        outstanding=round(sum(r.balance for r in rows), 2),
        overdue=round(sum(r.balance for r in overdue), 2),
        overdue_count=len(overdue),
        unpaid_count=sum(1 for r in rows if r.status in ("unpaid", "partial", "overdue")),
    )


@router.get("/invoices/next-number")
def get_next_number(
    doc_type: Literal["invoice", "proforma"] = "invoice",
    issue_date: Optional[date] = None,
    session: Session = Depends(get_session),
):
    number, fy, seq = next_number(session, doc_type, issue_date or date.today())
    return {"number": number, "fiscal_year": fy, "sequence": seq}


@router.post("/invoices", response_model=InvoiceOut, status_code=201)
def create_invoice(data: InvoiceIn, session: Session = Depends(get_session)):
    return to_full_out(session, apply_invoice(session, None, data))


@router.get("/invoices/{invoice_id}", response_model=InvoiceOut)
def read_invoice(invoice_id: int, session: Session = Depends(get_session)):
    return to_full_out(session, _get(session, invoice_id))


@router.put("/invoices/{invoice_id}", response_model=InvoiceOut)
def update_invoice(invoice_id: int, data: InvoiceIn, session: Session = Depends(get_session)):
    inv = _get(session, invoice_id)
    if inv.deleted:
        raise HTTPException(409, "Restore this invoice before editing it.")
    return to_full_out(session, apply_invoice(session, inv, data))


def _set_flag(session: Session, invoice_id: int, **flags) -> InvoiceOut:
    inv = _get(session, invoice_id)
    for k, v in flags.items():
        setattr(inv, k, v)
    session.add(inv)
    session.commit()
    session.refresh(inv)
    return to_full_out(session, inv)


@router.delete("/invoices/{invoice_id}", response_model=InvoiceOut)
def delete_invoice(invoice_id: int, session: Session = Depends(get_session)):
    """Moves the invoice to Deleted. It can be restored from there."""
    return _set_flag(session, invoice_id, deleted=True)


@router.post("/invoices/{invoice_id}/restore", response_model=InvoiceOut)
def restore_invoice(invoice_id: int, session: Session = Depends(get_session)):
    return _set_flag(session, invoice_id, deleted=False)


@router.post("/invoices/{invoice_id}/cancel", response_model=InvoiceOut)
def cancel_invoice(invoice_id: int, session: Session = Depends(get_session)):
    return _set_flag(session, invoice_id, cancelled=True)


@router.post("/invoices/{invoice_id}/reopen", response_model=InvoiceOut)
def reopen_invoice(invoice_id: int, session: Session = Depends(get_session)):
    return _set_flag(session, invoice_id, cancelled=False)


@router.delete("/invoices/{invoice_id}/permanent", status_code=204)
def purge_invoice(invoice_id: int, session: Session = Depends(get_session)):
    inv = _get(session, invoice_id)
    if not inv.deleted:
        raise HTTPException(409, "Move the invoice to Deleted first.")
    for model in (InvoiceItem, Payment):
        for row in session.exec(select(model).where(model.invoice_id == invoice_id)).all():
            session.delete(row)
    session.delete(inv)
    session.commit()
    return Response(status_code=204)


def _as_input(session: Session, inv: Invoice, doc_type: str) -> InvoiceIn:
    items = session.exec(
        select(InvoiceItem).where(InvoiceItem.invoice_id == inv.id).order_by(InvoiceItem.position)
    ).all()
    return InvoiceIn(
        doc_type=doc_type,
        client_id=inv.client_id,
        issue_date=date.today(),
        due_date=None,
        po_number=inv.po_number,
        po_date=inv.po_date,
        currency=inv.currency,
        place_of_supply=inv.place_of_supply,
        notes_title=inv.notes_title,
        notes=inv.notes,
        terms=inv.terms,
        show_bank_details=inv.show_bank_details,
        items=[ItemIn(**i.model_dump(include=set(ItemIn.model_fields))) for i in items],
    )


@router.post("/invoices/{invoice_id}/duplicate", response_model=InvoiceOut, status_code=201)
def duplicate_invoice(invoice_id: int, session: Session = Depends(get_session)):
    src = _get(session, invoice_id)
    return to_full_out(session, apply_invoice(session, None, _as_input(session, src, src.doc_type)))


@router.post("/invoices/{invoice_id}/convert", response_model=InvoiceOut, status_code=201)
def convert_proforma(invoice_id: int, session: Session = Depends(get_session)):
    src = _get(session, invoice_id)
    if src.doc_type != "proforma":
        raise HTTPException(409, "Only a proforma invoice can be converted.")
    if src.converted_to_id:
        raise HTTPException(409, "This proforma has already been converted to an invoice.")
    new = apply_invoice(session, None, _as_input(session, src, "invoice"))
    new.converted_from_id = src.id
    src.converted_to_id = new.id
    session.add_all([new, src])
    session.commit()
    session.refresh(new)
    return to_full_out(session, new)


# ---------------------------------------------------------------- payments


@router.post("/invoices/{invoice_id}/payments", response_model=PaymentOut, status_code=201)
def add_payment(invoice_id: int, data: PaymentIn, session: Session = Depends(get_session)):
    inv = _get(session, invoice_id)
    if inv.doc_type != "invoice":
        raise HTTPException(409, "Payments are recorded on invoices, not proforma invoices.")
    if data.amount + data.tds <= 0:
        raise HTTPException(422, "Enter the amount received or the TDS deducted.")
    payment = Payment(invoice_id=invoice_id, **data.model_dump())
    session.add(payment)
    session.commit()
    session.refresh(payment)
    return payment


@router.delete("/payments/{payment_id}", status_code=204)
def delete_payment(payment_id: int, session: Session = Depends(get_session)):
    payment = session.get(Payment, payment_id)
    if payment is None:
        raise HTTPException(404, "Payment not found")
    session.delete(payment)
    session.commit()
    return Response(status_code=204)

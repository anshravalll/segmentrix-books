from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import or_
from sqlmodel import Session, select

from ..db import get_session
from ..models import Client, Contact, Invoice, Payment
from ..schemas import (
    ClientIn,
    ClientOut,
    ContactIn,
    ContactOut,
    InvoiceListOut,
    Statement,
    StatementLine,
)
from ..services import settled_amounts, to_list_out

router = APIRouter(prefix="/api", tags=["clients"])


def _get_client(session: Session, client_id: int) -> Client:
    client = session.get(Client, client_id)
    if client is None:
        raise HTTPException(404, "Client not found")
    return client


def _with_stats(session: Session, clients: list[Client]) -> list[ClientOut]:
    ids = [c.id for c in clients]
    invoices = session.exec(
        select(Invoice).where(
            Invoice.client_id.in_(ids),
            Invoice.doc_type == "invoice",
            Invoice.deleted == False,  # noqa: E712
            Invoice.cancelled == False,  # noqa: E712
        )
    ).all() if ids else []
    paid = settled_amounts(session, [i.id for i in invoices])
    stats: dict[int, list[float]] = {cid: [0, 0.0, 0.0] for cid in ids}
    for inv in invoices:
        s = stats[inv.client_id]
        s[0] += 1
        s[1] += inv.total
        s[2] += max(inv.total - paid[inv.id][0], 0)
    return [
        ClientOut(
            **c.model_dump(),
            invoice_count=int(stats[c.id][0]),
            total_invoiced=round(stats[c.id][1], 2),
            outstanding=round(stats[c.id][2], 2),
        )
        for c in clients
    ]


@router.get("/clients", response_model=list[ClientOut])
def list_clients(
    status: Literal["all", "active", "archived"] = "all",
    kind: Optional[Literal["client", "prospect"]] = None,
    q: str = "",
    session: Session = Depends(get_session),
):
    stmt = select(Client)
    if status == "active":
        stmt = stmt.where(Client.archived == False)  # noqa: E712
    elif status == "archived":
        stmt = stmt.where(Client.archived == True)  # noqa: E712
    if kind:
        stmt = stmt.where(Client.kind == kind)
    if q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Client.name.ilike(like),
                Client.alias.ilike(like),
                Client.gstin.ilike(like),
                Client.email.ilike(like),
                Client.city.ilike(like),
                Client.unique_key.ilike(like),
            )
        )
    clients = session.exec(stmt.order_by(Client.name)).all()
    return _with_stats(session, list(clients))


@router.post("/clients", response_model=ClientOut, status_code=201)
def create_client(data: ClientIn, session: Session = Depends(get_session)):
    client = Client(**data.model_dump())
    session.add(client)
    session.commit()
    session.refresh(client)
    return _with_stats(session, [client])[0]


@router.get("/clients/{client_id}", response_model=ClientOut)
def read_client(client_id: int, session: Session = Depends(get_session)):
    return _with_stats(session, [_get_client(session, client_id)])[0]


@router.put("/clients/{client_id}", response_model=ClientOut)
def update_client(client_id: int, data: ClientIn, session: Session = Depends(get_session)):
    client = _get_client(session, client_id)
    for key, value in data.model_dump().items():
        setattr(client, key, value)
    session.add(client)
    session.commit()
    session.refresh(client)
    return _with_stats(session, [client])[0]


@router.post("/clients/{client_id}/archive", response_model=ClientOut)
def archive_client(client_id: int, session: Session = Depends(get_session)):
    client = _get_client(session, client_id)
    client.archived = True
    session.add(client)
    session.commit()
    return _with_stats(session, [client])[0]


@router.post("/clients/{client_id}/restore", response_model=ClientOut)
def restore_client(client_id: int, session: Session = Depends(get_session)):
    client = _get_client(session, client_id)
    client.archived = False
    session.add(client)
    session.commit()
    return _with_stats(session, [client])[0]


@router.delete("/clients/{client_id}", status_code=204)
def delete_client(client_id: int, session: Session = Depends(get_session)):
    client = _get_client(session, client_id)
    has_docs = session.exec(select(Invoice.id).where(Invoice.client_id == client_id)).first()
    if has_docs is not None:
        raise HTTPException(
            409, "This client has invoices, so it can't be deleted. Archive it instead."
        )
    session.delete(client)
    session.commit()
    return Response(status_code=204)


@router.get("/clients/{client_id}/invoices", response_model=list[InvoiceListOut])
def client_invoices(client_id: int, session: Session = Depends(get_session)):
    _get_client(session, client_id)
    invoices = session.exec(
        select(Invoice)
        .where(Invoice.client_id == client_id, Invoice.deleted == False)  # noqa: E712
        .order_by(Invoice.issue_date.desc(), Invoice.id.desc())
    ).all()
    paid = settled_amounts(session, [i.id for i in invoices])
    return [to_list_out(i, *paid[i.id]) for i in invoices]


@router.get("/clients/{client_id}/statement", response_model=Statement)
def client_statement(client_id: int, session: Session = Depends(get_session)):
    _get_client(session, client_id)
    invoices = session.exec(
        select(Invoice).where(
            Invoice.client_id == client_id,
            Invoice.doc_type == "invoice",
            Invoice.deleted == False,  # noqa: E712
            Invoice.cancelled == False,  # noqa: E712
        )
    ).all()
    by_id = {i.id: i for i in invoices}
    payments = session.exec(
        select(Payment).where(Payment.invoice_id.in_(list(by_id)))
    ).all() if by_id else []

    entries = [(i.issue_date, 0, "invoice", i.number, i.id, i.total, 0.0) for i in invoices]
    for p in payments:
        ref = f"Payment for {by_id[p.invoice_id].number}" + (f" ({p.reference})" if p.reference else "")
        entries.append((p.paid_on, 1, "payment", ref, p.invoice_id, 0.0, p.amount))
        if p.tds:
            entries.append((p.paid_on, 2, "tds", f"TDS on {by_id[p.invoice_id].number}", p.invoice_id, 0.0, p.tds))
    entries.sort(key=lambda e: (e[0], e[1]))

    balance = 0.0
    lines = []
    for d, _, kind, ref, inv_id, debit, credit in entries:
        balance = round(balance + debit - credit, 2)
        lines.append(StatementLine(date=d, kind=kind, reference=ref, invoice_id=inv_id,
                                   debit=debit, credit=credit, balance=balance))
    invoiced = round(sum(i.total for i in invoices), 2)
    received = round(sum(p.amount + p.tds for p in payments), 2)
    return Statement(client_id=client_id, lines=lines, invoiced=invoiced,
                     received=received, balance=round(invoiced - received, 2))


# ---------------------------------------------------------------- contacts


@router.get("/clients/{client_id}/contacts", response_model=list[ContactOut])
def list_contacts(client_id: int, session: Session = Depends(get_session)):
    _get_client(session, client_id)
    return session.exec(
        select(Contact).where(Contact.client_id == client_id)
        .order_by(Contact.is_primary.desc(), Contact.name)
    ).all()


@router.post("/clients/{client_id}/contacts", response_model=ContactOut, status_code=201)
def create_contact(client_id: int, data: ContactIn, session: Session = Depends(get_session)):
    _get_client(session, client_id)
    contact = Contact(client_id=client_id, **data.model_dump())
    session.add(contact)
    session.commit()
    session.refresh(contact)
    return contact


@router.put("/contacts/{contact_id}", response_model=ContactOut)
def update_contact(contact_id: int, data: ContactIn, session: Session = Depends(get_session)):
    contact = session.get(Contact, contact_id)
    if contact is None:
        raise HTTPException(404, "Contact not found")
    for key, value in data.model_dump().items():
        setattr(contact, key, value)
    session.add(contact)
    session.commit()
    session.refresh(contact)
    return contact


@router.delete("/contacts/{contact_id}", status_code=204)
def delete_contact(contact_id: int, session: Session = Depends(get_session)):
    contact = session.get(Contact, contact_id)
    if contact is None:
        raise HTTPException(404, "Contact not found")
    session.delete(contact)
    session.commit()
    return Response(status_code=204)

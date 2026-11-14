"""Tables. Money is stored as float rounded to 2 places; all arithmetic is
done in Decimal (see gst.py) before it is stored."""

import random
from datetime import date, datetime, timezone
from typing import Any, Optional

from sqlalchemy import JSON, Column, UniqueConstraint
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_unique_key() -> str:
    return str(random.randint(10**15, 10**16 - 1))


# ---------------------------------------------------------------- business


class BusinessBase(SQLModel):
    name: str = ""
    street: str = ""
    city: str = ""
    state: str = ""
    state_code: str = ""  # GST state code, e.g. "24" for Gujarat
    pincode: str = ""
    country: str = "India"
    gstin: str = ""
    pan: str = ""
    email: str = ""
    phone: str = ""
    website: str = ""
    logo: Optional[str] = None  # data URL
    signature: Optional[str] = None  # data URL
    signature_label: str = "Authorised Signatory"
    bank_account_name: str = ""
    bank_account_number: str = ""
    bank_ifsc: str = ""
    bank_account_type: str = "Current"
    bank_name: str = ""
    upi_id: str = ""
    invoice_prefix: str = "INV"
    proforma_prefix: str = "PI"
    default_due_days: int = 15
    default_terms: str = ""
    default_notes: str = ""


class Business(BusinessBase, table=True):
    id: Optional[int] = Field(default=1, primary_key=True)


# ---------------------------------------------------------------- clients


class ClientBase(SQLModel):
    kind: str = "client"  # client | prospect
    name: str
    industry: str = ""
    logo: Optional[str] = None
    currency: str = "INR"
    # tax
    gstin: str = ""
    pan: str = ""
    entity_type: str = "company"  # company | individual
    tax_treatment: str = "registered"  # registered | unregistered | consumer | overseas | sez
    # billing address
    street: str = ""
    city: str = ""
    state: str = ""
    state_code: str = ""
    pincode: str = ""
    country: str = "India"
    shipping_addresses: list[dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSON))
    # additional
    alias: str = ""
    email: str = ""
    phone: str = ""
    show_email_on_invoice: bool = False
    show_phone_on_invoice: bool = False
    default_due_days: Optional[int] = None
    notes: str = ""
    custom_fields: list[dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSON))


class Client(ClientBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    unique_key: str = Field(default_factory=new_unique_key, index=True)
    archived: bool = False
    created_at: datetime = Field(default_factory=utcnow)


class Contact(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    client_id: int = Field(foreign_key="client.id", index=True, ondelete="CASCADE")
    name: str
    designation: str = ""
    email: str = ""
    phone: str = ""
    is_primary: bool = False


# ---------------------------------------------------------------- invoices


class Invoice(SQLModel, table=True):
    __table_args__ = (UniqueConstraint("doc_type", "number"),)

    id: Optional[int] = Field(default=None, primary_key=True)
    doc_type: str = "invoice"  # invoice | proforma
    number: str = Field(index=True)
    fiscal_year: str = ""  # "26-27"
    sequence: Optional[int] = None
    client_id: int = Field(foreign_key="client.id", index=True)
    # frozen copy of what the client looked like when the invoice was saved
    client_snapshot: dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSON))
    business_snapshot: dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSON))
    issue_date: date
    due_date: Optional[date] = None
    po_number: str = ""
    po_date: Optional[date] = None
    currency: str = "INR"
    place_of_supply: str = ""  # GST state code, or "96" for other countries
    supply_type: str = "intra"  # intra | inter | export
    notes_title: str = ""  # heading printed above the notes; blank prints "Notes"
    notes: str = ""
    terms: str = ""
    show_bank_details: bool = True
    subtotal: float = 0
    cgst: float = 0
    sgst: float = 0
    igst: float = 0
    total: float = 0
    converted_from_id: Optional[int] = None
    converted_to_id: Optional[int] = None
    cancelled: bool = False
    deleted: bool = False
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class InvoiceItem(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    invoice_id: int = Field(foreign_key="invoice.id", index=True, ondelete="CASCADE")
    position: int = 0
    name: str
    description: str = ""
    hsn_sac: str = ""
    quantity: float = 1
    unit: str = ""
    rate: float = 0
    gst_rate: float = 18
    amount: float = 0
    tax: float = 0
    total: float = 0


class Payment(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    invoice_id: int = Field(foreign_key="invoice.id", index=True, ondelete="CASCADE")
    paid_on: date
    amount: float  # money received in the bank
    tds: float = 0  # tax deducted at source by the client, counts towards settling
    method: str = "Bank transfer"
    reference: str = ""
    note: str = ""
    created_at: datetime = Field(default_factory=utcnow)

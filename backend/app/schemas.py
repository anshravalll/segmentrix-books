"""Request and response shapes."""

from datetime import date, datetime
from typing import Any, Optional

from pydantic import BaseModel, Field, field_validator

from .models import BusinessBase, ClientBase


class BusinessIn(BusinessBase):
    pass


class BusinessOut(BusinessBase):
    id: int


class ClientIn(ClientBase):
    @field_validator("name")
    @classmethod
    def name_required(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Enter the client's business name")
        return v.strip()

    @field_validator("gstin", "pan")
    @classmethod
    def upper(cls, v: str) -> str:
        return v.strip().upper()


class ClientOut(ClientBase):
    id: int
    unique_key: str
    archived: bool
    created_at: datetime
    invoice_count: int = 0
    total_invoiced: float = 0
    outstanding: float = 0


class ContactIn(BaseModel):
    name: str
    designation: str = ""
    email: str = ""
    phone: str = ""
    is_primary: bool = False


class ContactOut(ContactIn):
    id: int
    client_id: int


class ItemIn(BaseModel):
    name: str
    description: str = ""
    hsn_sac: str = ""
    quantity: float = 1
    unit: str = ""
    rate: float = 0
    gst_rate: float = 18


class ItemOut(ItemIn):
    id: int
    position: int
    amount: float
    tax: float
    total: float


class InvoiceIn(BaseModel):
    doc_type: str = "invoice"
    number: Optional[str] = None  # blank = next number in the series
    client_id: int
    issue_date: date
    due_date: Optional[date] = None
    po_number: str = ""
    po_date: Optional[date] = None
    currency: str = "INR"
    place_of_supply: str = ""
    notes_title: str = Field(default="", max_length=60)
    notes: str = ""
    terms: str = ""
    show_bank_details: bool = True
    items: list[ItemIn] = Field(min_length=1)

    @field_validator("doc_type")
    @classmethod
    def doc_type_ok(cls, v: str) -> str:
        if v not in ("invoice", "proforma"):
            raise ValueError("doc_type must be invoice or proforma")
        return v


class PaymentIn(BaseModel):
    paid_on: date
    amount: float = Field(ge=0)
    tds: float = Field(default=0, ge=0)
    method: str = "Bank transfer"
    reference: str = ""
    note: str = ""


class PaymentOut(PaymentIn):
    id: int
    invoice_id: int


class InvoiceListOut(BaseModel):
    id: int
    doc_type: str
    number: str
    client_id: int
    client_name: str
    issue_date: date
    due_date: Optional[date]
    currency: str
    subtotal: float
    total: float
    paid: float
    balance: float
    status: str  # unpaid | partial | paid | overdue | cancelled | converted
    last_paid_on: Optional[date]
    deleted: bool


class InvoiceOut(InvoiceListOut):
    fiscal_year: str
    client_snapshot: dict[str, Any]
    business_snapshot: dict[str, Any]
    po_number: str
    po_date: Optional[date]
    place_of_supply: str
    supply_type: str
    notes_title: str
    notes: str
    terms: str
    show_bank_details: bool
    cgst: float
    sgst: float
    igst: float
    cancelled: bool
    converted_from_id: Optional[int]
    converted_to_id: Optional[int]
    items: list[ItemOut]
    payments: list[PaymentOut]
    created_at: datetime
    updated_at: datetime


class Summary(BaseModel):
    currency: str = "INR"
    invoiced: float
    collected: float
    outstanding: float
    overdue: float
    overdue_count: int
    unpaid_count: int


class StatementLine(BaseModel):
    date: date
    kind: str  # invoice | payment
    reference: str
    invoice_id: int
    debit: float
    credit: float
    balance: float


class Statement(BaseModel):
    client_id: int
    lines: list[StatementLine]
    invoiced: float
    received: float
    balance: float

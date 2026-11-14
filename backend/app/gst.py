"""GST arithmetic and invoice numbering rules.

Same-state supply  -> CGST + SGST, each half the GST rate.
Other-state supply -> IGST at the full rate.
Outside India      -> export, no GST charged (supply under LUT).
"""

from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

OTHER_COUNTRY_CODE = "96"  # GST code for "Other Territory / foreign"
CENT = Decimal("0.01")


def money(value) -> Decimal:
    return Decimal(str(value or 0)).quantize(CENT, rounding=ROUND_HALF_UP)


def supply_type(business_state_code: str, place_of_supply: str) -> str:
    if place_of_supply == OTHER_COUNTRY_CODE:
        return "export"
    if business_state_code and place_of_supply and business_state_code != place_of_supply:
        return "inter"
    return "intra"


@dataclass
class LineTotals:
    amount: Decimal
    tax: Decimal
    total: Decimal


@dataclass
class DocTotals:
    lines: list[LineTotals]
    subtotal: Decimal
    cgst: Decimal
    sgst: Decimal
    igst: Decimal
    total: Decimal


def compute(items: list[dict], kind: str) -> DocTotals:
    """items: dicts with quantity, rate, gst_rate. kind: intra | inter | export."""
    lines: list[LineTotals] = []
    cgst = sgst = igst = Decimal(0)
    for it in items:
        amount = money(Decimal(str(it.get("quantity") or 0)) * Decimal(str(it.get("rate") or 0)))
        rate = Decimal(str(it.get("gst_rate") or 0))
        if kind == "export":
            tax = Decimal(0)
        elif kind == "intra":
            half = money(amount * rate / 200)
            cgst += half
            sgst += half
            tax = half * 2
        else:
            tax = money(amount * rate / 100)
            igst += tax
        lines.append(LineTotals(amount, tax, amount + tax))
    subtotal = sum((line.amount for line in lines), Decimal(0))
    total = subtotal + cgst + sgst + igst
    return DocTotals(lines, subtotal, cgst, sgst, igst, total)


def fiscal_year(d: date) -> str:
    """Indian financial year label, April to March: 31 Oct 2026 -> "26-27"."""
    start = d.year if d.month >= 4 else d.year - 1
    return f"{start % 100:02d}-{(start + 1) % 100:02d}"


def format_number(prefix: str, fy: str, sequence: int) -> str:
    return f"{prefix}/{fy}/{sequence:05d}"


def parse_sequence(number: str, prefix: str, fy: str) -> int | None:
    """Return the running number if `number` follows PREFIX/FY/NNNNN."""
    head = f"{prefix}/{fy}/"
    if number.startswith(head) and number[len(head):].isdigit():
        return int(number[len(head):])
    return None

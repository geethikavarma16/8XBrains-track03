"""Decimal-safe monetary utilities (never use float for financial calculations)."""

from __future__ import annotations

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Union

MoneyInput = Union[Decimal, int, str]
TWO_PLACES = Decimal("0.01")
ZERO = Decimal("0.00")


def to_decimal(value: MoneyInput | None, default: Decimal = ZERO) -> Decimal:
    """Safely convert int/str/Decimal to a 2-decimal-place Decimal."""
    if value is None:
        return default
    if isinstance(value, float):
        raise TypeError("Floating-point values are disallowed for money; pass Decimal, int, or str.")
    if isinstance(value, Decimal):
        return value.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    try:
        cleaned = str(value).replace(",", "").replace("₹", "").strip()
        if not cleaned:
            return default
        return Decimal(cleaned).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError) as exc:
        raise ValueError(f"Invalid monetary value: {value!r}") from exc


def format_inr(amount: Decimal | int | str) -> str:
    """Format a Decimal amount in Indian rupee grouping (e.g., ₹1,25,000)."""
    dec = to_decimal(amount)
    sign = "-" if dec < 0 else ""
    whole = int(abs(dec).to_integral_value(rounding=ROUND_HALF_UP))
    digits = str(whole)
    if len(digits) > 3:
        last_three = digits[-3:]
        rest = digits[:-3]
        groups = []
        while len(rest) > 2:
            groups.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.insert(0, rest)
        formatted = ",".join(groups) + "," + last_three
    else:
        formatted = digits
    return f"{sign}₹{formatted}"

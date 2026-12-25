"""Date helpers for budget periods and remaining-day calculations."""

from __future__ import annotations

import calendar
from datetime import date


def days_remaining_in_month(reference_date: date | None = None) -> int:
    """Return inclusive remaining days in the reference month (>= 1 unless invalid)."""
    ref = reference_date or date.today()
    last_day = calendar.monthrange(ref.year, ref.month)[1]
    remaining = last_day - ref.day + 1
    return max(0, remaining)


def current_month_year(reference_date: date | None = None) -> tuple[int, int]:
    ref = reference_date or date.today()
    return ref.month, ref.year

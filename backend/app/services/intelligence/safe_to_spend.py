"""Safe-to-Spend Calculator with duplicate-bill prevention & missing-field transparency.

Formulas (strict Decimal arithmetic):
  Monthly Remaining Money   = (Monthly Income + Additional Income) - Fixed Expenses - EMI Payments
  Flexible Budget           = Monthly Remaining Money - Planned Savings
  Remaining Flexible Budget = Flexible Budget - Recorded Variable Expenses - Uncounted Upcoming Bills
  Daily Safe-to-Spend       = max(0, Remaining Flexible Budget) / Remaining Days in Budget Period
"""

from __future__ import annotations

import calendar
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from typing import Iterable, List, Optional, Tuple

from app.utils.currency import ZERO, to_decimal
from app.utils.date_helpers import days_remaining_in_month

TWO_DP = Decimal("0.01")


def _q(val: Decimal) -> Decimal:
    return val.quantize(TWO_DP, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class UpcomingBillItem:
    title: str
    amount: Decimal
    due_date: Optional[date] = None
    already_in_fixed_expenses: bool = False
    paid: bool = False


@dataclass(frozen=True)
class SafeToSpendReport:
    reference_date: date
    period_days_total: int
    days_remaining: int
    monthly_income: Decimal
    additional_income: Decimal
    total_income: Decimal
    fixed_expenses: Decimal
    emi_payments: Decimal
    planned_savings: Decimal
    recorded_variable_expenses: Decimal
    raw_upcoming_bills_total: Decimal
    deduplicated_upcoming_bills_total: Decimal
    excluded_duplicate_bills: List[str] = field(default_factory=list)
    monthly_remaining_money: Decimal = ZERO
    flexible_budget: Decimal = ZERO
    remaining_flexible_budget: Decimal = ZERO
    safe_to_spend_daily: Decimal = ZERO
    safe_to_spend_weekly: Decimal = ZERO
    safe_to_spend_monthly: Decimal = ZERO
    bank_balance: Optional[Decimal] = None
    missing_fields: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)
    disclaimer: str = (
        "Safe-to-Spend is a budget-based estimate, not your actual or guaranteed bank balance."
    )


def deduplicate_upcoming_bills(
    upcoming_bills: Iterable[UpcomingBillItem],
    recorded_expense_labels: Iterable[Tuple[str, Decimal]],
) -> Tuple[Decimal, List[str]]:
    """Prevent subtracting the same bill twice (paid, in fixed expenses, or already recorded)."""
    recorded_norm = [
        (title.strip().lower(), _q(to_decimal(amount, ZERO)))
        for title, amount in recorded_expense_labels
    ]
    total_to_deduct = ZERO
    excluded: List[str] = []

    for bill in upcoming_bills:
        amt = _q(to_decimal(bill.amount, ZERO))
        if amt <= ZERO:
            continue
        clean_title = bill.title.strip()
        lower_title = clean_title.lower()

        if bill.paid:
            excluded.append(f"{clean_title} (already paid)")
            continue
        if bill.already_in_fixed_expenses:
            excluded.append(f"{clean_title} (included in fixed expenses)")
            continue

        matched_recorded = any(
            rec_amt == amt and (lower_title in rec_title or rec_title in lower_title)
            for rec_title, rec_amt in recorded_norm
        )
        if matched_recorded:
            excluded.append(f"{clean_title} (already recorded in expenses)")
            continue

        total_to_deduct += amt

    return _q(total_to_deduct), excluded


def calculate_safe_to_spend_report(
    *,
    monthly_income: Decimal | int | str | None,
    additional_income: Decimal | int | str | None = ZERO,
    fixed_expenses: Decimal | int | str | None,
    emi_payments: Decimal | int | str | None = None,
    planned_savings: Decimal | int | str | None = None,
    recorded_variable_expenses: Decimal | int | str | None = ZERO,
    upcoming_bills: Iterable[UpcomingBillItem] = (),
    recorded_expense_labels: Iterable[Tuple[str, Decimal]] = (),
    reference_date: Optional[date] = None,
    bank_balance: Decimal | int | str | None = None,
) -> SafeToSpendReport:
    """Compute explainable daily/weekly/monthly Safe-to-Spend report using Decimal math."""
    ref = reference_date or date.today()
    total_days_in_month = calendar.monthrange(ref.year, ref.month)[1]
    remaining_days = days_remaining_in_month(ref)

    missing_fields: List[str] = []
    if monthly_income is None:
        missing_fields.append("monthly_income")
    if fixed_expenses is None:
        missing_fields.append("fixed_expenses")
    if emi_payments is None:
        missing_fields.append("emi_payments")
    if planned_savings is None:
        missing_fields.append("planned_savings")

    income = _q(to_decimal(monthly_income, ZERO))
    extra_income = _q(to_decimal(additional_income, ZERO))
    total_income = _q(income + extra_income)
    fixed = _q(to_decimal(fixed_expenses, ZERO))
    emi = _q(to_decimal(emi_payments, ZERO))
    savings = _q(to_decimal(planned_savings, ZERO))
    recorded = _q(to_decimal(recorded_variable_expenses, ZERO))
    bank = _q(to_decimal(bank_balance)) if bank_balance is not None else None

    bill_list = list(upcoming_bills)
    raw_bills_total = _q(sum((to_decimal(b.amount, ZERO) for b in bill_list), ZERO))
    dedup_bills_total, excluded = deduplicate_upcoming_bills(bill_list, recorded_expense_labels)

    monthly_remaining = _q(total_income - fixed - emi)
    flexible_budget = _q(monthly_remaining - savings)
    remaining_flexible = _q(flexible_budget - recorded - dedup_bills_total)

    if remaining_flexible <= ZERO or remaining_days <= 0:
        daily_safe = ZERO
        weekly_safe = ZERO
        monthly_safe = max(ZERO, remaining_flexible)
    else:
        daily_safe = _q(remaining_flexible / Decimal(remaining_days))
        weekly_days = min(7, remaining_days)
        weekly_safe = _q(daily_safe * Decimal(weekly_days))
        monthly_safe = remaining_flexible

    warnings: List[str] = []
    if missing_fields:
        warnings.append(
            f"Some profile fields are missing ({', '.join(missing_fields)}). "
            "Please add them for a more accurate budget estimate."
        )
    if total_income <= ZERO:
        warnings.append("Monthly income is not set yet. Safe-to-Spend is conservatively shown as ₹0.")
    if monthly_remaining < ZERO:
        warnings.append(
            "Fixed expenses and EMIs exceed your monthly income. Review essentials or adjust income."
        )
    elif flexible_budget < ZERO:
        warnings.append(
            "Planned savings exceed your remaining income after fixed bills and EMIs. "
            "Consider adjusting your monthly savings target."
        )
    elif remaining_flexible < ZERO:
        warnings.append(
            "You have exceeded your flexible budget for this period. "
            "Pausing discretionary spending helps protect bills and savings."
        )
    if remaining_days == 0:
        warnings.append("No days remain in the current budget period.")

    return SafeToSpendReport(
        reference_date=ref,
        period_days_total=total_days_in_month,
        days_remaining=remaining_days,
        monthly_income=income,
        additional_income=extra_income,
        total_income=total_income,
        fixed_expenses=fixed,
        emi_payments=emi,
        planned_savings=savings,
        recorded_variable_expenses=recorded,
        raw_upcoming_bills_total=raw_bills_total,
        deduplicated_upcoming_bills_total=dedup_bills_total,
        excluded_duplicate_bills=excluded,
        monthly_remaining_money=monthly_remaining,
        flexible_budget=flexible_budget,
        remaining_flexible_budget=remaining_flexible,
        safe_to_spend_daily=daily_safe,
        safe_to_spend_weekly=weekly_safe,
        safe_to_spend_monthly=monthly_safe,
        bank_balance=bank,
        missing_fields=missing_fields,
        warnings=warnings,
    )

"""Deterministic Decimal-only financial calculation engine.

AI must never compute balances or overwrite financial figures directly.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP

from app.utils.currency import ZERO, to_decimal


@dataclass(frozen=True)
class BudgetSnapshot:
    monthly_income: Decimal
    fixed_expenses: Decimal
    emi_payments: Decimal
    monthly_remaining_money: Decimal
    planned_savings: Decimal
    flexible_budget: Decimal
    recorded_expenses: Decimal
    upcoming_known_bills: Decimal
    remaining_flexible_budget: Decimal
    safe_to_spend_today: Decimal
    days_remaining: int
    bank_balance: Decimal | None


def calculate_monthly_remaining(
    monthly_income: Decimal,
    fixed_expenses: Decimal,
    emi_payments: Decimal,
) -> Decimal:
    """Monthly Income - Fixed Expenses - EMI Payments."""
    return (monthly_income - fixed_expenses - emi_payments).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )


def calculate_flexible_budget(
    monthly_remaining_money: Decimal,
    planned_savings: Decimal,
) -> Decimal:
    """Monthly Remaining Money - Planned Savings."""
    return (monthly_remaining_money - planned_savings).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )


def calculate_safe_to_spend(
    flexible_budget: Decimal,
    recorded_expenses: Decimal,
    upcoming_known_bills: Decimal,
    remaining_days: int,
) -> Decimal:
    """Daily Safe-to-Spend allowance safely handling negative/zero edge cases.

    Clearly separate from bank balance and total monthly remaining budget.
    """
    available = flexible_budget - recorded_expenses - upcoming_known_bills
    if available <= ZERO:
        return ZERO
    if remaining_days <= 0:
        return ZERO
    return (available / Decimal(remaining_days)).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )


def compute_budget_snapshot(
    *,
    monthly_income: Decimal | int | str | None,
    fixed_expenses: Decimal | int | str | None,
    emi_payments: Decimal | int | str | None,
    planned_savings: Decimal | int | str | None,
    recorded_expenses: Decimal | int | str | None,
    upcoming_known_bills: Decimal | int | str | None,
    remaining_days: int,
    bank_balance: Decimal | int | str | None = None,
) -> BudgetSnapshot:
    """Compute all monthly budget metrics deterministically using Decimal math."""
    income = to_decimal(monthly_income, ZERO)
    fixed = to_decimal(fixed_expenses, ZERO)
    emi = to_decimal(emi_payments, ZERO)
    savings = to_decimal(planned_savings, ZERO)
    expenses = to_decimal(recorded_expenses, ZERO)
    bills = to_decimal(upcoming_known_bills, ZERO)
    bank = to_decimal(bank_balance) if bank_balance is not None else None

    monthly_remaining = calculate_monthly_remaining(income, fixed, emi)
    flexible = calculate_flexible_budget(monthly_remaining, savings)
    remaining_flexible = (flexible - expenses - bills).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    safe_today = calculate_safe_to_spend(flexible, expenses, bills, remaining_days)

    return BudgetSnapshot(
        monthly_income=income,
        fixed_expenses=fixed,
        emi_payments=emi,
        monthly_remaining_money=monthly_remaining,
        planned_savings=savings,
        flexible_budget=flexible,
        recorded_expenses=expenses,
        upcoming_known_bills=bills,
        remaining_flexible_budget=remaining_flexible,
        safe_to_spend_today=safe_today,
        days_remaining=max(0, remaining_days),
        bank_balance=bank,
    )


def calculate_sip_projection(
    monthly_contribution: Decimal,
    annual_rate_percent: Decimal,
    years: int,
) -> dict[str, Decimal]:
    """Hypothetical compound growth simulator (for educational PennyVault use only)."""
    months = years * 12
    total_invested = (monthly_contribution * Decimal(months)).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    if annual_rate_percent <= ZERO or months <= 0:
        return {
            "total_invested": total_invested,
            "estimated_value": total_invested,
            "estimated_gain": ZERO,
        }
    monthly_rate = (annual_rate_percent / Decimal("100")) / Decimal("12")
    factor = (Decimal("1") + monthly_rate) ** months
    future_value = (
        monthly_contribution * ((factor - Decimal("1")) / monthly_rate) * (Decimal("1") + monthly_rate)
    ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return {
        "total_invested": total_invested,
        "estimated_value": future_value,
        "estimated_gain": (future_value - total_invested).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        ),
    }


def normalize_monthly_equivalent(amount: Decimal, frequency: str) -> Decimal:
    """Convert Monthly/Quarterly/Annual recurring charges to a monthly Decimal figure."""
    freq = frequency.strip().lower()
    if freq == "annual" or freq == "yearly":
        return (amount / Decimal("12")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if freq == "quarterly":
        return (amount / Decimal("3")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

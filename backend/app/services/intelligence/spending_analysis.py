"""Spending Analysis Engine grounded strictly in observed transaction history.

Never invents comparisons when historical transaction data is insufficient.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, Iterable, List, Optional, Tuple

from app.utils.categorization import normalize_category
from app.utils.currency import ZERO, format_inr, to_decimal

TWO_DP = Decimal("0.01")
SMALL_PURCHASE_THRESHOLD = Decimal("200.00")


def _q(val: Decimal) -> Decimal:
    return val.quantize(TWO_DP, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class TxRecord:
    transaction_type: str  # 'expense' | 'income' | 'savings_contribution'
    amount: Decimal
    category: str
    transaction_date: date
    description: str = ""


@dataclass(frozen=True)
class CategoryTotal:
    category: str
    total: Decimal
    share_percent: Decimal


@dataclass(frozen=True)
class SpendingInsightsReport:
    period_start: date
    period_end: date
    total_expenses: Decimal
    total_income: Decimal
    total_savings_contributions: Decimal
    daily_spending_average: Decimal
    top_categories: List[CategoryTotal] = field(default_factory=list)
    this_week_total: Decimal = ZERO
    last_week_total: Optional[Decimal] = None
    weekly_change_amount: Optional[Decimal] = None
    this_month_total: Decimal = ZERO
    previous_month_total: Optional[Decimal] = None
    monthly_change_amount: Optional[Decimal] = None
    small_purchases_count: int = 0
    small_purchases_total: Decimal = ZERO
    unusual_category_spikes: List[str] = field(default_factory=list)
    insights: List[str] = field(default_factory=list)
    has_sufficient_weekly_history: bool = False
    has_sufficient_monthly_history: bool = False


def analyze_spending(
    transactions: Iterable[TxRecord],
    *,
    reference_date: Optional[date] = None,
    category_limits: Optional[Dict[str, Decimal]] = None,
) -> SpendingInsightsReport:
    """Compute honest, history-backed spending trends and plain-English insights."""
    ref = reference_date or date.today()
    week_start = ref - timedelta(days=6)
    prev_week_start = week_start - timedelta(days=7)
    prev_week_end = week_start - timedelta(days=1)

    month_start = date(ref.year, ref.month, 1)
    prev_month_end = month_start - timedelta(days=1)
    prev_month_start = date(prev_month_end.year, prev_month_end.month, 1)

    expenses_this_month: Dict[str, Decimal] = {}
    expenses_this_week: Dict[str, Decimal] = {}
    expenses_prev_week: Dict[str, Decimal] = {}
    expenses_prev_month: Dict[str, Decimal] = {}

    total_this_month = ZERO
    total_income_this_month = ZERO
    total_savings_this_month = ZERO
    total_this_week = ZERO
    total_prev_week = ZERO
    total_prev_month = ZERO
    prev_week_tx_count = 0
    prev_month_tx_count = 0
    small_count = 0
    small_total = ZERO

    for tx in transactions:
        amt = _q(to_decimal(tx.amount, ZERO))
        if amt <= ZERO:
            continue
        cat = normalize_category(tx.category)

        if tx.transaction_type == "income":
            if month_start <= tx.transaction_date <= ref:
                total_income_this_month += amt
            continue
        if tx.transaction_type == "savings_contribution":
            if month_start <= tx.transaction_date <= ref:
                total_savings_this_month += amt
            continue

        if tx.transaction_type != "expense":
            continue

        if month_start <= tx.transaction_date <= ref:
            total_this_month += amt
            expenses_this_month[cat] = _q(expenses_this_month.get(cat, ZERO) + amt)
            if amt <= SMALL_PURCHASE_THRESHOLD:
                small_count += 1
                small_total += amt

        if week_start <= tx.transaction_date <= ref:
            total_this_week += amt
            expenses_this_week[cat] = _q(expenses_this_week.get(cat, ZERO) + amt)
        elif prev_week_start <= tx.transaction_date <= prev_week_end:
            prev_week_tx_count += 1
            total_prev_week += amt
            expenses_prev_week[cat] = _q(expenses_prev_week.get(cat, ZERO) + amt)

        if prev_month_start <= tx.transaction_date <= prev_month_end:
            prev_month_tx_count += 1
            total_prev_month += amt
            expenses_prev_month[cat] = _q(expenses_prev_month.get(cat, ZERO) + amt)

    days_elapsed = max(1, ref.day)
    daily_avg = _q(total_this_month / Decimal(days_elapsed))

    top_cats: List[CategoryTotal] = []
    for cat, amt in sorted(expenses_this_month.items(), key=lambda kv: kv[1], reverse=True):
        share = _q((amt / total_this_month) * Decimal("100")) if total_this_month > ZERO else ZERO
        top_cats.append(CategoryTotal(category=cat, total=amt, share_percent=share))

    has_weekly = prev_week_tx_count > 0
    has_monthly = prev_month_tx_count > 0
    weekly_diff = _q(total_this_week - total_prev_week) if has_weekly else None
    monthly_diff = _q(total_this_month - total_prev_month) if has_monthly else None

    insights: List[str] = []
    spikes: List[str] = []

    if top_cats:
        lead = top_cats[0]
        insights.append(
            f"Your highest spending category this month is {lead.category} "
            f"({format_inr(lead.total)}, {lead.share_percent:.0f}% of spending)."
        )

    if has_weekly:
        for cat, curr_amt in expenses_this_week.items():
            prev_amt = expenses_prev_week.get(cat, ZERO)
            diff = _q(curr_amt - prev_amt)
            if diff >= Decimal("300.00") and (prev_amt == ZERO or diff >= prev_amt * Decimal("0.25")):
                msg = f"You spent {format_inr(diff)} more on {cat} this week than last week."
                spikes.append(msg)
                insights.append(msg)
    else:
        insights.append(
            "Record expenses for a second week to unlock week-over-week spending comparisons."
        )

    if has_monthly:
        for cat, curr_amt in expenses_this_month.items():
            prev_amt = expenses_prev_month.get(cat, ZERO)
            if prev_amt > ZERO and curr_amt > prev_amt * Decimal("1.2"):
                diff = _q(curr_amt - prev_amt)
                insights.append(
                    f"Your {cat} spending is {format_inr(diff)} higher than last month."
                )

    if small_count >= 3:
        insights.append(
            f"You made {small_count} small purchases (₹200 or less) totalling "
            f"{format_inr(small_total)} this month."
        )

    if category_limits:
        for raw_cat, raw_limit in category_limits.items():
            cat = normalize_category(raw_cat)
            limit = _q(to_decimal(raw_limit, ZERO))
            spent = expenses_this_month.get(cat, ZERO)
            if limit > ZERO and spent > ZERO and spent <= limit * Decimal("0.8"):
                insights.append(f"Your {cat} spending is comfortably within your budget.")

    return SpendingInsightsReport(
        period_start=month_start,
        period_end=ref,
        total_expenses=_q(total_this_month),
        total_income=_q(total_income_this_month),
        total_savings_contributions=_q(total_savings_this_month),
        daily_spending_average=daily_avg,
        top_categories=top_cats,
        this_week_total=_q(total_this_week),
        last_week_total=_q(total_prev_week) if has_weekly else None,
        weekly_change_amount=weekly_diff,
        this_month_total=_q(total_this_month),
        previous_month_total=_q(total_prev_month) if has_monthly else None,
        monthly_change_amount=monthly_diff,
        small_purchases_count=small_count,
        small_purchases_total=_q(small_total),
        unusual_category_spikes=spikes,
        insights=insights,
        has_sufficient_weekly_history=has_weekly,
        has_sufficient_monthly_history=has_monthly,
    )

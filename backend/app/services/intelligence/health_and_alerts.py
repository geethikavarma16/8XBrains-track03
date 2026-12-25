"""Transparent Financial Health Indicators & preference-aware Smart Alerts."""

from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, List, Optional

from app.services.intelligence.budget_allocation import BudgetAllocationSummary
from app.services.intelligence.safe_to_spend import SafeToSpendReport
from app.services.intelligence.spending_analysis import SpendingInsightsReport
from app.utils.currency import ZERO, format_inr, to_decimal

TWO_DP = Decimal("0.01")


def _q(val: Decimal) -> Decimal:
    return val.quantize(TWO_DP, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class HealthComponent:
    name: str
    value_label: str
    score_contribution: int
    max_points: int
    explanation: str


@dataclass(frozen=True)
class FinancialHealthSummary:
    savings_progress_percent: Decimal
    budget_adherence_percent: Decimal
    fixed_obligation_burden_percent: Decimal
    debt_commitment_percent: Decimal
    emergency_fund_progress_percent: Decimal
    spending_consistency_label: str
    educational_indicator_score: Optional[int]
    score_breakdown: List[HealthComponent] = field(default_factory=list)
    disclaimer: str = (
        "This educational indicator summarizes your entered budget ratios only. "
        "It is NOT a credit score (CIBIL) or formal financial assessment."
    )


@dataclass(frozen=True)
class SmartAlert:
    alert_type: str  # safe_to_spend | budget_limit | upcoming_bill | savings | unusual_spending | recurring
    severity: str  # info | warning
    title: str
    message: str


def compute_financial_health_summary(
    *,
    safe_report: SafeToSpendReport,
    emergency_saved: Decimal | int | str = ZERO,
    emergency_target: Decimal | int | str = ZERO,
    total_goals_saved: Decimal | int | str = ZERO,
    total_goals_target: Decimal | int | str = ZERO,
    small_purchases_count: int = 0,
) -> FinancialHealthSummary:
    """Compute transparent, explainable financial ratios and optional educational score."""
    income = safe_report.total_income
    fixed_plus_emi = safe_report.fixed_expenses + safe_report.emi_payments
    emi = safe_report.emi_payments
    em_saved = _q(to_decimal(emergency_saved, ZERO))
    em_target = _q(to_decimal(emergency_target, ZERO))
    goals_saved = _q(to_decimal(total_goals_saved, ZERO))
    goals_target = _q(to_decimal(total_goals_target, ZERO))

    fixed_burden = (
        _q((fixed_plus_emi / income) * Decimal("100")) if income > ZERO else ZERO
    )
    debt_ratio = _q((emi / income) * Decimal("100")) if income > ZERO else ZERO
    em_progress = (
        _q(min(Decimal("100"), (em_saved / em_target) * Decimal("100")))
        if em_target > ZERO
        else ZERO
    )
    savings_progress = (
        _q(min(Decimal("100"), (goals_saved / goals_target) * Decimal("100")))
        if goals_target > ZERO
        else ZERO
    )

    if safe_report.flexible_budget > ZERO:
        spent = safe_report.recorded_variable_expenses
        if spent <= safe_report.flexible_budget:
            budget_adherence = Decimal("100.00")
        else:
            over_ratio = (spent - safe_report.flexible_budget) / safe_report.flexible_budget
            budget_adherence = _q(max(ZERO, Decimal("100") - (over_ratio * Decimal("100"))))
    else:
        budget_adherence = ZERO

    consistency_label = (
        "Steady"
        if small_purchases_count <= 2
        else ("Watch frequent small buys" if small_purchases_count >= 5 else "Moderate")
    )

    if income <= ZERO:
        return FinancialHealthSummary(
            savings_progress_percent=savings_progress,
            budget_adherence_percent=budget_adherence,
            fixed_obligation_burden_percent=fixed_burden,
            debt_commitment_percent=debt_ratio,
            emergency_fund_progress_percent=em_progress,
            spending_consistency_label=consistency_label,
            educational_indicator_score=None,
            score_breakdown=[],
        )

    # Transparent weighted educational indicator (max 100 pts)
    fixed_pts = 25 if fixed_burden <= 50 else (15 if fixed_burden <= 70 else 5)
    debt_pts = 20 if debt_ratio <= 15 else (12 if debt_ratio <= 30 else 4)
    adherence_pts = int((budget_adherence / Decimal("100")) * Decimal("25"))
    em_pts = int((em_progress / Decimal("100")) * Decimal("20"))
    savings_pts = int((savings_progress / Decimal("100")) * Decimal("10"))
    total_score = fixed_pts + debt_pts + adherence_pts + em_pts + savings_pts

    breakdown = [
        HealthComponent(
            name="Fixed-obligation burden",
            value_label=f"{fixed_burden:.0f}% of income",
            score_contribution=fixed_pts,
            max_points=25,
            explanation="Lower fixed bills + EMIs leave more room for savings and daily life.",
        ),
        HealthComponent(
            name="Debt repayment share",
            value_label=f"{debt_ratio:.0f}% of income",
            score_contribution=debt_pts,
            max_points=20,
            explanation="Keeping EMIs modest helps reduce monthly cash-flow pressure.",
        ),
        HealthComponent(
            name="Budget adherence",
            value_label=f"{budget_adherence:.0f}%",
            score_contribution=adherence_pts,
            max_points=25,
            explanation="Measures whether recorded flexible spending fits your planned limit.",
        ),
        HealthComponent(
            name="Emergency fund progress",
            value_label=f"{em_progress:.0f}%",
            score_contribution=em_pts,
            max_points=20,
            explanation="Tracks progress toward your safety cushion target.",
        ),
        HealthComponent(
            name="Savings goals progress",
            value_label=f"{savings_progress:.0f}%",
            score_contribution=savings_pts,
            max_points=10,
            explanation="Reflects cumulative contributions toward active goals.",
        ),
    ]

    return FinancialHealthSummary(
        savings_progress_percent=savings_progress,
        budget_adherence_percent=budget_adherence,
        fixed_obligation_burden_percent=fixed_burden,
        debt_commitment_percent=debt_ratio,
        emergency_fund_progress_percent=em_progress,
        spending_consistency_label=consistency_label,
        educational_indicator_score=total_score,
        score_breakdown=breakdown,
    )


def generate_smart_alerts(
    *,
    safe_report: SafeToSpendReport,
    budget_summary: Optional[BudgetAllocationSummary] = None,
    insights: Optional[SpendingInsightsReport] = None,
    upcoming_bill_count: int = 0,
    upcoming_bill_total: Decimal = ZERO,
    recurring_unused_count: int = 0,
    bill_reminders_enabled: bool = True,
    weekly_summary_enabled: bool = True,
    budget_alerts_enabled: bool = True,
) -> List[SmartAlert]:
    """Generate focused, non-noisy alerts respecting user notification preferences."""
    alerts: List[SmartAlert] = []

    if safe_report.remaining_flexible_budget < ZERO:
        alerts.append(
            SmartAlert(
                alert_type="safe_to_spend",
                severity="warning",
                title="Flexible budget exceeded",
                message=(
                    f"You are {format_inr(abs(safe_report.remaining_flexible_budget))} over your "
                    "flexible budget. Pausing non-essential buys protects bills and savings."
                ),
            )
        )
    elif safe_report.total_income > ZERO and safe_report.safe_to_spend_daily <= Decimal("150.00"):
        alerts.append(
            SmartAlert(
                alert_type="safe_to_spend",
                severity="info",
                title="Low daily Safe-to-Spend",
                message=(
                    f"Today's guideline is {format_inr(safe_report.safe_to_spend_daily)}. "
                    "Stick to essentials for the rest of this period."
                ),
            )
        )

    if budget_alerts_enabled and budget_summary:
        for msg in budget_summary.alerts[:3]:
            alerts.append(
                SmartAlert(
                    alert_type="budget_limit",
                    severity="warning",
                    title="Category budget update",
                    message=msg,
                )
            )

    if bill_reminders_enabled and upcoming_bill_count > 0 and upcoming_bill_total > ZERO:
        alerts.append(
            SmartAlert(
                alert_type="upcoming_bill",
                severity="info",
                title="Upcoming bills reserved",
                message=(
                    f"{upcoming_bill_count} upcoming bill(s) totalling "
                    f"{format_inr(upcoming_bill_total)} are already factored into Safe-to-Spend."
                ),
            )
        )

    if weekly_summary_enabled and insights and insights.unusual_category_spikes:
        alerts.append(
            SmartAlert(
                alert_type="unusual_spending",
                severity="info",
                title="Spending trend noticed",
                message=insights.unusual_category_spikes[0],
            )
        )

    if bill_reminders_enabled and recurring_unused_count > 0:
        alerts.append(
            SmartAlert(
                alert_type="recurring",
                severity="info",
                title="Unused subscriptions flagged",
                message=(
                    f"{recurring_unused_count} recurring payment(s) are marked for review in Leaks."
                ),
            )
        )

    return alerts

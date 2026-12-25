"""Savings Intelligence Engine for goal planning & budget feasibility checks."""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from app.utils.currency import ZERO, format_inr, to_decimal

TWO_DP = Decimal("0.01")


def _q(val: Decimal) -> Decimal:
    return val.quantize(TWO_DP, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class SavingsGoalPlan:
    goal_name: str
    target_amount: Decimal
    current_amount: Decimal
    remaining_amount: Decimal
    progress_percent: Decimal
    target_date: Optional[date]
    days_remaining: Optional[int]
    weeks_remaining: Optional[int]
    months_remaining: Optional[Decimal]
    required_monthly_contribution: Optional[Decimal]
    required_weekly_contribution: Optional[Decimal]
    is_realistic: bool
    on_schedule: Optional[bool]
    suggested_target_date: Optional[date]
    explanation: str
    disclaimer: str = (
        "Savings projections are planning estimates only and do not guarantee reaching a goal."
    )


def build_savings_plan(
    *,
    goal_name: str,
    target_amount: Decimal | int | str,
    current_amount: Decimal | int | str = ZERO,
    target_date: Optional[date] = None,
    monthly_available_for_savings: Optional[Decimal | int | str] = None,
    planned_monthly_contribution: Optional[Decimal | int | str] = None,
    reference_date: Optional[date] = None,
) -> SavingsGoalPlan:
    """Calculate required weekly/monthly savings and explain budget feasibility honestly."""
    ref = reference_date or date.today()
    target = _q(to_decimal(target_amount, ZERO))
    current = _q(to_decimal(current_amount, ZERO))
    remaining = _q(max(ZERO, target - current))
    progress = (
        _q(min(Decimal("100"), (current / target) * Decimal("100")))
        if target > ZERO
        else ZERO
    )

    available = (
        _q(to_decimal(monthly_available_for_savings, ZERO))
        if monthly_available_for_savings is not None
        else None
    )
    planned = (
        _q(to_decimal(planned_monthly_contribution, ZERO))
        if planned_monthly_contribution is not None
        else None
    )

    if remaining <= ZERO:
        return SavingsGoalPlan(
            goal_name=goal_name,
            target_amount=target,
            current_amount=current,
            remaining_amount=ZERO,
            progress_percent=Decimal("100.00"),
            target_date=target_date,
            days_remaining=0 if target_date else None,
            weeks_remaining=0 if target_date else None,
            months_remaining=ZERO if target_date else None,
            required_monthly_contribution=ZERO,
            required_weekly_contribution=ZERO,
            is_realistic=True,
            on_schedule=True,
            suggested_target_date=ref,
            explanation=f"You have already reached your {format_inr(target)} target for {goal_name}!",
        )

    if target_date is None:
        if planned and planned > ZERO:
            months_needed = max(1, math.ceil(float(remaining / planned)))
            suggested = ref + timedelta(days=months_needed * 30)
            return SavingsGoalPlan(
                goal_name=goal_name,
                target_amount=target,
                current_amount=current,
                remaining_amount=remaining,
                progress_percent=progress,
                target_date=None,
                days_remaining=None,
                weeks_remaining=None,
                months_remaining=Decimal(months_needed),
                required_monthly_contribution=planned,
                required_weekly_contribution=_q(planned / Decimal("4.33")),
                is_realistic=(available is None or planned <= available),
                on_schedule=None,
                suggested_target_date=suggested,
                explanation=(
                    f"{format_inr(remaining)} left to reach {goal_name}. At {format_inr(planned)}/month, "
                    f"you could reach it in roughly {months_needed} month(s)."
                ),
            )
        return SavingsGoalPlan(
            goal_name=goal_name,
            target_amount=target,
            current_amount=current,
            remaining_amount=remaining,
            progress_percent=progress,
            target_date=None,
            days_remaining=None,
            weeks_remaining=None,
            months_remaining=None,
            required_monthly_contribution=None,
            required_weekly_contribution=None,
            is_realistic=True,
            on_schedule=None,
            suggested_target_date=None,
            explanation=(
                f"{format_inr(remaining)} remains for {goal_name}. Set a target date to calculate "
                "required monthly and weekly contributions."
            ),
        )

    days_left = (target_date - ref).days
    if days_left <= 0:
        return SavingsGoalPlan(
            goal_name=goal_name,
            target_amount=target,
            current_amount=current,
            remaining_amount=remaining,
            progress_percent=progress,
            target_date=target_date,
            days_remaining=0,
            weeks_remaining=0,
            months_remaining=ZERO,
            required_monthly_contribution=remaining,
            required_weekly_contribution=remaining,
            is_realistic=False,
            on_schedule=False,
            suggested_target_date=(
                ref + timedelta(days=max(30, math.ceil(float(remaining / available)) * 30))
                if available and available > ZERO
                else ref + timedelta(days=180)
            ),
            explanation=(
                f"The target date has passed with {format_inr(remaining)} left. "
                "Consider extending the target date to build a calm savings plan."
            ),
        )

    weeks_left = max(1, math.ceil(days_left / 7))
    months_left = max(Decimal("1.00"), _q(Decimal(days_left) / Decimal("30.44")))
    req_monthly = _q(remaining / months_left)
    req_weekly = _q(remaining / Decimal(weeks_left))

    is_realistic = True
    suggested_date: Optional[date] = target_date
    explanation = (
        f"To save the remaining {format_inr(remaining)} for {goal_name} by {target_date.isoformat()}, "
        f"aim for about {format_inr(req_monthly)}/month ({format_inr(req_weekly)}/week)."
    )

    if available is not None and req_monthly > available:
        is_realistic = False
        if available > ZERO:
            months_needed = max(1, math.ceil(float(remaining / available)))
            suggested_date = ref + timedelta(days=months_needed * 30)
            explanation = (
                f"This timeline needs {format_inr(req_monthly)}/month, which is above your current "
                f"monthly room of {format_inr(available)}. Adjusting the date to roughly "
                f"{suggested_date.strftime('%b %Y')} or lowering the target makes it more sustainable."
            )
        else:
            suggested_date = None
            explanation = (
                f"This goal needs {format_inr(req_monthly)}/month, but your current budget has no "
                "positive savings room yet. Reducing fixed or flexible spending can help create space."
            )

    on_schedule: Optional[bool] = None
    if planned is not None:
        on_schedule = planned >= req_monthly

    return SavingsGoalPlan(
        goal_name=goal_name,
        target_amount=target,
        current_amount=current,
        remaining_amount=remaining,
        progress_percent=progress,
        target_date=target_date,
        days_remaining=days_left,
        weeks_remaining=weeks_left,
        months_remaining=months_left,
        required_monthly_contribution=req_monthly,
        required_weekly_contribution=req_weekly,
        is_realistic=is_realistic,
        on_schedule=on_schedule,
        suggested_target_date=suggested_date,
        explanation=explanation,
    )

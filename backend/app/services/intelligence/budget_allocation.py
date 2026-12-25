"""Customizable category-wise Budget Allocation Engine (no rigid percentage rules)."""

from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, List

from app.utils.categorization import CANONICAL_CATEGORIES, normalize_category
from app.utils.currency import ZERO, format_inr, to_decimal

TWO_DP = Decimal("0.01")


def _q(val: Decimal) -> Decimal:
    return val.quantize(TWO_DP, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class CategoryBudgetStatus:
    category: str
    limit_amount: Decimal
    spent_amount: Decimal
    remaining_amount: Decimal
    utilization_percent: Decimal
    status: str  # 'ok' | 'approaching' | 'exceeded' | 'unbudgeted'
    message: str


@dataclass(frozen=True)
class BudgetAllocationSummary:
    flexible_budget: Decimal
    total_allocated: Decimal
    unallocated_budget: Decimal
    over_allocated_by: Decimal
    total_spent: Decimal
    categories: List[CategoryBudgetStatus] = field(default_factory=list)
    alerts: List[str] = field(default_factory=list)


def evaluate_budget_allocation(
    *,
    flexible_budget: Decimal | int | str,
    category_limits: Dict[str, Decimal | int | str],
    spent_by_category: Dict[str, Decimal | int | str],
    approaching_threshold_percent: Decimal = Decimal("80"),
) -> BudgetAllocationSummary:
    """Evaluate custom category budgets against recorded spending."""
    flex = _q(to_decimal(flexible_budget, ZERO))

    norm_limits: Dict[str, Decimal] = {}
    for raw_cat, raw_limit in category_limits.items():
        cat = normalize_category(raw_cat)
        amt = _q(to_decimal(raw_limit, ZERO))
        if amt >= ZERO:
            norm_limits[cat] = _q(norm_limits.get(cat, ZERO) + amt)

    norm_spent: Dict[str, Decimal] = {}
    for raw_cat, raw_amt in spent_by_category.items():
        cat = normalize_category(raw_cat)
        amt = _q(to_decimal(raw_amt, ZERO))
        if amt > ZERO:
            norm_spent[cat] = _q(norm_spent.get(cat, ZERO) + amt)

    total_allocated = _q(sum(norm_limits.values(), ZERO))
    total_spent = _q(sum(norm_spent.values(), ZERO))
    unallocated = _q(max(ZERO, flex - total_allocated))
    over_allocated = _q(max(ZERO, total_allocated - max(ZERO, flex)))

    items: List[CategoryBudgetStatus] = []
    alerts: List[str] = []

    if over_allocated > ZERO:
        alerts.append(
            f"Your category budgets exceed your flexible budget by {format_inr(over_allocated)}. "
            "Adjust category limits or savings commitment to stay balanced."
        )

    ordered_cats = [c for c in CANONICAL_CATEGORIES if c in norm_limits or c in norm_spent]
    for cat in ordered_cats:
        limit = norm_limits.get(cat, ZERO)
        spent = norm_spent.get(cat, ZERO)
        remaining = _q(limit - spent)

        if limit <= ZERO:
            items.append(
                CategoryBudgetStatus(
                    category=cat,
                    limit_amount=ZERO,
                    spent_amount=spent,
                    remaining_amount=ZERO,
                    utilization_percent=ZERO,
                    status="unbudgeted",
                    message=f"{format_inr(spent)} spent with no custom limit set.",
                )
            )
            continue

        pct = _q((spent / limit) * Decimal("100"))
        if spent > limit:
            status = "exceeded"
            msg = f"Over budget by {format_inr(spent - limit)} ({pct:.0f}% used)."
            alerts.append(f"{cat} exceeded its budget by {format_inr(spent - limit)}.")
        elif pct >= approaching_threshold_percent:
            status = "approaching"
            msg = f"Approaching limit: {format_inr(remaining)} left ({pct:.0f}% used)."
            alerts.append(f"{cat} has used {pct:.0f}% of its {format_inr(limit)} budget.")
        else:
            status = "ok"
            msg = f"Within budget: {format_inr(remaining)} left."

        items.append(
            CategoryBudgetStatus(
                category=cat,
                limit_amount=limit,
                spent_amount=spent,
                remaining_amount=remaining,
                utilization_percent=pct,
                status=status,
                message=msg,
            )
        )

    return BudgetAllocationSummary(
        flexible_budget=flex,
        total_allocated=total_allocated,
        unallocated_budget=unallocated,
        over_allocated_by=over_allocated,
        total_spent=total_spent,
        categories=items,
        alerts=alerts,
    )

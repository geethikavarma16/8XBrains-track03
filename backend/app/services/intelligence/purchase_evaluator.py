"""Enhanced deterministic Purchase Decision Financial Engine.

Extends `evaluate_purchase_rules` with EMI impact, credit-card repayment risk,
savings-commitment protection, and transparent multi-point explanations.
Never treats credit limits as income and never invents cheaper products or links.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal, ROUND_HALF_UP
from typing import List, Optional

from app.services.purchase_service import evaluate_purchase_rules
from app.utils.currency import ZERO, format_inr, to_decimal

TWO_DP = Decimal("0.01")


def _q(val: Decimal) -> Decimal:
    return val.quantize(TWO_DP, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class PurchaseEvaluationReport:
    item_name: str
    purchase_amount: Decimal
    verdict: str  # SKIP_AND_SAVE | CHEAPER_SWAP | WAIT_24H | GOOD_BUY
    reason: str
    reason_points: List[str] = field(default_factory=list)
    amount_protected: Decimal = ZERO
    safe_to_spend_before: Decimal = ZERO
    safe_to_spend_after: Decimal = ZERO
    remaining_flexible_after: Decimal = ZERO
    emi_monthly_impact: Optional[Decimal] = None
    credit_repayment_risk: bool = False
    compromises_savings_or_bills: bool = False
    cooling_off_hours: int = 0
    disclaimer: str = (
        "Evaluated deterministically in Python. Credit limits are never treated as income, "
        "and PennyWise does not invent cheaper products, links, or prices."
    )


def evaluate_purchase_decision(
    *,
    item_name: str,
    purchase_amount: Decimal | int | str,
    safe_to_spend_today: Decimal | int | str,
    remaining_flexible_budget: Decimal | int | str,
    monthly_savings_commitment: Decimal | int | str = ZERO,
    already_own_similar: bool = False,
    is_urgent_need: bool = False,
    using_credit_or_emi: bool = False,
    emi_tenure_months: Optional[int] = None,
    can_repay_credit_in_full: Optional[bool] = None,
) -> PurchaseEvaluationReport:
    """Evaluate affordability, EMI/credit risk, bills & savings protection deterministically."""
    price = _q(to_decimal(purchase_amount, ZERO))
    safe_before = _q(to_decimal(safe_to_spend_today, ZERO))
    flex_before = _q(to_decimal(remaining_flexible_budget, ZERO))
    savings_target = _q(to_decimal(monthly_savings_commitment, ZERO))

    points: List[str] = []
    emi_monthly: Optional[Decimal] = None
    credit_risk = False
    compromises = price > flex_before

    if using_credit_or_emi:
        if emi_tenure_months and emi_tenure_months > 0:
            emi_monthly = _q(price / Decimal(emi_tenure_months))
            points.append(
                f"Estimated principal installment: {format_inr(emi_monthly)}/month over "
                f"{emi_tenure_months} months (interest/fees excluded if not provided)."
            )
            if emi_monthly > flex_before:
                credit_risk = True
                compromises = True
                points.append(
                    f"Monthly installment ({format_inr(emi_monthly)}) exceeds your remaining flexible budget."
                )
        if can_repay_credit_in_full is False or (not emi_tenure_months and price > flex_before):
            credit_risk = True
            compromises = True
            points.append(
                "Credit card limit is not income — carrying an unpaid balance risks high interest charges."
            )

    if compromises:
        points.append(
            f"{format_inr(price)} exceeds your remaining flexible budget ({format_inr(flex_before)}), "
            f"which risks essentials or your {format_inr(savings_target)} savings plan."
        )

    # Hard protection: credit risk or compromising bills/savings on a non-urgent buy
    if (credit_risk or compromises) and not is_urgent_need:
        safe_after = _q(safe_before - price)
        flex_after = _q(flex_before - price)
        reason = (
            f"Buying {item_name} for {format_inr(price)} would strain your budget or create "
            "credit repayment risk. Skipping protects essential bills and savings."
        )
        return PurchaseEvaluationReport(
            item_name=item_name,
            purchase_amount=price,
            verdict="SKIP_AND_SAVE",
            reason=reason,
            reason_points=points or [reason],
            amount_protected=price,
            safe_to_spend_before=safe_before,
            safe_to_spend_after=safe_after,
            remaining_flexible_after=flex_after,
            emi_monthly_impact=emi_monthly,
            credit_repayment_risk=credit_risk,
            compromises_savings_or_bills=compromises,
            cooling_off_hours=0,
        )

    base = evaluate_purchase_rules(
        item_name=item_name,
        purchase_amount=price,
        safe_to_spend_today=safe_before,
        remaining_flexible_budget=flex_before,
        already_own_similar=already_own_similar,
        is_urgent_need=is_urgent_need,
    )
    points.insert(0, base.reason)
    if already_own_similar and not is_urgent_need:
        points.append("You indicated you already own a similar item that can still be used.")
    cooling_hours = 24 if base.verdict == "WAIT_24H" else 0

    return PurchaseEvaluationReport(
        item_name=item_name,
        purchase_amount=price,
        verdict=base.verdict,
        reason=base.reason,
        reason_points=points,
        amount_protected=base.amount_protected,
        safe_to_spend_before=safe_before,
        safe_to_spend_after=base.safe_to_spend_after,
        remaining_flexible_after=base.remaining_flexible_after,
        emi_monthly_impact=emi_monthly,
        credit_repayment_risk=credit_risk,
        compromises_savings_or_bills=compromises,
        cooling_off_hours=cooling_hours,
    )

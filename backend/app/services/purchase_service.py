"""Deterministic Pause-Before-You-Buy purchase verdict engine.

AI may phrase friendly copy, but Python calculates affordability and money protected.
Never invents cheaper product prices or shopping links.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP

from app.utils.currency import ZERO, format_inr, to_decimal


@dataclass(frozen=True)
class PurchaseEvaluation:
    verdict: str  # SKIP_AND_SAVE | CHEAPER_SWAP | WAIT_24H | GOOD_BUY
    reason: str
    amount_protected: Decimal
    safe_to_spend_after: Decimal
    remaining_flexible_after: Decimal


def evaluate_purchase_rules(
    *,
    item_name: str,
    purchase_amount: Decimal | int | str,
    safe_to_spend_today: Decimal | int | str,
    remaining_flexible_budget: Decimal | int | str,
    already_own_similar: bool = False,
    is_urgent_need: bool = False,
) -> PurchaseEvaluation:
    """Apply deterministic personal finance rules to pick one of 4 verdicts."""
    price = to_decimal(purchase_amount)
    safe_today = to_decimal(safe_to_spend_today)
    remaining_flex = to_decimal(remaining_flexible_budget)

    safe_after = (safe_today - price).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    flex_after = (remaining_flex - price).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    if already_own_similar and not is_urgent_need:
        return PurchaseEvaluation(
            verdict="SKIP_AND_SAVE",
            reason=(
                f"You already have a similar {item_name}. Skipping keeps "
                f"{format_inr(price)} working toward your savings goal."
            ),
            amount_protected=price,
            safe_to_spend_after=safe_after,
            remaining_flexible_after=flex_after,
        )

    if not is_urgent_need and remaining_flex > ZERO and price > remaining_flex:
        return PurchaseEvaluation(
            verdict="SKIP_AND_SAVE",
            reason=(
                f"{format_inr(price)} exceeds your remaining flexible budget "
                f"({format_inr(remaining_flex)}). Skipping protects essentials."
            ),
            amount_protected=price,
            safe_to_spend_after=safe_after,
            remaining_flexible_after=flex_after,
        )

    if is_urgent_need and safe_today > ZERO and price > safe_today:
        return PurchaseEvaluation(
            verdict="CHEAPER_SWAP",
            reason=(
                f"This looks useful, but {format_inr(price)} is above today's Safe-to-Spend "
                f"({format_inr(safe_today)}). Compare lower-cost options you trust before buying."
            ),
            amount_protected=ZERO,
            safe_to_spend_after=safe_after,
            remaining_flexible_after=flex_after,
        )

    if not is_urgent_need and (safe_today <= ZERO or price > safe_today):
        return PurchaseEvaluation(
            verdict="WAIT_24H",
            reason=(
                f"Take a calm 24-hour pause before spending {format_inr(price)}. "
                "If it still matters tomorrow, review your flexible budget again."
            ),
            amount_protected=price,
            safe_to_spend_after=safe_after,
            remaining_flexible_after=flex_after,
        )

    return PurchaseEvaluation(
        verdict="GOOD_BUY",
        reason=(
            f"{format_inr(price)} fits inside today's Safe-to-Spend ({format_inr(safe_today)}) "
            f"and leaves {format_inr(max(ZERO, safe_after))} for today."
        ),
        amount_protected=ZERO,
        safe_to_spend_after=safe_after,
        remaining_flexible_after=flex_after,
    )

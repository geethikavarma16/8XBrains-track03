"""Sarvam 105B Pause-Before-You-Buy assistant backed by Python's deterministic rules.

Rule:
  - Python ALWAYS computes affordability and picks one verdict:
    SKIP_AND_SAVE | CHEAPER_SWAP | WAIT_24H | GOOD_BUY
  - Sarvam 105B only writes warm, concise, language-aware conversation around that decision.
  - Never invents cheaper product links, brands, or prices.
"""

from __future__ import annotations

from decimal import Decimal
from typing import List, Optional

from app.services.purchase_service import evaluate_purchase_rules
from app.services.sarvam.client import SarvamClient, SarvamValidationError
from app.services.sarvam.prompts import build_purchase_assistant_prompt
from app.services.sarvam.schemas import (
    MinimalUserFinancialContext,
    PurchaseChatResult,
)
from app.utils.currency import ZERO


def _select_follow_up_question(
    *,
    item_name: str,
    purchase_amount: Optional[Decimal],
    already_own_similar: Optional[bool],
    is_urgent_need: Optional[bool],
    language: str,
) -> Optional[str]:
    lang = language.lower()
    if purchase_amount is None:
        return (
            f"Aa {item_name} enta cost avuthundi?"
            if lang == "tenglish"
            else f"How much does the {item_name} cost?"
        )
    if already_own_similar is None:
        return (
            f"Meedaggara already pani chese {item_name} unda?"
            if lang == "tenglish"
            else f"Do you already have {item_name} that are working properly?"
        )
    if is_urgent_need is None:
        return (
            "Idi ipudu urgent need aa, leka just want aa?"
            if lang == "tenglish"
            else "Is this an urgent need right now, or mostly a want?"
        )
    return None


class SarvamPurchaseAssistant:
    """Conversational Pause-Before-You-Buy assistant with deterministic Python verdicts."""

    def __init__(self, client: Optional[SarvamClient] = None) -> None:
        self.client = client or SarvamClient()

    def _build_payload(
        self,
        *,
        user_message: str,
        context: MinimalUserFinancialContext,
        verdict: Optional[str],
        reason: Optional[str],
        follow_up_question: Optional[str],
    ) -> dict:
        system_prompt = build_purchase_assistant_prompt(
            context=context,
            verdict=verdict,
            reason=reason,
            follow_up_question=follow_up_question,
        )
        return {
            "model": self.client.settings.sarvam_llm_model,
            "temperature": 0.25,
            "max_tokens": 180,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_message.strip()[:500]},
            ],
        }

    def _extract_text(self, payload: dict, fallback: str) -> str:
        choices = payload.get("choices") or []
        if choices and isinstance(choices[0], dict):
            msg = choices[0].get("message") or {}
            if isinstance(msg, dict):
                content = str(msg.get("content") or "").strip()
                if content:
                    return content
        return fallback

    def evaluate_turn(
        self,
        *,
        user_message: str,
        item_name: str,
        purchase_amount: Optional[Decimal],
        safe_to_spend_today: Decimal,
        remaining_flexible_budget: Decimal,
        already_own_similar: Optional[bool] = None,
        is_urgent_need: Optional[bool] = None,
        context: Optional[MinimalUserFinancialContext] = None,
        memory_matches: Optional[List[str]] = None,
        request_verdict_now: bool = False,
    ) -> PurchaseChatResult:
        clean_item = (item_name or "").strip()
        if not clean_item:
            raise SarvamValidationError("Please tell me what you're thinking of buying.")

        ctx = context or MinimalUserFinancialContext(
            safe_to_spend_today=safe_to_spend_today,
            remaining_flexible_budget=remaining_flexible_budget,
        )
        matches = list(memory_matches or [])
        effective_owned = bool(already_own_similar) or bool(matches)

        follow_up = None
        if not request_verdict_now:
            follow_up = _select_follow_up_question(
                item_name=clean_item,
                purchase_amount=purchase_amount,
                already_own_similar=True if effective_owned else already_own_similar,
                is_urgent_need=is_urgent_need,
                language=ctx.preferred_language,
            )

        if follow_up is not None or purchase_amount is None:
            question = follow_up or f"How much does the {clean_item} cost?"
            if self.client.is_mock_active:
                return PurchaseChatResult(
                    reply=question,
                    language=ctx.preferred_language,
                    follow_up_question=question,
                    ready_for_verdict=False,
                    verdict=None,
                    reason=None,
                    amount_protected=None,
                    safe_to_spend_after=None,
                    remaining_flexible_after=None,
                    memory_matches=matches,
                    provider="mock",
                )
            payload = self.client.post_json(
                "/v2/chat/completions",
                self._build_payload(
                    user_message=user_message,
                    context=ctx,
                    verdict=None,
                    reason=None,
                    follow_up_question=question,
                ),
            )
            return PurchaseChatResult(
                reply=self._extract_text(payload, question),
                language=ctx.preferred_language,
                follow_up_question=question,
                ready_for_verdict=False,
                verdict=None,
                reason=None,
                amount_protected=None,
                safe_to_spend_after=None,
                remaining_flexible_after=None,
                memory_matches=matches,
                provider="sarvam",
            )

        # Deterministic Python calculation FIRST — AI never picks the verdict.
        decision = evaluate_purchase_rules(
            item_name=clean_item,
            purchase_amount=purchase_amount,
            safe_to_spend_today=safe_to_spend_today,
            remaining_flexible_budget=remaining_flexible_budget,
            already_own_similar=effective_owned,
            is_urgent_need=bool(is_urgent_need),
        )
        if self.client.is_mock_active:
            return PurchaseChatResult(
                reply=decision.reason,
                language=ctx.preferred_language,
                follow_up_question=None,
                ready_for_verdict=True,
                verdict=decision.verdict,
                reason=decision.reason,
                amount_protected=decision.amount_protected,
                safe_to_spend_after=decision.safe_to_spend_after,
                remaining_flexible_after=decision.remaining_flexible_after,
                memory_matches=matches,
                provider="mock",
            )
        payload = self.client.post_json(
            "/v2/chat/completions",
            self._build_payload(
                user_message=user_message,
                context=ctx,
                verdict=decision.verdict,
                reason=decision.reason,
                follow_up_question=None,
            ),
        )
        return PurchaseChatResult(
            reply=self._extract_text(payload, decision.reason),
            language=ctx.preferred_language,
            follow_up_question=None,
            ready_for_verdict=True,
            verdict=decision.verdict,
            reason=decision.reason,
            amount_protected=decision.amount_protected or ZERO,
            safe_to_spend_after=decision.safe_to_spend_after,
            remaining_flexible_after=decision.remaining_flexible_after,
            memory_matches=matches,
            provider="sarvam",
        )

"""Sarvam 105B conversational finance service (POST /v2/chat/completions).

Supports:
  - financial_suggestion
  - subscription_review
  - savings
  - education
"""

from __future__ import annotations

from typing import Dict, List, Optional

from app.services.sarvam.client import SarvamClient, SarvamValidationError
from app.services.sarvam.prompts import build_finance_chat_prompt
from app.services.sarvam.schemas import FinanceChatResult, MinimalUserFinancialContext


def _mock_reply(topic: str, message: str, context: MinimalUserFinancialContext) -> str:
    lang = context.preferred_language.lower()
    if topic == "subscription_review":
        if lang == "tenglish":
            return (
                "Meeru vadani subscriptions ni cancel chesthe prathi month savings penchukovachu. "
                "PennyWise cancellations ni manual ga track chestundi."
            )
        return (
            "Pausing unused subscriptions can free up monthly cash quickly. "
            "PennyWise tracks your cancellations manually without accessing your bank."
        )
    if topic == "savings":
        safe = f"₹{context.safe_to_spend_today}" if context.safe_to_spend_today is not None else "your budget"
        if lang == "tenglish":
            return f"Chinna steps tho kuda savings build avuthayi! Eeroju Safe-to-Spend {safe}."
        return f"Small consistent transfers build strong habits. Today's Safe-to-Spend is {safe}."
    if topic == "education":
        return (
            "An emergency fund covers 3–6 months of essentials in a safe liquid account. "
            "For long-term goals, SIPs spread investing over time to manage market ups and downs — "
            "though returns are never guaranteed."
        )
    safe = f"₹{context.safe_to_spend_today}" if context.safe_to_spend_today is not None else "your Safe-to-Spend"
    return (
        f"Checking {safe} before discretionary buys helps protect bills and savings. "
        f"Tell me more about '{message[:60]}' if you want a quick budget check."
    )


class SarvamChatService:
    """Handles financial suggestions, subscription review, savings, and education chats."""

    def __init__(self, client: Optional[SarvamClient] = None) -> None:
        self.client = client or SarvamClient()

    def _build_messages(
        self,
        user_message: str,
        *,
        topic: str,
        context: MinimalUserFinancialContext,
        history: Optional[List[Dict[str, str]]] = None,
    ) -> List[Dict[str, str]]:
        messages: List[Dict[str, str]] = [
            {
                "role": "system",
                "content": build_finance_chat_prompt(topic=topic, context=context),
            }
        ]
        if history:
            for item in history[-6:]:
                role = item.get("role")
                content = str(item.get("content", "")).strip()
                if role in {"user", "assistant"} and content:
                    messages.append({"role": role, "content": content[:500]})
        messages.append({"role": "user", "content": user_message.strip()[:800]})
        return messages

    def _extract_reply(self, payload: dict) -> str:
        choices = payload.get("choices") or []
        content = ""
        if choices and isinstance(choices[0], dict):
            message = choices[0].get("message") or {}
            if isinstance(message, dict):
                content = str(message.get("content") or "").strip()
        if not content:
            raise SarvamValidationError(
                "Received an empty reply from the assistant. Please try again."
            )
        return content

    def reply(
        self,
        user_message: str,
        *,
        topic: str = "financial_suggestion",
        context: Optional[MinimalUserFinancialContext] = None,
        history: Optional[List[Dict[str, str]]] = None,
    ) -> FinanceChatResult:
        clean = (user_message or "").strip()
        if not clean:
            raise SarvamValidationError("Please enter a question or message first.")
        ctx = context or MinimalUserFinancialContext()
        if self.client.is_mock_active:
            return FinanceChatResult(
                reply=_mock_reply(topic, clean, ctx),
                language=ctx.preferred_language,
                topic=topic,
                model=self.client.settings.sarvam_llm_model,
                provider="mock",
            )
        payload = self.client.post_json(
            "/v2/chat/completions",
            {
                "model": self.client.settings.sarvam_llm_model,
                "temperature": 0.3,
                "max_tokens": 220,
                "messages": self._build_messages(clean, topic=topic, context=ctx, history=history),
            },
        )
        return FinanceChatResult(
            reply=self._extract_reply(payload),
            language=ctx.preferred_language,
            topic=topic,
            model=self.client.settings.sarvam_llm_model,
            provider="sarvam",
        )

    async def areply(
        self,
        user_message: str,
        *,
        topic: str = "financial_suggestion",
        context: Optional[MinimalUserFinancialContext] = None,
        history: Optional[List[Dict[str, str]]] = None,
    ) -> FinanceChatResult:
        clean = (user_message or "").strip()
        if not clean:
            raise SarvamValidationError("Please enter a question or message first.")
        ctx = context or MinimalUserFinancialContext()
        if self.client.is_mock_active:
            return self.reply(clean, topic=topic, context=ctx, history=history)
        payload = await self.client.apost_json(
            "/v2/chat/completions",
            {
                "model": self.client.settings.sarvam_llm_model,
                "temperature": 0.3,
                "max_tokens": 220,
                "messages": self._build_messages(clean, topic=topic, context=ctx, history=history),
            },
        )
        return FinanceChatResult(
            reply=self._extract_reply(payload),
            language=ctx.preferred_language,
            topic=topic,
            model=self.client.settings.sarvam_llm_model,
            provider="sarvam",
        )

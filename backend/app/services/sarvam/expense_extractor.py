"""Sarvam 105B structured expense & income extraction service.

Verified endpoint (docs.sarvam.ai):
  POST https://api.sarvam.ai/v2/chat/completions
  model: sarvam-105b
  response_format: { type: 'json_schema', json_schema: { strict: true, ... } }

Never invents missing amounts, descriptions, dates, or payment methods.
"""

from __future__ import annotations

import json
import re
from decimal import Decimal
from typing import Optional

from app.services.sarvam.client import SarvamClient, SarvamValidationError
from app.services.sarvam.prompts import (
    EXPENSE_EXTRACTION_JSON_SCHEMA,
    build_expense_extraction_prompt,
)
from app.services.sarvam.schemas import (
    ExtractedExpenseResult,
    validate_extracted_payload,
)
from app.utils.categorization import infer_category_from_text, infer_income_source
from app.utils.currency import to_decimal


def _extract_amount(text: str) -> Optional[Decimal]:
    match = re.search(
        r"(?:₹|rs\.?\s*|rupees?\s*|inr\s*)?(\d{1,7}(?:,\d{2,3})*(?:\.\d{1,2})?)",
        text,
        re.I,
    )
    if not match:
        return None
    try:
        dec = to_decimal(match.group(1))
        return dec if dec > Decimal("0") else None
    except ValueError:
        return None


def _extract_payment_method(text: str) -> Optional[str]:
    lower = text.lower()
    if re.search(r"\b(upi|gpay|phonepe|paytm|google pay)\b", lower):
        return "UPI"
    if re.search(r"\b(cash|నగదు)\b", lower):
        return "Cash"
    if re.search(r"\b(card|credit|debit)\b", lower):
        return "Card"
    if re.search(r"\b(bank|neft|imps|transfer)\b", lower):
        return "Bank"
    return None


def _infer_short_description(text: str, *, is_income: bool, category: str, income_source: Optional[str]) -> Optional[str]:
    generic_only = re.match(
        r"^(nenu\s+)?(i\s+)?(ivala\s+|today\s+)?(spent|paid|bought|received|got|karchu)"
        r"(\s+(rs\.?|rupees?|₹|\d+|for|something|money|on|using|via|through|upi|cash|card|bank|chesanu|ayindi))*\s*\.?$",
        text.strip(),
        re.I,
    )
    if generic_only:
        return None
    if is_income:
        return income_source if income_source and income_source != "Other income" else None
    lower = text.lower()
    if "lunch" in lower:
        return "Lunch"
    if "dinner" in lower:
        return "Dinner"
    if "breakfast" in lower:
        return "Breakfast"
    if "grocer" in lower:
        return "Groceries"
    if "chai" in lower or "tea" in lower:
        return "Chai"
    if "coffee" in lower:
        return "Coffee"
    if "auto" in lower:
        return "Auto"
    if category != "Other":
        return category
    return None


def mock_extract_expense(text: str, language: str = "en") -> ExtractedExpenseResult:
    """Deterministic local extractor used ONLY when SARVAM_MOCK_MODE=true for offline tests."""
    clean = (text or "").strip()
    lower = clean.lower()
    amount = _extract_amount(clean)
    payment_method = _extract_payment_method(clean)

    is_income = bool(
        re.search(r"(received|earned|salary|stipend|internship|freelance|allowance|credited|vachindi)", lower)
        and not re.search(r"(spent|paid|bought|karchu|ichanu)", lower)
    )
    tx_type = "income" if is_income else "expense"
    category = "Other" if is_income else infer_category_from_text(clean)
    income_source = infer_income_source(clean) if is_income else None
    description = _infer_short_description(
        clean,
        is_income=is_income,
        category=category,
        income_source=income_source,
    )

    return validate_extracted_payload(
        {
            "transaction_type": tx_type,
            "amount": float(amount) if amount is not None else None,
            "currency": "INR",
            "description": description,
            "category": category,
            "income_source": income_source,
            "payment_method": payment_method,
            "transaction_date": None,
            "confidence": "high" if (amount is not None and description is not None) else ("medium" if amount is not None else "low"),
        },
        language=language,
        provider="mock",
    )


class SarvamExpenseExtractor:
    """Extracts and validates structured INR transactions using Sarvam 105B."""

    def __init__(self, client: Optional[SarvamClient] = None) -> None:
        self.client = client or SarvamClient()

    def _build_payload(self, transcript: str, language: str) -> dict:
        return {
            "model": self.client.settings.sarvam_llm_model,
            "temperature": 0,
            "response_format": EXPENSE_EXTRACTION_JSON_SCHEMA,
            "messages": [
                {"role": "system", "content": build_expense_extraction_prompt(language)},
                {"role": "user", "content": transcript},
            ],
        }

    def _parse_response(self, result: dict, language: str) -> ExtractedExpenseResult:
        choices = result.get("choices") or []
        raw_content = ""
        if choices and isinstance(choices[0], dict):
            msg = choices[0].get("message") or {}
            if isinstance(msg, dict):
                raw_content = str(msg.get("content") or "").strip()
        if not raw_content:
            raise SarvamValidationError(
                "Sorry, I couldn't understand that. Please try again or enter your expense manually."
            )
        try:
            parsed = json.loads(raw_content)
            return validate_extracted_payload(parsed, language=language, provider="sarvam")
        except (json.JSONDecodeError, ValueError) as exc:
            raise SarvamValidationError(
                "Sorry, I couldn't extract clean expense details. Please edit or enter it manually."
            ) from exc

    def extract(self, transcript: str, language: str = "en") -> ExtractedExpenseResult:
        clean = (transcript or "").strip()
        if not clean:
            raise SarvamValidationError(
                "Please speak or type your expense sentence first."
            )
        if self.client.is_mock_active:
            return mock_extract_expense(clean, language=language)
        payload = self.client.post_json("/v2/chat/completions", self._build_payload(clean, language))
        return self._parse_response(payload, language)

    async def aextract(self, transcript: str, language: str = "en") -> ExtractedExpenseResult:
        clean = (transcript or "").strip()
        if not clean:
            raise SarvamValidationError(
                "Please speak or type your expense sentence first."
            )
        if self.client.is_mock_active:
            return mock_extract_expense(clean, language=language)
        payload = await self.client.apost_json("/v2/chat/completions", self._build_payload(clean, language))
        return self._parse_response(payload, language)

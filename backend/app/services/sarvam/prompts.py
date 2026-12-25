"""Centralized prompts and Sarvam V2 JSON schemas for PennyWise.

Covers all 8 Sarvam 105B capabilities:
  1. Expense identification
  2. Income identification
  3. Expense categorization
  4. Purchase decision conversations
  5. Financial suggestions
  6. Subscription review conversations
  7. Savings-related conversations
  8. Beginner financial education
"""

from __future__ import annotations

from typing import Any, Dict

from app.services.sarvam.schemas import MinimalUserFinancialContext
from app.utils.categorization import CANONICAL_CATEGORIES

LANGUAGE_STYLE_RULES = {
    "en": "Respond in clear, warm, beginner-friendly Indian English.",
    "te": "Respond in natural, respectful Telugu script (simple spoken Telugu). Keep rupee numbers exact (e.g. ₹150).",
    "tenglish": "Respond in friendly conversational Tenglish (Telugu written in Latin letters). Keep rupee numbers exact (e.g. ₹150).",
    "hi": "Respond in warm, simple Hinglish or Hindi. Keep rupee numbers exact.",
    "ta": "Respond in clear, friendly Tamil or Tanglish. Keep rupee numbers exact.",
}

EXPENSE_EXTRACTION_JSON_SCHEMA: Dict[str, Any] = {
    "type": "json_schema",
    "json_schema": {
        "name": "pennywise_transaction_extraction",
        "strict": True,
        "schema": {
            "type": "object",
            "properties": {
                "transaction_type": {"type": "string", "enum": ["expense", "income"]},
                "amount": {"type": ["number", "null"]},
                "currency": {"type": "string", "enum": ["INR"]},
                "description": {"type": ["string", "null"]},
                "category": {"type": "string", "enum": list(CANONICAL_CATEGORIES)},
                "income_source": {"type": ["string", "null"]},
                "payment_method": {
                    "type": ["string", "null"],
                    "enum": ["UPI", "Cash", "Card", "Bank", None],
                },
                "transaction_date": {"type": ["string", "null"]},
                "confidence": {"type": "string", "enum": ["high", "medium", "low"]},
            },
            "required": [
                "transaction_type",
                "amount",
                "currency",
                "description",
                "category",
                "income_source",
                "payment_method",
                "transaction_date",
                "confidence",
            ],
            "additionalProperties": False,
        },
    },
}


def build_expense_extraction_prompt(language: str = "en") -> str:
    style = LANGUAGE_STYLE_RULES.get(language.lower(), LANGUAGE_STYLE_RULES["en"])
    return (
        "You are PennyWise's structured financial transaction extractor for Indian users.\n"
        "Input may be in English, Telugu, or Tenglish (Telugu-English mixed speech, e.g., "
        "'Nenu lunch ki 150 rupees spend chesanu.' means spent ₹150 on lunch).\n"
        f"{style}\n"
        "STRICT ACCURACY RULES:\n"
        "1. Distinguish 'expense' vs 'income' accurately (salary, stipend, internship, freelance, "
        "allowance, refund, credited = 'income').\n"
        "2. NEVER invent missing amounts, descriptions, payment methods, or dates.\n"
        "   - If no explicit rupee amount is mentioned, return amount: null.\n"
        "   - If what the money was spent on / received from is missing or vague (e.g. 'I spent 200'), "
        "return description: null and category: 'Other'.\n"
        "   - If payment method (UPI, Cash, Card, Bank) is not stated, return payment_method: null.\n"
        "   - If no calendar date (YYYY-MM-DD) is stated, return transaction_date: null.\n"
        "3. Never alter or round spoken rupee amounts.\n"
        f"4. Choose category strictly from: {', '.join(CANONICAL_CATEGORIES)}."
    )


def build_purchase_assistant_prompt(
    *,
    context: MinimalUserFinancialContext,
    verdict: str | None = None,
    reason: str | None = None,
    follow_up_question: str | None = None,
) -> str:
    style = LANGUAGE_STYLE_RULES.get(context.preferred_language.lower(), LANGUAGE_STYLE_RULES["en"])
    ctx_lines = "\n".join(context.to_prompt_lines())
    if verdict and reason:
        decision_block = (
            f"Python's rule engine already computed the verdict: {verdict}.\n"
            f"Factual explanation to preserve exactly: {reason}\n"
            "Write 1-2 short, warm, non-judgmental sentences explaining this verdict. "
            "Do NOT change the verdict, numbers, or invent cheaper product brands, links, or prices."
        )
    else:
        decision_block = (
            f"Ask ONLY this friendly follow-up question in natural phrasing (max 2 short sentences): "
            f"{follow_up_question or 'Do you already own something similar that still works well?'}\n"
            "Do NOT give a final verdict yet and do NOT invent cheaper products or prices."
        )
    return (
        "You are PennyWise Pause-Before-You-Buy, a calm, friendly financial companion for young Indians.\n"
        f"{style}\n"
        "Minimal approved user context:\n"
        f"{ctx_lines}\n"
        f"{decision_block}"
    )


TOPIC_INSTRUCTIONS = {
    "financial_suggestion": (
        "Offer practical, non-judgmental, beginner-friendly money-saving habits grounded only in the "
        "provided numbers. Never invent bank transactions or guarantee investment returns."
    ),
    "subscription_review": (
        "Help the user calmly review recurring subscriptions and spot low-usage spending. "
        "Remind them PennyWise tracks cancellations manually and never touches their bank."
    ),
    "savings": (
        "Encourage consistent emergency-fund and goal-based saving in simple Indian Rupees (₹). "
        "Celebrate small progress without pressuring the user."
    ),
    "education": (
        "Explain investing and personal finance concepts (emergency funds, SIPs, compounding, risk, "
        "diversification, inflation) in simple everyday language for beginners. Never promise returns."
    ),
}


def build_finance_chat_prompt(
    *,
    topic: str,
    context: MinimalUserFinancialContext,
) -> str:
    style = LANGUAGE_STYLE_RULES.get(context.preferred_language.lower(), LANGUAGE_STYLE_RULES["en"])
    topic_rule = TOPIC_INSTRUCTIONS.get(topic, TOPIC_INSTRUCTIONS["financial_suggestion"])
    ctx_lines = "\n".join(context.to_prompt_lines())
    return (
        "You are PennyWise, a friendly Indian personal finance companion helping users build healthier money habits.\n"
        f"{style}\n"
        f"{topic_rule}\n"
        "Keep responses short (2-4 concise sentences). Never invent user history, amounts, or live market prices.\n"
        "Minimal approved user context:\n"
        f"{ctx_lines}"
    )

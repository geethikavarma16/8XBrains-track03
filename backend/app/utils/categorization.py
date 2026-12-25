"""Canonical category normalization and lightweight keyword hints."""

from __future__ import annotations

import re
from typing import Optional

CANONICAL_CATEGORIES = (
    "Food & Dining",
    "Groceries",
    "Transport",
    "Shopping",
    "Bills & Utilities",
    "Education",
    "Health",
    "Entertainment",
    "Travel",
    "Personal Care",
    "Other",
)

INCOME_SOURCES = (
    "Salary",
    "Internship stipend",
    "Freelance income",
    "Allowance",
    "Business income",
    "Other income",
)

_CATEGORY_ALIASES = {
    "food": "Food & Dining",
    "dining": "Food & Dining",
    "food & dining": "Food & Dining",
    "restaurant": "Food & Dining",
    "meal": "Food & Dining",
    "grocery": "Groceries",
    "groceries": "Groceries",
    "transport": "Transport",
    "commute": "Transport",
    "ride": "Transport",
    "shopping": "Shopping",
    "clothes": "Shopping",
    "bills": "Bills & Utilities",
    "utilities": "Bills & Utilities",
    "bills & utilities": "Bills & Utilities",
    "education": "Education",
    "fees": "Education",
    "health": "Health",
    "medical": "Health",
    "pharmacy": "Health",
    "entertainment": "Entertainment",
    "movies": "Entertainment",
    "travel": "Travel",
    "trip": "Travel",
    "personal care": "Personal Care",
    "grooming": "Personal Care",
    "other": "Other",
}


def normalize_category(raw: Optional[str]) -> str:
    """Normalize raw category labels into one of the 11 canonical PennyWise categories."""
    if not raw:
        return "Other"
    key = re.sub(r"\s+", " ", raw.strip().lower())
    if key in _CATEGORY_ALIASES:
        return _CATEGORY_ALIASES[key]
    for category in CANONICAL_CATEGORIES:
        if category.lower() == key:
            return category
    return "Other"


def infer_category_from_text(text: str) -> str:
    """Lightweight deterministic fallback classifier for offline/mock testing."""
    lower = text.lower()
    if re.search(r"(lunch|dinner|breakfast|food|tiffin|chai|tea|coffee|snack|biryani|dosa|meal|లంచ్|భోజనం)", lower):
        return "Food & Dining"
    if re.search(r"(grocer|milk|vegetable|fruit|supermarket|mart|rice|kirana|కూరగాయలు)", lower):
        return "Groceries"
    if re.search(r"(auto|cab|uber|ola|rapido|metro|bus|petrol|fuel|ride|ఆటో|బస్సు)", lower):
        return "Transport"
    if re.search(r"(travel|train|flight|hotel|trip|vacation)", lower):
        return "Travel"
    if re.search(r"(shirt|dress|bag|handbag|shoe|amazon|myntra|clothes|watch|shopping)", lower):
        return "Shopping"
    if re.search(r"(bill|electric|internet|wifi|recharge|mobile|rent|broadband|water|gas)", lower):
        return "Bills & Utilities"
    if re.search(r"(book|course|tuition|college|exam|fee|stationery|notebook)", lower):
        return "Education"
    if re.search(r"(medicine|doctor|pharmacy|health|tablet|hospital|clinic)", lower):
        return "Health"
    if re.search(r"(movie|netflix|spotify|game|concert|cinema)", lower):
        return "Entertainment"
    if re.search(r"(haircut|salon|skincare|soap|shampoo|lipstick|grooming)", lower):
        return "Personal Care"
    return "Other"


def infer_income_source(text: str) -> str:
    lower = text.lower()
    if re.search(r"(internship|stipend)", lower):
        return "Internship stipend"
    if re.search(r"(salary|జీతం)", lower):
        return "Salary"
    if re.search(r"(freelance|client|project)", lower):
        return "Freelance income"
    if re.search(r"(allowance|pocket money|parents)", lower):
        return "Allowance"
    if re.search(r"(business|sales)", lower):
        return "Business income"
    return "Other income"

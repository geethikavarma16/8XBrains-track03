"""Backwards-compatible facade re-exporting from the modular `app.services.sarvam` package."""

from __future__ import annotations

from app.services.sarvam import (
    ExtractedExpenseResult,
    SarvamAuthError,
    SarvamConfigurationError,
    SarvamError,
    SarvamRateLimitError,
    SarvamService,
    SarvamTimeoutError,
    SarvamUpstreamError,
    SarvamValidationError,
    mock_extract_expense,
)

__all__ = [
    "ExtractedExpenseResult",
    "SarvamAuthError",
    "SarvamConfigurationError",
    "SarvamError",
    "SarvamRateLimitError",
    "SarvamService",
    "SarvamTimeoutError",
    "SarvamUpstreamError",
    "SarvamValidationError",
    "mock_extract_expense",
]

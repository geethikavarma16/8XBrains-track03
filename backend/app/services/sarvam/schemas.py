"""Validated schemas, official Sarvam constants, and strict payload validators.

Uses pure-Python dataclasses and explicit validation helpers so every validator runs
identically in FastAPI (alongside Pydantic v2 route models) and in stdlib-only unit tests.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from app.utils.categorization import (
    CANONICAL_CATEGORIES,
    infer_income_source,
    normalize_category,
)
from app.utils.currency import to_decimal

# Official Sarvam Saaras REST audio constraints (docs.sarvam.ai)
SUPPORTED_AUDIO_EXTENSIONS = frozenset(
    {
        ".wav",
        ".mp3",
        ".aac",
        ".aiff",
        ".ogg",
        ".opus",
        ".flac",
        ".mp4",
        ".m4a",
        ".amr",
        ".wma",
        ".webm",
        ".pcm",
    }
)
SUPPORTED_AUDIO_MIME_TYPES = frozenset(
    {
        "audio/wav",
        "audio/x-wav",
        "audio/wave",
        "audio/mpeg",
        "audio/mp3",
        "audio/aac",
        "audio/aiff",
        "audio/x-aiff",
        "audio/ogg",
        "audio/opus",
        "audio/flac",
        "audio/mp4",
        "audio/m4a",
        "audio/x-m4a",
        "audio/amr",
        "audio/x-ms-wma",
        "audio/webm",
        "video/webm",
        "audio/pcm",
        "application/octet-stream",
    }
)
MAX_AUDIO_BYTES = 10 * 1024 * 1024  # 10 MB safety cap for mobile clips
MAX_REST_AUDIO_SECONDS = 30  # Official Saaras REST limit is 30 seconds per request
SUPPORTED_STT_MODES = frozenset({"transcribe", "translate", "verbatim", "translit", "codemix"})

# Official Sarvam Saaras / Bulbul language codes (docs.sarvam.ai)
SUPPORTED_STT_LANGUAGES = frozenset(
    {
        "unknown",
        "en-IN",
        "en-US",
        "hi-IN",
        "bn-IN",
        "kn-IN",
        "ml-IN",
        "mr-IN",
        "od-IN",
        "pa-IN",
        "ta-IN",
        "te-IN",
        "gu-IN",
        "as-IN",
        "brx-IN",
        "doi-IN",
        "kok-IN",
        "ks-IN",
        "mai-IN",
        "mni-IN",
        "ne-IN",
        "sa-IN",
        "sat-IN",
        "sd-IN",
        "ur-IN",
    }
)

SUPPORTED_TTS_LANGUAGES = frozenset(
    {
        "en-IN",
        "hi-IN",
        "bn-IN",
        "ta-IN",
        "te-IN",
        "kn-IN",
        "ml-IN",
        "mr-IN",
        "gu-IN",
        "pa-IN",
        "od-IN",
    }
)

# Verified official lowercase bulbul:v3 speaker catalog (docs.sarvam.ai)
BULBUL_V3_SPEAKERS = frozenset(
    {
        "shubh",
        "aditya",
        "rahul",
        "rohan",
        "amit",
        "dev",
        "ratan",
        "varun",
        "manan",
        "sumit",
        "kabir",
        "aayan",
        "ashutosh",
        "advait",
        "anand",
        "tarun",
        "sunny",
        "mani",
        "gokul",
        "vijay",
        "mohit",
        "rehan",
        "soham",
        "ritu",
        "priya",
        "neha",
        "pooja",
        "simran",
        "kavya",
        "ishita",
        "shreya",
        "roopa",
        "tanya",
        "shruti",
        "suhani",
        "kavitha",
        "rupali",
    }
)
MAX_TTS_CHARS = 2500  # Official Bulbul REST API max text length

PAYMENT_METHODS = ("UPI", "Cash", "Card", "Bank")
CONFIDENCE_LEVELS = frozenset({"high", "medium", "low"})
PURCHASE_VERDICTS = frozenset({"SKIP_AND_SAVE", "CHEAPER_SWAP", "WAIT_24H", "GOOD_BUY"})


@dataclass(frozen=True)
class TranscriptionResult:
    transcript: str
    language_code: str
    mode: str
    model: str
    provider: str  # 'sarvam' | 'mock'


@dataclass(frozen=True)
class ExtractedExpenseResult:
    transaction_type: str  # 'expense' | 'income'
    amount: Optional[Decimal]
    currency: str
    description: Optional[str]
    category: str
    income_source: Optional[str]
    payment_method: Optional[str]  # Never invented — None when not spoken/typed
    transaction_date: Optional[str]  # ISO date only if explicitly stated — else None
    confidence: str
    needs_clarification: bool
    clarification_question: Optional[str]
    confirmation_prompt: Optional[str]
    provider: str  # 'sarvam' | 'mock'


@dataclass(frozen=True)
class MinimalUserFinancialContext:
    """Least-privilege financial context shared with Sarvam 105B.

    Excludes email, phone, password hashes, bank account numbers, and full ledgers.
    """

    preferred_language: str = "en"
    safe_to_spend_today: Optional[Decimal] = None
    remaining_flexible_budget: Optional[Decimal] = None
    monthly_spending_budget: Optional[Decimal] = None
    relevant_savings_goals: Tuple[str, ...] = ()
    approved_owned_items: Tuple[str, ...] = ()

    def to_prompt_lines(self) -> List[str]:
        lines: List[str] = [f"- Preferred language: {self.preferred_language}"]
        if self.safe_to_spend_today is not None:
            lines.append(f"- Safe-to-Spend Today: ₹{self.safe_to_spend_today}")
        if self.remaining_flexible_budget is not None:
            lines.append(f"- Remaining flexible monthly budget: ₹{self.remaining_flexible_budget}")
        if self.monthly_spending_budget is not None:
            lines.append(f"- Monthly spending budget: ₹{self.monthly_spending_budget}")
        if self.relevant_savings_goals:
            lines.append(f"- Relevant savings goals: {', '.join(self.relevant_savings_goals[:3])}")
        if self.approved_owned_items:
            lines.append(
                f"- User-approved owned items: {', '.join(self.approved_owned_items[:5])}"
            )
        return lines


@dataclass(frozen=True)
class PurchaseChatResult:
    reply: str
    language: str
    follow_up_question: Optional[str]
    ready_for_verdict: bool
    verdict: Optional[str]
    reason: Optional[str]
    amount_protected: Optional[Decimal]
    safe_to_spend_after: Optional[Decimal]
    remaining_flexible_after: Optional[Decimal]
    memory_matches: List[str] = field(default_factory=list)
    provider: str = "mock"
    disclaimer: str = (
        "PennyWise calculates affordability in Python and never invents cheaper products or prices."
    )


@dataclass(frozen=True)
class FinanceChatResult:
    reply: str
    language: str
    topic: str
    model: str
    provider: str


@dataclass(frozen=True)
class SpeechSynthesisResult:
    audio_base64: str
    mime_type: str
    model: str
    speaker: str
    language_code: str
    provider: str
    text_length: int


def normalize_language_code(raw: Optional[str], *, for_tts: bool = False) -> str:
    value = (raw or "").strip()
    alias = {
        "en": "en-IN",
        "te": "te-IN",
        "tenglish": "en-IN",
        "hi": "hi-IN",
        "ta": "ta-IN",
        "kn": "kn-IN",
        "ml": "ml-IN",
        "mr": "mr-IN",
        "bn": "bn-IN",
        "gu": "gu-IN",
        "pa": "pa-IN",
        "od": "od-IN",
        "or": "od-IN",
        "auto": "unknown",
    }
    mapped = alias.get(value.lower(), value)
    allowed = SUPPORTED_TTS_LANGUAGES if for_tts else SUPPORTED_STT_LANGUAGES
    if mapped in allowed:
        return mapped
    return "en-IN" if for_tts else "unknown"


def normalize_payment_method(raw: Any) -> Optional[str]:
    if not isinstance(raw, str):
        return None
    cleaned = raw.strip().lower()
    if not cleaned:
        return None
    if cleaned in {"upi", "gpay", "google pay", "phonepe", "paytm"}:
        return "UPI"
    if cleaned in {"cash", "నగదు"}:
        return "Cash"
    if cleaned in {"card", "credit", "debit", "credit card", "debit card"}:
        return "Card"
    if cleaned in {"bank", "bank transfer", "neft", "imps", "rtgs"}:
        return "Bank"
    return None


def infer_mime_type(filename: str, provided_mime: Optional[str] = None) -> str:
    if provided_mime:
        clean = provided_mime.split(";")[0].strip().lower()
        if clean in SUPPORTED_AUDIO_MIME_TYPES and clean != "application/octet-stream":
            return clean
    ext = Path(filename or "").suffix.lower()
    ext_map = {
        ".wav": "audio/wav",
        ".mp3": "audio/mpeg",
        ".aac": "audio/aac",
        ".aiff": "audio/aiff",
        ".ogg": "audio/ogg",
        ".opus": "audio/opus",
        ".flac": "audio/flac",
        ".mp4": "audio/mp4",
        ".m4a": "audio/mp4",
        ".amr": "audio/amr",
        ".wma": "audio/x-ms-wma",
        ".webm": "audio/webm",
        ".pcm": "audio/pcm",
    }
    return ext_map.get(ext, "audio/webm")


def validate_audio_upload(
    audio_bytes: bytes,
    filename: str,
    content_type: Optional[str] = None,
) -> Tuple[bool, Optional[str]]:
    if not audio_bytes:
        return False, "No audio data was received. Please record again or enter your expense manually."
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        return (
            False,
            "Audio recording is too large. Please keep voice notes under 30 seconds (max 10 MB).",
        )
    ext = Path(filename or "").suffix.lower()
    clean_mime = (content_type or "").split(";")[0].strip().lower()
    if ext and ext not in SUPPORTED_AUDIO_EXTENSIONS:
        return (
            False,
            f"Unsupported audio format '{ext}'. Supported formats include WAV, MP3, M4A, OGG, and WebM.",
        )
    if clean_mime and clean_mime not in SUPPORTED_AUDIO_MIME_TYPES:
        return (
            False,
            f"Unsupported audio content type '{clean_mime}'. Please upload a standard voice recording.",
        )
    return True, None


def validate_tts_input(
    text: str,
    language_code: str,
    speaker: str,
) -> Tuple[str, str, str, Optional[str]]:
    clean_text = (text or "").strip()
    if not clean_text:
        return "", "en-IN", "priya", "Please provide text to convert to speech."
    if len(clean_text) > MAX_TTS_CHARS:
        return (
            "",
            "en-IN",
            "priya",
            f"Text is too long for voice playback (max {MAX_TTS_CHARS} characters).",
        )
    resolved_lang = normalize_language_code(language_code, for_tts=True)
    clean_speaker = (speaker or "priya").strip().lower()
    if clean_speaker not in BULBUL_V3_SPEAKERS:
        clean_speaker = "shubh"
    return clean_text, resolved_lang, clean_speaker, None


def _build_confirmation_prompt(
    *,
    tx_type: str,
    amount: Optional[Decimal],
    description: Optional[str],
    category: str,
    income_source: Optional[str],
    language: str,
) -> Optional[str]:
    if amount is None or not description:
        return None
    amt_str = f"₹{int(amount)}" if amount == amount.to_integral_value() else f"₹{amount:.2f}"
    lang = (language or "en").lower()
    label = income_source or description if tx_type == "income" else category
    if lang == "tenglish":
        if tx_type == "income":
            return f"{amt_str} ni {label} income ga record cheyyala?"
        return f"{amt_str} ni {label} category lo record cheyyala?"
    if lang == "te":
        if tx_type == "income":
            return f"{amt_str} ను {label} ఆదాయంగా నమోదు చేయమంటారా?"
        return f"{amt_str} ను {label} విభాగంలో నమోదు చేయమంటారా?"
    if tx_type == "income":
        return f"Should I record {amt_str} as income from {label}?"
    return f"Should I record {amt_str} under {label}?"


def _build_clarification_question(
    *,
    tx_type: str,
    amount: Optional[Decimal],
    description: Optional[str],
    language: str,
) -> Optional[str]:
    lang = (language or "en").lower()
    if amount is None:
        if lang == "tenglish":
            return "Enta amount vachindi?" if tx_type == "income" else "Enta amount spend chesaru?"
        if lang == "te":
            return "ఎంత మొత్తం వచ్చింది?" if tx_type == "income" else "ఎంత మొత్తం ఖర్చు చేశారు?"
        return "How much did you receive?" if tx_type == "income" else "How much did you pay?"
    if not description:
        amt_str = f"₹{int(amount)}" if amount == amount.to_integral_value() else f"₹{amount:.2f}"
        if lang == "tenglish":
            return (
                f"{amt_str} ekkada nunchi vachindi?"
                if tx_type == "income"
                else f"{amt_str} deni kosam spend chesaru?"
            )
        if lang == "te":
            return (
                f"{amt_str} ఎక్కడి నుండి వచ్చింది?"
                if tx_type == "income"
                else f"{amt_str} దేని కోసం ఖర్చు చేశారు?"
            )
        return (
            f"Where did you receive {amt_str} from?"
            if tx_type == "income"
            else f"What did you spend {amt_str} on?"
        )
    return None


def validate_extracted_payload(
    parsed: Dict[str, Any],
    *,
    language: str = "en",
    provider: str = "sarvam",
) -> ExtractedExpenseResult:
    """Strictly validate Sarvam 105B JSON output before passing to financial logic.

    Never invents missing amounts, dates, descriptions, or payment methods.
    """
    if not isinstance(parsed, dict):
        raise ValueError("Model returned non-object JSON payload.")

    raw_type = str(parsed.get("transaction_type", "")).strip().lower()
    tx_type = "income" if raw_type == "income" else "expense"

    amount: Optional[Decimal] = None
    raw_amount = parsed.get("amount")
    if raw_amount is not None and not isinstance(raw_amount, bool):
        try:
            candidate = to_decimal(str(raw_amount))
            if candidate > Decimal("0"):
                amount = candidate
        except (ValueError, TypeError):
            amount = None

    raw_desc = parsed.get("description")
    description: Optional[str] = None
    if isinstance(raw_desc, str) and raw_desc.strip():
        cleaned = raw_desc.strip()[:200]
        if cleaned.lower() not in {"something", "item", "expense", "income", "unknown", "n/a", "none"}:
            description = cleaned

    if tx_type == "income":
        category = "Other"
        raw_source = parsed.get("income_source")
        if isinstance(raw_source, str) and raw_source.strip():
            income_source: Optional[str] = raw_source.strip()[:80]
        elif description:
            income_source = infer_income_source(description)
        else:
            income_source = None
    else:
        raw_cat = parsed.get("category")
        if description is None:
            category = "Other"
        else:
            category = normalize_category(raw_cat if isinstance(raw_cat, str) else None)
        income_source = None

    payment_method = normalize_payment_method(parsed.get("payment_method"))

    tx_date: Optional[str] = None
    raw_date = parsed.get("transaction_date")
    if isinstance(raw_date, str) and raw_date.strip():
        try:
            tx_date = date.fromisoformat(raw_date.strip()).isoformat()
        except ValueError:
            tx_date = None

    raw_conf = str(parsed.get("confidence", "medium")).strip().lower()
    confidence = raw_conf if raw_conf in CONFIDENCE_LEVELS else "medium"

    needs_clarification = amount is None or description is None
    if needs_clarification and confidence == "high":
        confidence = "low" if amount is None else "medium"

    clarification_question = _build_clarification_question(
        tx_type=tx_type,
        amount=amount,
        description=description,
        language=language,
    )
    confirmation_prompt = _build_confirmation_prompt(
        tx_type=tx_type,
        amount=amount,
        description=description,
        category=category,
        income_source=income_source,
        language=language,
    )

    return ExtractedExpenseResult(
        transaction_type=tx_type,
        amount=amount,
        currency="INR",
        description=description,
        category=category if category in CANONICAL_CATEGORIES else "Other",
        income_source=income_source,
        payment_method=payment_method,
        transaction_date=tx_date,
        confidence=confidence,
        needs_clarification=needs_clarification,
        clarification_question=clarification_question,
        confirmation_prompt=confirmation_prompt,
        provider=provider,
    )

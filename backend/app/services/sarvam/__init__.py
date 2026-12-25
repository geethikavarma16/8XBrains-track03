"""Modular Sarvam AI service package for PennyWise.

Structure:
  - client.py              Central HTTP client, auth headers, retries, safe logging
  - speech_to_text.py      Sarvam Saaras (saaras:v4) STT
  - expense_extractor.py   Sarvam 105B structured expense/income extraction
  - purchase_assistant.py  Sarvam 105B Pause-Before-You-Buy (Python rule verdicts)
  - chat.py                Sarvam 105B suggestions, subscriptions, savings & education
  - text_to_speech.py      Optional Sarvam Bulbul (bulbul:v3) TTS
  - prompts.py             Centralized prompts and V2 json_schema definitions
  - schemas.py             Validated dataclasses, limits, and strict validators
"""

from __future__ import annotations

from dataclasses import asdict
from typing import Any, Dict, Optional

from app.core.config import Settings
from app.services.sarvam.chat import SarvamChatService
from app.services.sarvam.client import (
    SarvamAuthError,
    SarvamClient,
    SarvamConfigurationError,
    SarvamError,
    SarvamRateLimitError,
    SarvamTimeoutError,
    SarvamUpstreamError,
    SarvamValidationError,
)
from app.services.sarvam.expense_extractor import SarvamExpenseExtractor, mock_extract_expense
from app.services.sarvam.purchase_assistant import SarvamPurchaseAssistant
from app.services.sarvam.schemas import (
    BULBUL_V3_SPEAKERS,
    MAX_AUDIO_BYTES,
    MAX_TTS_CHARS,
    ExtractedExpenseResult,
    FinanceChatResult,
    MinimalUserFinancialContext,
    PurchaseChatResult,
    SpeechSynthesisResult,
    TranscriptionResult,
    validate_audio_upload,
    validate_extracted_payload,
    validate_tts_input,
)
from app.services.sarvam.speech_to_text import SarvamSpeechToTextService
from app.services.sarvam.text_to_speech import SarvamTextToSpeechService


class SarvamService:
    """Unified facade delegating each task to its single-responsibility Sarvam module."""

    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.client = SarvamClient(settings=settings)
        self.settings = self.client.settings
        self.stt = SarvamSpeechToTextService(self.client)
        self.extractor = SarvamExpenseExtractor(self.client)
        self.purchase = SarvamPurchaseAssistant(self.client)
        self.chat = SarvamChatService(self.client)
        self.tts = SarvamTextToSpeechService(self.client)

    def transcribe_audio(
        self,
        audio_bytes: bytes,
        filename: str = "expense.webm",
        language_code: str = "unknown",
        mode: str = "codemix",
        content_type: Optional[str] = None,
    ) -> Dict[str, Any]:
        return asdict(
            self.stt.transcribe(
                audio_bytes,
                filename=filename,
                content_type=content_type,
                language_code=language_code,
                mode=mode,
            )
        )

    async def atranscribe_audio(
        self,
        audio_bytes: bytes,
        filename: str = "expense.webm",
        language_code: str = "unknown",
        mode: str = "codemix",
        content_type: Optional[str] = None,
    ) -> Dict[str, Any]:
        return asdict(
            await self.stt.atranscribe(
                audio_bytes,
                filename=filename,
                content_type=content_type,
                language_code=language_code,
                mode=mode,
            )
        )

    def extract_transaction(self, transcript: str, language: str = "en") -> ExtractedExpenseResult:
        return self.extractor.extract(transcript, language=language)

    async def aextract_transaction(
        self, transcript: str, language: str = "en"
    ) -> ExtractedExpenseResult:
        return await self.extractor.aextract(transcript, language=language)

    def synthesize_speech(
        self,
        text: str,
        language_code: str = "en-IN",
        speaker: Optional[str] = None,
    ) -> Dict[str, Any]:
        return asdict(
            self.tts.synthesize(text, language_code=language_code, speaker=speaker)
        )

    async def asynthesize_speech(
        self,
        text: str,
        language_code: str = "en-IN",
        speaker: Optional[str] = None,
    ) -> Dict[str, Any]:
        return asdict(
            await self.tts.asynthesize(text, language_code=language_code, speaker=speaker)
        )


__all__ = [
    "BULBUL_V3_SPEAKERS",
    "MAX_AUDIO_BYTES",
    "MAX_TTS_CHARS",
    "ExtractedExpenseResult",
    "FinanceChatResult",
    "MinimalUserFinancialContext",
    "PurchaseChatResult",
    "SarvamAuthError",
    "SarvamChatService",
    "SarvamClient",
    "SarvamConfigurationError",
    "SarvamError",
    "SarvamExpenseExtractor",
    "SarvamPurchaseAssistant",
    "SarvamRateLimitError",
    "SarvamService",
    "SarvamSpeechToTextService",
    "SarvamTextToSpeechService",
    "SarvamTimeoutError",
    "SarvamUpstreamError",
    "SarvamValidationError",
    "SpeechSynthesisResult",
    "TranscriptionResult",
    "mock_extract_expense",
    "validate_audio_upload",
    "validate_extracted_payload",
    "validate_tts_input",
]

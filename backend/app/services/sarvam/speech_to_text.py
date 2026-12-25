"""Sarvam Saaras (saaras:v4) Speech-to-Text service.

Verified endpoint (docs.sarvam.ai):
  POST https://api.sarvam.ai/speech-to-text
  Headers: api-subscription-key: <SARVAM_API_KEY>
  Multipart fields: file, model=saaras:v4, mode=codemix|transcribe|..., language_code
  REST limit: <= 30 seconds per clip
"""

from __future__ import annotations

from typing import Optional

from app.services.sarvam.client import SarvamClient, SarvamValidationError
from app.services.sarvam.schemas import (
    SUPPORTED_STT_MODES,
    TranscriptionResult,
    infer_mime_type,
    normalize_language_code,
    validate_audio_upload,
)


class SarvamSpeechToTextService:
    """Converts recorded English, Telugu, or Tenglish audio into editable text."""

    def __init__(self, client: Optional[SarvamClient] = None) -> None:
        self.client = client or SarvamClient()

    def _prepare_request(
        self,
        *,
        audio_bytes: bytes,
        filename: str,
        content_type: Optional[str],
        language_code: str,
        mode: str,
    ) -> tuple[str, str, str, str]:
        ok, err_msg = validate_audio_upload(audio_bytes, filename, content_type)
        if not ok:
            raise SarvamValidationError(err_msg or "Unsupported audio recording.")
        resolved_mode = mode if mode in SUPPORTED_STT_MODES else "codemix"
        resolved_lang = normalize_language_code(language_code, for_tts=False)
        mime_type = infer_mime_type(filename, content_type)
        return resolved_lang, resolved_mode, mime_type, filename or "expense.webm"

    def _build_result(
        self,
        payload: dict,
        resolved_lang: str,
        resolved_mode: str,
    ) -> TranscriptionResult:
        transcript = str(payload.get("transcript", "")).strip()
        if not transcript:
            raise SarvamValidationError(
                "No speech was detected in your recording. Please try speaking clearly or enter your expense manually."
            )
        return TranscriptionResult(
            transcript=transcript,
            language_code=str(payload.get("language_code") or resolved_lang),
            mode=resolved_mode,
            model=self.client.settings.sarvam_stt_model,
            provider="sarvam",
        )

    def transcribe(
        self,
        audio_bytes: bytes,
        *,
        filename: str = "expense.webm",
        content_type: Optional[str] = None,
        language_code: str = "unknown",
        mode: str = "codemix",
    ) -> TranscriptionResult:
        resolved_lang, resolved_mode, mime_type, safe_name = self._prepare_request(
            audio_bytes=audio_bytes,
            filename=filename,
            content_type=content_type,
            language_code=language_code,
            mode=mode,
        )
        if self.client.is_mock_active:
            sample = (
                "Nenu lunch ki 150 rupees spend chesanu."
                if resolved_lang == "te-IN"
                else "I spent 150 rupees on lunch using UPI."
            )
            return TranscriptionResult(
                transcript=sample,
                language_code=resolved_lang,
                mode=resolved_mode,
                model=self.client.settings.sarvam_stt_model,
                provider="mock",
            )
        payload = self.client.post_multipart(
            "/speech-to-text",
            fields={
                "model": self.client.settings.sarvam_stt_model,
                "language_code": resolved_lang,
                "mode": resolved_mode,
            },
            file_field="file",
            filename=safe_name,
            file_bytes=audio_bytes,
            content_type=mime_type,
        )
        return self._build_result(payload, resolved_lang, resolved_mode)

    async def atranscribe(
        self,
        audio_bytes: bytes,
        *,
        filename: str = "expense.webm",
        content_type: Optional[str] = None,
        language_code: str = "unknown",
        mode: str = "codemix",
    ) -> TranscriptionResult:
        resolved_lang, resolved_mode, mime_type, safe_name = self._prepare_request(
            audio_bytes=audio_bytes,
            filename=filename,
            content_type=content_type,
            language_code=language_code,
            mode=mode,
        )
        if self.client.is_mock_active:
            return self.transcribe(
                audio_bytes,
                filename=safe_name,
                content_type=mime_type,
                language_code=resolved_lang,
                mode=resolved_mode,
            )
        payload = await self.client.apost_multipart(
            "/speech-to-text",
            fields={
                "model": self.client.settings.sarvam_stt_model,
                "language_code": resolved_lang,
                "mode": resolved_mode,
            },
            file_field="file",
            filename=safe_name,
            file_bytes=audio_bytes,
            content_type=mime_type,
        )
        return self._build_result(payload, resolved_lang, resolved_mode)

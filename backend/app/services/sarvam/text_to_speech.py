"""Optional Sarvam Bulbul (bulbul:v3) Text-to-Speech service.

Verified endpoint (docs.sarvam.ai):
  POST https://api.sarvam.ai/text-to-speech
  model: bulbul:v3
  max text length: 2,500 characters (REST)
  response: JSON { audios: [base64_wav, ...] }

Strictly optional — callers must always provide a text-only fallback.
"""

from __future__ import annotations

from typing import Optional

from app.services.sarvam.client import SarvamClient, SarvamValidationError
from app.services.sarvam.schemas import SpeechSynthesisResult, validate_tts_input


class SarvamTextToSpeechService:
    """Converts short AI replies to playable base64 WAV audio via Bulbul v3."""

    def __init__(self, client: Optional[SarvamClient] = None) -> None:
        self.client = client or SarvamClient()

    def _prepare(self, text: str, language_code: str, speaker: Optional[str]) -> tuple[str, str, str]:
        chosen_speaker = speaker or self.client.settings.sarvam_tts_speaker
        clean_text, resolved_lang, resolved_speaker, err = validate_tts_input(
            text, language_code, chosen_speaker
        )
        if err:
            raise SarvamValidationError(err)
        return clean_text, resolved_lang, resolved_speaker

    def _parse(
        self,
        payload: dict,
        *,
        clean_text: str,
        resolved_lang: str,
        resolved_speaker: str,
    ) -> SpeechSynthesisResult:
        audios = payload.get("audios") or []
        audio_b64 = str(audios[0]).strip() if audios else ""
        if not audio_b64:
            raise SarvamValidationError(
                "Voice audio could not be generated right now. You can continue reading the text reply."
            )
        return SpeechSynthesisResult(
            audio_base64=audio_b64,
            mime_type="audio/wav",
            model=self.client.settings.sarvam_tts_model,
            speaker=resolved_speaker,
            language_code=resolved_lang,
            provider="sarvam",
            text_length=len(clean_text),
        )

    def synthesize(
        self,
        text: str,
        *,
        language_code: str = "en-IN",
        speaker: Optional[str] = None,
    ) -> SpeechSynthesisResult:
        clean_text, resolved_lang, resolved_speaker = self._prepare(text, language_code, speaker)
        if self.client.is_mock_active:
            return SpeechSynthesisResult(
                audio_base64="",
                mime_type="audio/wav",
                model=self.client.settings.sarvam_tts_model,
                speaker=resolved_speaker,
                language_code=resolved_lang,
                provider="mock",
                text_length=len(clean_text),
            )
        payload = self.client.post_json(
            "/text-to-speech",
            {
                "text": clean_text,
                "language_code": resolved_lang,
                "model": self.client.settings.sarvam_tts_model,
                "speaker": resolved_speaker,
            },
        )
        return self._parse(
            payload,
            clean_text=clean_text,
            resolved_lang=resolved_lang,
            resolved_speaker=resolved_speaker,
        )

    async def asynthesize(
        self,
        text: str,
        *,
        language_code: str = "en-IN",
        speaker: Optional[str] = None,
    ) -> SpeechSynthesisResult:
        clean_text, resolved_lang, resolved_speaker = self._prepare(text, language_code, speaker)
        if self.client.is_mock_active:
            return self.synthesize(clean_text, language_code=resolved_lang, speaker=resolved_speaker)
        payload = await self.client.apost_json(
            "/text-to-speech",
            {
                "text": clean_text,
                "language_code": resolved_lang,
                "model": self.client.settings.sarvam_tts_model,
                "speaker": resolved_speaker,
            },
        )
        return self._parse(
            payload,
            clean_text=clean_text,
            resolved_lang=resolved_lang,
            resolved_speaker=resolved_speaker,
        )

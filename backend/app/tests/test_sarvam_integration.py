"""Comprehensive Sarvam AI integration layer tests (unittest + pytest compatible).

Tests modular services using deterministic mock mode and HTTP error simulation
so every contract, validator, prompt, and rule runs offline without exposing real keys.
Live Sarvam API calls require SARVAM_API_KEY in the deployment environment.
"""

from __future__ import annotations

import json
import sys
import unittest
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from app.core.config import Settings
from app.services.sarvam import (
    MAX_AUDIO_BYTES,
    MAX_TTS_CHARS,
    MinimalUserFinancialContext,
    SarvamAuthError,
    SarvamConfigurationError,
    SarvamRateLimitError,
    SarvamService,
    SarvamUpstreamError,
    SarvamValidationError,
    validate_audio_upload,
    validate_extracted_payload,
    validate_tts_input,
)
from app.services.sarvam.client import _classify_http_error


class TestSarvamSaarasSTT(unittest.TestCase):
    def test_audio_upload_validation(self):
        ok, err = validate_audio_upload(b"", "note.webm", "audio/webm")
        self.assertFalse(ok)
        self.assertIn("No audio", err or "")

        ok, err = validate_audio_upload(b"x" * (MAX_AUDIO_BYTES + 1), "note.webm", "audio/webm")
        self.assertFalse(ok)
        self.assertIn("too large", err or "")

        ok, err = validate_audio_upload(b"abc", "malware.exe", "application/x-msdownload")
        self.assertFalse(ok)
        self.assertIn("Unsupported", err or "")

        ok, err = validate_audio_upload(b"RIFFdata", "clip.wav", "audio/wav")
        self.assertTrue(ok)
        self.assertIsNone(err)

    def test_stt_mock_and_empty_transcript_guard(self):
        svc = SarvamService(Settings(sarvam_api_key="", sarvam_mock_mode=True))
        res = svc.stt.transcribe(b"RIFFaudio", filename="lunch.wav", language_code="te-IN")
        self.assertEqual(res.provider, "mock")
        self.assertEqual(res.model, "saaras:v4")
        self.assertIn("150", res.transcript)

        live_svc = SarvamService(Settings(sarvam_api_key="test-key-only", sarvam_mock_mode=False))
        with patch.object(live_svc.client, "post_multipart", return_value={"transcript": "   "}):
            with self.assertRaises(SarvamValidationError):
                live_svc.stt.transcribe(b"RIFFaudio", filename="empty.wav")


class TestSarvamExpenseExtraction(unittest.TestCase):
    def setUp(self) -> None:
        self.svc = SarvamService(Settings(sarvam_api_key="", sarvam_mock_mode=True))

    def test_expense_lunch_english(self):
        out = self.svc.extract_transaction("I spent 150 rupees on lunch.", language="en")
        self.assertEqual(out.transaction_type, "expense")
        self.assertEqual(out.amount, Decimal("150.00"))
        self.assertEqual(out.category, "Food & Dining")
        self.assertIsNone(out.payment_method)  # Never invented!
        self.assertIsNone(out.transaction_date)  # Never invented!
        self.assertFalse(out.needs_clarification)

    def test_expense_groceries_upi(self):
        out = self.svc.extract_transaction("I spent 250 rupees on groceries through UPI.", language="en")
        self.assertEqual(out.transaction_type, "expense")
        self.assertEqual(out.amount, Decimal("250.00"))
        self.assertEqual(out.category, "Groceries")
        self.assertEqual(out.payment_method, "UPI")
        self.assertFalse(out.needs_clarification)

    def test_expense_tenglish_confirmation(self):
        out = self.svc.extract_transaction("Nenu lunch ki 150 rupees spend chesanu.", language="tenglish")
        self.assertEqual(out.amount, Decimal("150.00"))
        self.assertEqual(out.category, "Food & Dining")
        self.assertIn("record cheyyala?", out.confirmation_prompt or "")

    def test_income_internship(self):
        out = self.svc.extract_transaction("I received 5000 rupees from my internship.", language="en")
        self.assertEqual(out.transaction_type, "income")
        self.assertEqual(out.amount, Decimal("5000.00"))
        self.assertEqual(out.income_source, "Internship stipend")
        self.assertFalse(out.needs_clarification)

    def test_clarification_when_purpose_missing(self):
        out = self.svc.extract_transaction("I spent 200.", language="en")
        self.assertEqual(out.amount, Decimal("200.00"))
        self.assertIsNone(out.description)
        self.assertEqual(out.category, "Other")
        self.assertTrue(out.needs_clarification)
        self.assertIn("spend ₹200 on", out.clarification_question or "")

    def test_validator_rejects_invented_values(self):
        validated = validate_extracted_payload(
            {
                "transaction_type": "expense",
                "amount": True,  # boolean must be rejected
                "description": "something",  # vague word rejected
                "category": "Food & Dining",
                "payment_method": "Bitcoin",  # unknown payment rejected
                "transaction_date": "not-a-date",
                "confidence": "high",
            }
        )
        self.assertIsNone(validated.amount)
        self.assertIsNone(validated.description)
        self.assertIsNone(validated.payment_method)
        self.assertIsNone(validated.transaction_date)
        self.assertTrue(validated.needs_clarification)
        self.assertEqual(validated.confidence, "low")

    def test_live_response_parsing_contract(self):
        live_svc = SarvamService(Settings(sarvam_api_key="test-key-only", sarvam_mock_mode=False))
        mock_api_json = {
            "choices": [
                {
                    "message": {
                        "content": json.dumps(
                            {
                                "transaction_type": "expense",
                                "amount": 250,
                                "currency": "INR",
                                "description": "Groceries",
                                "category": "Groceries",
                                "income_source": None,
                                "payment_method": "UPI",
                                "transaction_date": None,
                                "confidence": "high",
                            }
                        )
                    }
                }
            ]
        }
        with patch.object(live_svc.client, "post_json", return_value=mock_api_json):
            out = live_svc.extract_transaction("I spent 250 rupees on groceries through UPI.")
        self.assertEqual(out.provider, "sarvam")
        self.assertEqual(out.amount, Decimal("250.00"))
        self.assertEqual(out.category, "Groceries")
        self.assertEqual(out.payment_method, "UPI")


class TestSarvamPurchaseAndChatAndTTS(unittest.TestCase):
    def setUp(self) -> None:
        self.svc = SarvamService(Settings(sarvam_api_key="", sarvam_mock_mode=True))

    def test_purchase_follow_up_and_skip_verdict(self):
        ctx = MinimalUserFinancialContext(
            preferred_language="en",
            safe_to_spend_today=Decimal("550.00"),
            remaining_flexible_budget=Decimal("11500.00"),
        )
        turn1 = self.svc.purchase.evaluate_turn(
            user_message="I want to buy headphones for ₹2,500.",
            item_name="headphones",
            purchase_amount=Decimal("2500"),
            safe_to_spend_today=Decimal("550"),
            remaining_flexible_budget=Decimal("11500"),
            already_own_similar=None,
            context=ctx,
        )
        self.assertFalse(turn1.ready_for_verdict)
        self.assertIn("already have headphones", turn1.reply.lower())

        verdict = self.svc.purchase.evaluate_turn(
            user_message="I want to buy a lipstick for ₹1,200, but I already have two.",
            item_name="lipstick",
            purchase_amount=Decimal("1200"),
            safe_to_spend_today=Decimal("550"),
            remaining_flexible_budget=Decimal("11500"),
            already_own_similar=True,
            is_urgent_need=False,
            context=ctx,
        )
        self.assertTrue(verdict.ready_for_verdict)
        self.assertEqual(verdict.verdict, "SKIP_AND_SAVE")
        self.assertEqual(verdict.amount_protected, Decimal("1200.00"))

    def test_chat_topics_and_tts_validation(self):
        for topic in ("financial_suggestion", "subscription_review", "savings", "education"):
            reply = self.svc.chat.reply("Help me save money", topic=topic)
            self.assertEqual(reply.topic, topic)
            self.assertTrue(len(reply.reply) > 10)

        text, lang, speaker, err = validate_tts_input("Hello ₹150", "te", "priya")
        self.assertIsNone(err)
        self.assertEqual(lang, "te-IN")
        self.assertEqual(speaker, "priya")

        _, _, fallback_speaker, err = validate_tts_input("Hello", "en", "nonexistent_voice")
        self.assertIsNone(err)
        self.assertEqual(fallback_speaker, "shubh")

        _, _, _, too_long_err = validate_tts_input("a" * (MAX_TTS_CHARS + 1), "en", "priya")
        self.assertIsNotNone(too_long_err)

        tts_res = self.svc.tts.synthesize("₹150 recorded under Food & Dining.", language_code="en-IN")
        self.assertEqual(tts_res.model, "bulbul:v3")
        self.assertEqual(tts_res.speaker, "priya")

    def test_error_classification_and_missing_key(self):
        self.assertIsInstance(_classify_http_error(401, "/speech-to-text"), SarvamAuthError)
        self.assertIsInstance(_classify_http_error(429, "/v2/chat/completions"), SarvamRateLimitError)
        self.assertIsInstance(_classify_http_error(503, "/text-to-speech"), SarvamUpstreamError)

        strict_svc = SarvamService(Settings(sarvam_api_key="", sarvam_mock_mode=False))
        with self.assertRaises(SarvamConfigurationError):
            strict_svc.stt.transcribe(b"RIFFdata", filename="test.wav")


if __name__ == "__main__":
    unittest.main()

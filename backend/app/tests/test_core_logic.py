"""Deterministic core logic tests runnable directly with stdlib unittest (Python 3.11+) or pytest."""

from __future__ import annotations

import sys
import unittest
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from app.core.config import Settings
from app.core.security import decode_access_token, hash_password, issue_access_token, verify_password
from app.services.financial_service import (
    calculate_sip_projection,
    compute_budget_snapshot,
    normalize_monthly_equivalent,
)
from app.services.purchase_service import evaluate_purchase_rules
from app.services.sarvam_service import SarvamConfigurationError, SarvamService, mock_extract_expense
from app.utils.categorization import normalize_category
from app.utils.currency import format_inr, to_decimal


class TestSecurityAndTokens(unittest.TestCase):
    def test_password_hashing_and_verify(self):
        hashed = hash_password("PennyWise@2026")
        self.assertTrue(hashed.startswith("pbkdf2_sha256$"))
        self.assertTrue(verify_password("PennyWise@2026", hashed))
        self.assertFalse(verify_password("WrongPass!", hashed))

    def test_token_issue_verify_and_tamper(self):
        secret = "test-signing-key-not-used-in-production-32bytes"
        token, issued = issue_access_token("user-123", expires_minutes=15, secret_key=secret)
        decoded = decode_access_token(token, secret_key=secret)
        self.assertEqual(decoded.sub, "user-123")
        self.assertEqual(decoded.jti, issued.jti)

        with self.assertRaises(ValueError):
            decode_access_token(token + "x", secret_key=secret)


class TestFinancialEngine(unittest.TestCase):
    def test_rejects_float_inputs(self):
        with self.assertRaises(TypeError):
            to_decimal(12.5)  # type: ignore[arg-type]

    def test_inr_formatting(self):
        self.assertEqual(format_inr(Decimal("550.00")), "₹550")
        self.assertEqual(format_inr(Decimal("125000.00")), "₹1,25,000")

    def test_budget_snapshot_and_safe_to_spend(self):
        snap = compute_budget_snapshot(
            monthly_income=Decimal("35000"),
            fixed_expenses=Decimal("15250"),
            emi_payments=Decimal("3250"),
            planned_savings=Decimal("5000"),
            recorded_expenses=Decimal("500"),
            upcoming_known_bills=Decimal("0"),
            remaining_days=20,
            bank_balance=Decimal("24800"),
        )
        self.assertEqual(snap.monthly_remaining_money, Decimal("16500.00"))
        self.assertEqual(snap.flexible_budget, Decimal("11500.00"))
        self.assertEqual(snap.remaining_flexible_budget, Decimal("11000.00"))
        self.assertEqual(snap.safe_to_spend_today, Decimal("550.00"))
        self.assertEqual(snap.bank_balance, Decimal("24800.00"))

    def test_edge_cases_negative_zero_days_and_missing_income(self):
        snap = compute_budget_snapshot(
            monthly_income=None,
            fixed_expenses=Decimal("10000"),
            emi_payments=Decimal("2000"),
            planned_savings=Decimal("3000"),
            recorded_expenses=Decimal("100"),
            upcoming_known_bills=Decimal("500"),
            remaining_days=0,
        )
        self.assertEqual(snap.monthly_remaining_money, Decimal("-12000.00"))
        self.assertEqual(snap.safe_to_spend_today, Decimal("0.00"))

    def test_sip_and_subscription_normalization(self):
        res = calculate_sip_projection(Decimal("1000"), Decimal("12"), 5)
        self.assertEqual(res["total_invested"], Decimal("60000.00"))
        self.assertGreater(res["estimated_value"], res["total_invested"])
        self.assertEqual(normalize_monthly_equivalent(Decimal("1200"), "Annual"), Decimal("100.00"))


class TestCategorizationAndSarvam(unittest.TestCase):
    def test_category_normalization(self):
        self.assertEqual(normalize_category("food"), "Food & Dining")
        self.assertEqual(normalize_category("Bills"), "Bills & Utilities")
        self.assertEqual(normalize_category("unknown-bucket"), "Other")

    def test_mock_expense_and_income_extraction(self):
        lunch = mock_extract_expense("I spent 150 rupees on lunch using UPI.")
        self.assertEqual(lunch.transaction_type, "expense")
        self.assertEqual(lunch.amount, Decimal("150.00"))
        self.assertEqual(lunch.category, "Food & Dining")
        self.assertEqual(lunch.payment_method, "UPI")
        self.assertFalse(lunch.needs_clarification)

        unclear = mock_extract_expense("I spent 200.")
        self.assertTrue(unclear.needs_clarification)
        self.assertIsNotNone(unclear.clarification_question)

        stipend = mock_extract_expense("I received 5000 rupees from my internship.")
        self.assertEqual(stipend.transaction_type, "income")
        self.assertEqual(stipend.amount, Decimal("5000.00"))
        self.assertEqual(stipend.income_source, "Internship stipend")

    def test_missing_sarvam_key_raises_config_error(self):
        service = SarvamService(Settings(sarvam_api_key="", sarvam_mock_mode=False))
        with self.assertRaises(SarvamConfigurationError):
            service.extract_transaction("I spent 100 on coffee")

    def test_mock_mode_works_without_api_key(self):
        service = SarvamService(Settings(sarvam_api_key="", sarvam_mock_mode=True))
        result = service.extract_transaction("Nenu lunch ki 150 rupees spend chesanu.")
        self.assertEqual(result.provider, "mock")
        self.assertEqual(result.amount, Decimal("150.00"))


class TestPurchaseRules(unittest.TestCase):
    def test_all_four_verdicts(self):
        skip = evaluate_purchase_rules(
            item_name="Lipstick",
            purchase_amount=1200,
            safe_to_spend_today=550,
            remaining_flexible_budget=11500,
            already_own_similar=True,
        )
        self.assertEqual(skip.verdict, "SKIP_AND_SAVE")
        self.assertEqual(skip.amount_protected, Decimal("1200.00"))

        swap = evaluate_purchase_rules(
            item_name="Study Lamp",
            purchase_amount=1200,
            safe_to_spend_today=550,
            remaining_flexible_budget=11500,
            is_urgent_need=True,
        )
        self.assertEqual(swap.verdict, "CHEAPER_SWAP")

        wait = evaluate_purchase_rules(
            item_name="Sneakers",
            purchase_amount=2500,
            safe_to_spend_today=550,
            remaining_flexible_budget=11500,
        )
        self.assertEqual(wait.verdict, "WAIT_24H")

        good = evaluate_purchase_rules(
            item_name="Notebook",
            purchase_amount=200,
            safe_to_spend_today=550,
            remaining_flexible_budget=11500,
        )
        self.assertEqual(good.verdict, "GOOD_BUY")


if __name__ == "__main__":
    unittest.main()

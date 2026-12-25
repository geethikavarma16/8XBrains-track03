"""Comprehensive Financial Intelligence Engine tests (Decimal math, unittest + pytest).

Covers all Prompt 10 scenarios:
  - Regular monthly salary
  - Irregular / missing income
  - No EMI & multiple EMIs
  - Very low income & high fixed expenses
  - No savings & negative remaining budgets
  - Upcoming bill deductions & duplicate-bill prevention
  - Month-end calculations (0 / 1 remaining day)
  - Custom category budgets (ok, approaching, exceeded, over-allocated)
  - Spending comparisons (weekly & monthly with insufficient-history guard)
  - Savings goal feasibility & unrealistic target explanations
  - Purchase verdicts including EMI & credit-card repayment risk
  - Transparent financial health ratios & smart alerts
"""

from __future__ import annotations

import sys
import unittest
from datetime import date
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from app.services.intelligence import (
    TxRecord,
    UpcomingBillItem,
    analyze_spending,
    build_savings_plan,
    calculate_safe_to_spend_report,
    compute_financial_health_summary,
    evaluate_budget_allocation,
    evaluate_purchase_decision,
    generate_smart_alerts,
)


class TestSafeToSpendEngine(unittest.TestCase):
    def test_prompt_10_worked_example(self):
        # Income ₹35,000, Fixed ₹12,000, EMI ₹3,000, Savings ₹5,000, Variable ₹7,000
        # Dec 22 -> 10 days remaining inclusive (22..31)
        report = calculate_safe_to_spend_report(
            monthly_income=Decimal("35000"),
            fixed_expenses=Decimal("12000"),
            emi_payments=Decimal("3000"),
            planned_savings=Decimal("5000"),
            recorded_variable_expenses=Decimal("7000"),
            reference_date=date(2026, 12, 22),
        )
        self.assertEqual(report.monthly_remaining_money, Decimal("20000.00"))
        self.assertEqual(report.flexible_budget, Decimal("15000.00"))
        self.assertEqual(report.remaining_flexible_budget, Decimal("8000.00"))
        self.assertEqual(report.days_remaining, 10)
        self.assertEqual(report.safe_to_spend_daily, Decimal("800.00"))
        self.assertEqual(report.safe_to_spend_weekly, Decimal("5600.00"))
        self.assertEqual(report.missing_fields, [])
        self.assertIn("not your actual", report.disclaimer.lower())

    def test_duplicate_bill_prevention(self):
        bills = [
            UpcomingBillItem(title="Rent", amount=Decimal("8000"), already_in_fixed_expenses=True),
            UpcomingBillItem(title="Electricity", amount=Decimal("1200"), paid=True),
            UpcomingBillItem(title="Internet Bill", amount=Decimal("799")),
            UpcomingBillItem(title="Mobile Recharge", amount=Decimal("299")),
        ]
        recorded_labels = [("Internet Bill", Decimal("799"))]
        report = calculate_safe_to_spend_report(
            monthly_income=Decimal("35000"),
            fixed_expenses=Decimal("12000"),
            emi_payments=Decimal("0"),
            planned_savings=Decimal("5000"),
            recorded_variable_expenses=Decimal("799"),
            upcoming_bills=bills,
            recorded_expense_labels=recorded_labels,
            reference_date=date(2026, 12, 22),
        )
        # Only Mobile Recharge (₹299) should be deducted!
        self.assertEqual(report.deduplicated_upcoming_bills_total, Decimal("299.00"))
        self.assertEqual(len(report.excluded_duplicate_bills), 3)

    def test_realistic_edge_profiles(self):
        # Missing income flagged clearly
        missing = calculate_safe_to_spend_report(
            monthly_income=None,
            fixed_expenses=None,
            emi_payments=None,
            planned_savings=None,
            reference_date=date(2026, 12, 31),  # month-end: 1 day left
        )
        self.assertEqual(
            missing.missing_fields,
            ["monthly_income", "fixed_expenses", "emi_payments", "planned_savings"],
        )
        self.assertEqual(missing.safe_to_spend_daily, Decimal("0.00"))
        self.assertEqual(missing.days_remaining, 1)

        # Very low income + high fixed expenses + multiple EMIs + no savings -> negative remaining
        strained = calculate_safe_to_spend_report(
            monthly_income=Decimal("12000"),
            fixed_expenses=Decimal("9000"),
            emi_payments=Decimal("4500"),
            planned_savings=Decimal("0"),
            recorded_variable_expenses=Decimal("500"),
            reference_date=date(2026, 12, 15),
        )
        self.assertEqual(strained.monthly_remaining_money, Decimal("-1500.00"))
        self.assertEqual(strained.remaining_flexible_budget, Decimal("-2000.00"))
        self.assertEqual(strained.safe_to_spend_daily, Decimal("0.00"))
        self.assertTrue(any("exceed" in w.lower() for w in strained.warnings))

        # Irregular income with additional freelance income
        irregular = calculate_safe_to_spend_report(
            monthly_income=Decimal("10000"),
            additional_income=Decimal("8000"),
            fixed_expenses=Decimal("6000"),
            emi_payments=Decimal("0"),
            planned_savings=Decimal("2000"),
            recorded_variable_expenses=Decimal("1000"),
            reference_date=date(2026, 12, 22),
        )
        self.assertEqual(irregular.total_income, Decimal("18000.00"))
        self.assertEqual(irregular.remaining_flexible_budget, Decimal("9000.00"))


class TestBudgetAndSpendingAnalysis(unittest.TestCase):
    def test_custom_category_budget_alerts(self):
        summary = evaluate_budget_allocation(
            flexible_budget=Decimal("10000"),
            category_limits={
                "Food & Dining": Decimal("3000"),
                "Transport": Decimal("2000"),
                "Shopping": Decimal("6000"),  # intentionally over-allocates flexible budget
            },
            spent_by_category={
                "Food & Dining": Decimal("3400"),  # exceeded
                "Transport": Decimal("1700"),  # 85% approaching
                "Health": Decimal("500"),  # unbudgeted
            },
        )
        self.assertEqual(summary.over_allocated_by, Decimal("1000.00"))
        statuses = {c.category: c.status for c in summary.categories}
        self.assertEqual(statuses["Food & Dining"], "exceeded")
        self.assertEqual(statuses["Transport"], "approaching")
        self.assertEqual(statuses["Health"], "unbudgeted")

    def test_spending_comparisons_with_and_without_history(self):
        ref = date(2026, 12, 25)
        txs_short = [
            TxRecord("expense", Decimal("150"), "Food & Dining", date(2026, 12, 24), "Lunch"),
            TxRecord("expense", Decimal("80"), "Food & Dining", date(2026, 12, 24), "Chai"),
            TxRecord("expense", Decimal("100"), "Transport", date(2026, 12, 23), "Auto"),
        ]
        short_report = analyze_spending(txs_short, reference_date=ref)
        self.assertFalse(short_report.has_sufficient_weekly_history)
        self.assertIsNone(short_report.weekly_change_amount)
        self.assertEqual(short_report.small_purchases_count, 3)

        txs_full = txs_short + [
            TxRecord("expense", Decimal("1500"), "Food & Dining", date(2026, 12, 22), "Dinner"),
            TxRecord("expense", Decimal("300"), "Food & Dining", date(2026, 12, 15), "Lunch"),
            TxRecord("expense", Decimal("1000"), "Shopping", date(2026, 11, 12), "Shirt"),
        ]
        full_report = analyze_spending(txs_full, reference_date=ref)
        self.assertTrue(full_report.has_sufficient_weekly_history)
        self.assertTrue(full_report.has_sufficient_monthly_history)
        self.assertTrue(any("more on Food & Dining" in s for s in full_report.unusual_category_spikes))


class TestSavingsAndPurchaseAndHealth(unittest.TestCase):
    def test_savings_goal_realistic_and_unrealistic(self):
        ref = date(2026, 12, 1)
        plan = build_savings_plan(
            goal_name="Emergency Fund",
            target_amount=Decimal("50000"),
            current_amount=Decimal("14200"),
            target_date=date(2027, 6, 1),
            monthly_available_for_savings=Decimal("10000"),
            reference_date=ref,
        )
        self.assertEqual(plan.remaining_amount, Decimal("35800.00"))
        self.assertTrue(plan.is_realistic)
        self.assertIsNotNone(plan.required_monthly_contribution)
        self.assertIsNotNone(plan.required_weekly_contribution)

        unrealistic = build_savings_plan(
            goal_name="Emergency Fund",
            target_amount=Decimal("50000"),
            current_amount=Decimal("14200"),
            target_date=date(2027, 2, 1),  # ~2 months -> ~₹17,900/mo
            monthly_available_for_savings=Decimal("5000"),
            reference_date=ref,
        )
        self.assertFalse(unrealistic.is_realistic)
        self.assertIsNotNone(unrealistic.suggested_target_date)
        self.assertIn("above your current monthly room", unrealistic.explanation.lower())

    def test_purchase_evaluation_emi_credit_and_verdicts(self):
        credit_risk = evaluate_purchase_decision(
            item_name="Phone",
            purchase_amount=Decimal("25000"),
            safe_to_spend_today=Decimal("550"),
            remaining_flexible_budget=Decimal("6000"),
            using_credit_or_emi=True,
            emi_tenure_months=3,  # ₹8,333.33/mo > ₹6,000 flexible budget
            can_repay_credit_in_full=False,
        )
        self.assertEqual(credit_risk.verdict, "SKIP_AND_SAVE")
        self.assertTrue(credit_risk.credit_repayment_risk)
        self.assertTrue(credit_risk.compromises_savings_or_bills)

        good = evaluate_purchase_decision(
            item_name="Notebook",
            purchase_amount=Decimal("200"),
            safe_to_spend_today=Decimal("550"),
            remaining_flexible_budget=Decimal("6000"),
        )
        self.assertEqual(good.verdict, "GOOD_BUY")

    def test_health_summary_transparency_and_alerts(self):
        safe = calculate_safe_to_spend_report(
            monthly_income=Decimal("35000"),
            fixed_expenses=Decimal("12000"),
            emi_payments=Decimal("3000"),
            planned_savings=Decimal("5000"),
            recorded_variable_expenses=Decimal("7000"),
            reference_date=date(2026, 12, 22),
        )
        health = compute_financial_health_summary(
            safe_report=safe,
            emergency_saved=Decimal("14200"),
            emergency_target=Decimal("50000"),
            total_goals_saved=Decimal("14200"),
            total_goals_target=Decimal("50000"),
        )
        self.assertIsNotNone(health.educational_indicator_score)
        self.assertEqual(len(health.score_breakdown), 5)
        self.assertIn("not a credit score", health.disclaimer.lower())

        alerts = generate_smart_alerts(
            safe_report=safe,
            upcoming_bill_count=2,
            upcoming_bill_total=Decimal("1500"),
            bill_reminders_enabled=False,
        )
        # Bill reminder alert suppressed when user disables bill_reminders_enabled
        self.assertFalse(any(a.alert_type == "upcoming_bill" for a in alerts))


if __name__ == "__main__":
    unittest.main()

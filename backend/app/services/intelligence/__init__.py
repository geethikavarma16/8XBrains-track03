"""PennyWise Financial Intelligence Engine (strict Decimal arithmetic)."""

from app.services.intelligence.budget_allocation import (
    BudgetAllocationSummary,
    CategoryBudgetStatus,
    evaluate_budget_allocation,
)
from app.services.intelligence.health_and_alerts import (
    FinancialHealthSummary,
    HealthComponent,
    SmartAlert,
    compute_financial_health_summary,
    generate_smart_alerts,
)
from app.services.intelligence.purchase_evaluator import (
    PurchaseEvaluationReport,
    evaluate_purchase_decision,
)
from app.services.intelligence.safe_to_spend import (
    SafeToSpendReport,
    UpcomingBillItem,
    calculate_safe_to_spend_report,
    deduplicate_upcoming_bills,
)
from app.services.intelligence.savings_intelligence import (
    SavingsGoalPlan,
    build_savings_plan,
)
from app.services.intelligence.spending_analysis import (
    CategoryTotal,
    SpendingInsightsReport,
    TxRecord,
    analyze_spending,
)

__all__ = [
    "BudgetAllocationSummary",
    "CategoryBudgetStatus",
    "CategoryTotal",
    "FinancialHealthSummary",
    "HealthComponent",
    "PurchaseEvaluationReport",
    "SafeToSpendReport",
    "SavingsGoalPlan",
    "SmartAlert",
    "SpendingInsightsReport",
    "TxRecord",
    "UpcomingBillItem",
    "analyze_spending",
    "build_savings_plan",
    "calculate_safe_to_spend_report",
    "compute_financial_health_summary",
    "deduplicate_upcoming_bills",
    "evaluate_budget_allocation",
    "evaluate_purchase_decision",
    "generate_smart_alerts",
]

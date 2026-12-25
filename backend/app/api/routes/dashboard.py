"""Dashboard aggregation endpoint calculated strictly from stored user records."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import FinancialProfile, User
from app.repositories.transaction_repository import TransactionRepository
from app.repositories.user_repository import UserRepository
from app.schemas.schemas import (
    DashboardSummaryResponse,
    SubscriptionResponse,
    TransactionResponse,
)
from app.services.financial_service import compute_budget_snapshot
from app.services.savings_service import SavingsService
from app.services.subscription_service import SubscriptionService
from app.services.transaction_service import TransactionService
from app.utils.currency import ZERO, to_decimal
from app.utils.date_helpers import current_month_year, days_remaining_in_month

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummaryResponse)
def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    month, year = current_month_year()
    profile = UserRepository(db).get_financial_profile(current_user.id) or FinancialProfile(
        user_id=current_user.id
    )
    tx_summary = TransactionService(db).monthly_summary(current_user.id, month, year)
    upcoming_subs = SubscriptionService(db).upcoming(current_user.id, within_days=14)
    upcoming_bills_total = sum((to_decimal(s.amount) for s in upcoming_subs), ZERO)

    snap = compute_budget_snapshot(
        monthly_income=to_decimal(profile.monthly_income) + tx_summary["total_income"],
        fixed_expenses=profile.fixed_expenses,
        emi_payments=profile.emi_total,
        planned_savings=profile.monthly_savings_target,
        recorded_expenses=tx_summary["total_expenses"],
        upcoming_known_bills=upcoming_bills_total,
        remaining_days=days_remaining_in_month(),
        bank_balance=profile.bank_balance,
    )

    goals = SavingsService(db).list_goals(current_user.id)
    savings_progress = sum((to_decimal(g.current_amount) for g in goals), ZERO)
    savings_target = sum((to_decimal(g.target_amount) for g in goals), ZERO) or to_decimal(
        profile.monthly_savings_target
    )

    recent_txs, _ = TransactionRepository(db).list_for_user(
        current_user.id,
        confirmed_only=True,
        page=1,
        page_size=6,
    )

    return DashboardSummaryResponse(
        month=month,
        year=year,
        monthly_income=snap.monthly_income,
        fixed_expenses=snap.fixed_expenses,
        emi_payments=snap.emi_payments,
        monthly_remaining_money=snap.monthly_remaining_money,
        planned_savings=snap.planned_savings,
        flexible_budget=snap.flexible_budget,
        total_recorded_expenses=snap.recorded_expenses,
        remaining_flexible_budget=snap.remaining_flexible_budget,
        bank_balance=snap.bank_balance,
        safe_to_spend_today=snap.safe_to_spend_today,
        days_remaining_in_period=snap.days_remaining,
        savings_progress_amount=savings_progress,
        savings_target_amount=savings_target,
        upcoming_bills=[SubscriptionResponse.model_validate(s) for s in upcoming_subs],
        recent_transactions=[TransactionResponse.model_validate(t) for t in recent_txs],
        balance_note=(
            "Safe-to-Spend Today is a daily budget estimate, distinct from your bank balance "
            "and monthly remaining budget."
        ),
    )

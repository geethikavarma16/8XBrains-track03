"""Monthly budget endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import Budget, User
from app.schemas.schemas import BudgetResponse, BudgetUpsertRequest
from app.services.financial_service import calculate_flexible_budget, calculate_monthly_remaining
from app.utils.currency import to_decimal

router = APIRouter(prefix="/budgets", tags=["Budgets"])


@router.get("", response_model=list[BudgetResponse])
def list_budgets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Budget)
        .where(Budget.user_id == current_user.id)
        .order_by(Budget.year.desc(), Budget.month.desc())
    )
    rows = list(db.execute(stmt).scalars().all())
    return [BudgetResponse.model_validate(row) for row in rows]


@router.post("", response_model=BudgetResponse)
def upsert_budget(
    req: BudgetUpsertRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Budget).where(
        Budget.user_id == current_user.id,
        Budget.month == req.month,
        Budget.year == req.year,
    )
    budget = db.execute(stmt).scalar_one_or_none() or Budget(
        user_id=current_user.id,
        month=req.month,
        year=req.year,
    )
    income = to_decimal(req.total_income)
    fixed = to_decimal(req.fixed_expenses)
    emi = to_decimal(req.emi_total)
    savings = to_decimal(req.savings_target)
    monthly_remaining = calculate_monthly_remaining(income, fixed, emi)
    budget.total_income = income
    budget.fixed_expenses = fixed
    budget.emi_total = emi
    budget.savings_target = savings
    budget.flexible_budget = calculate_flexible_budget(monthly_remaining, savings)

    db.add(budget)
    db.commit()
    db.refresh(budget)
    return BudgetResponse.model_validate(budget)

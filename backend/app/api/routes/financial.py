"""Financial Intelligence Engine API endpoints (/api/financial/*).

All calculations run strictly in Python using Decimal arithmetic.
Every endpoint enforces authenticated user isolation (`user_id == current_user.id`).
"""

from __future__ import annotations

from dataclasses import asdict
from datetime import date, timedelta
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import (
    Budget,
    CategoryBudget,
    FinancialProfile,
    RecurringPayment,
    SavingsGoal,
    Transaction,
    User,
    UserMemoryItem,
)
from app.repositories.user_repository import UserRepository
from app.services.financial_service import calculate_flexible_budget, calculate_monthly_remaining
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
from app.services.subscription_service import SubscriptionService
from app.utils.categorization import normalize_category
from app.utils.currency import ZERO, to_decimal
from app.utils.date_helpers import current_month_year

router = APIRouter(prefix="/financial", tags=["Financial Intelligence"])


# ---------- Pydantic v2 Request Schemas ----------
class FinancialBudgetRequest(BaseModel):
    month: Optional[int] = Field(default=None, ge=1, le=12)
    year: Optional[int] = Field(default=None, ge=2020, le=2100)
    monthly_income: Optional[Decimal] = Field(default=None, ge=0)
    fixed_expenses: Optional[Decimal] = Field(default=None, ge=0)
    emi_total: Optional[Decimal] = Field(default=None, ge=0)
    savings_target: Optional[Decimal] = Field(default=None, ge=0)
    category_limits: dict[str, Decimal] = Field(default_factory=dict)


class SavingsPlanRequest(BaseModel):
    goal_name: str = Field(min_length=1, max_length=120)
    target_amount: Decimal = Field(gt=0)
    current_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    target_date: Optional[date] = None
    planned_monthly_contribution: Optional[Decimal] = Field(default=None, ge=0)
    save_goal: bool = False
    bucket: str = Field(default="Safety Cushion", max_length=48)


class PurchaseEvaluationRequest(BaseModel):
    item_name: str = Field(min_length=1, max_length=160)
    purchase_amount: Decimal = Field(gt=0)
    already_own_similar: bool = False
    is_urgent_need: bool = False
    using_credit_or_emi: bool = False
    emi_tenure_months: Optional[int] = Field(default=None, ge=1, le=60)
    can_repay_credit_in_full: Optional[bool] = None
    use_approved_memory: bool = True


# ---------- User-Scoped Data Loaders ----------
def _load_user_context(db: Session, user_id: str, month: int, year: int):
    profile = UserRepository(db).get_financial_profile(user_id)
    month_budget = db.execute(
        select(Budget).where(
            Budget.user_id == user_id,
            Budget.month == month,
            Budget.year == year,
        )
    ).scalar_one_or_none()

    # Load last ~65 days of confirmed transactions for accurate weekly & monthly comparisons
    cutoff = date(year, month, 1) - timedelta(days=35)
    tx_rows = list(
        db.execute(
            select(Transaction).where(
                Transaction.user_id == user_id,
                Transaction.confirmation_status == "confirmed",
                Transaction.transaction_date >= cutoff,
            )
        )
        .scalars()
        .all()
    )
    month_start = date(year, month, 1)
    recorded_expenses = sum(
        (to_decimal(t.amount) for t in tx_rows if t.transaction_type == "expense" and t.transaction_date >= month_start),
        ZERO,
    )
    additional_income = sum(
        (to_decimal(t.amount) for t in tx_rows if t.transaction_type == "income" and t.transaction_date >= month_start),
        ZERO,
    )
    recorded_expense_labels = [
        (t.description, to_decimal(t.amount))
        for t in tx_rows
        if t.transaction_type == "expense" and t.transaction_date >= month_start
    ]
    spent_by_cat: dict[str, Decimal] = {}
    for t in tx_rows:
        if t.transaction_type == "expense" and t.transaction_date >= month_start:
            cat = normalize_category(t.category)
            spent_by_cat[cat] = spent_by_cat.get(cat, ZERO) + to_decimal(t.amount)

    sub_rows = list(
        db.execute(
            select(RecurringPayment).where(
                RecurringPayment.user_id == user_id,
                RecurringPayment.status.in_(["active", "review", "unused"]),
            )
        )
        .scalars()
        .all()
    )
    upcoming_subs = SubscriptionService(db).upcoming(user_id, within_days=30)
    bill_items = [
        UpcomingBillItem(
            title=s.service_name,
            amount=to_decimal(s.amount),
            due_date=s.next_payment_date,
            already_in_fixed_expenses=False,
            paid=False,
        )
        for s in upcoming_subs
    ]
    unused_count = sum(1 for s in sub_rows if s.status == "unused")

    cat_rows = list(
        db.execute(
            select(CategoryBudget).where(
                CategoryBudget.user_id == user_id,
                CategoryBudget.month == month,
                CategoryBudget.year == year,
            )
        )
        .scalars()
        .all()
    )
    category_limits = {r.category: to_decimal(r.limit_amount) for r in cat_rows}

    goals = list(
        db.execute(select(SavingsGoal).where(SavingsGoal.user_id == user_id))
        .scalars()
        .all()
    )

    income_val: Optional[Decimal] = None
    fixed_val: Optional[Decimal] = None
    emi_val: Optional[Decimal] = None
    savings_val: Optional[Decimal] = None
    bank_val: Optional[Decimal] = None
    if month_budget is not None:
        income_val = to_decimal(month_budget.total_income)
        fixed_val = to_decimal(month_budget.fixed_expenses)
        emi_val = to_decimal(month_budget.emi_total)
        savings_val = to_decimal(month_budget.savings_target)
    elif profile is not None:
        income_val = to_decimal(profile.monthly_income) if to_decimal(profile.monthly_income) > ZERO else None
        fixed_val = to_decimal(profile.fixed_expenses)
        emi_val = to_decimal(profile.emi_total)
        savings_val = to_decimal(profile.monthly_savings_target)
        bank_val = to_decimal(profile.bank_balance) if profile.bank_balance is not None else None
    if profile is not None and bank_val is None and profile.bank_balance is not None:
        bank_val = to_decimal(profile.bank_balance)

    safe_report = calculate_safe_to_spend_report(
        monthly_income=income_val,
        additional_income=additional_income,
        fixed_expenses=fixed_val,
        emi_payments=emi_val,
        planned_savings=savings_val,
        recorded_variable_expenses=recorded_expenses,
        upcoming_bills=bill_items,
        recorded_expense_labels=recorded_expense_labels,
        bank_balance=bank_val,
    )

    tx_records = [
        TxRecord(
            transaction_type=t.transaction_type,
            amount=to_decimal(t.amount),
            category=t.category,
            transaction_date=t.transaction_date,
            description=t.description,
        )
        for t in tx_rows
    ]
    insights = analyze_spending(tx_records, category_limits=category_limits)
    budget_summary = evaluate_budget_allocation(
        flexible_budget=safe_report.flexible_budget,
        category_limits=category_limits,
        spent_by_category=spent_by_cat,
    )
    return {
        "profile": profile or FinancialProfile(user_id=user_id),
        "safe_report": safe_report,
        "budget_summary": budget_summary,
        "insights": insights,
        "goals": goals,
        "upcoming_subs": upcoming_subs,
        "unused_count": unused_count,
    }


@router.get("/safe-to-spend")
def get_safe_to_spend(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    month, year = current_month_year()
    ctx = _load_user_context(db, current_user.id, month, year)
    return asdict(ctx["safe_report"])


@router.get("/budget-summary")
def get_budget_summary(
    month: Optional[int] = Query(default=None, ge=1, le=12),
    year: Optional[int] = Query(default=None, ge=2020, le=2100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cur_m, cur_y = current_month_year()
    ctx = _load_user_context(db, current_user.id, month or cur_m, year or cur_y)
    return asdict(ctx["budget_summary"])


@router.get("/spending-insights")
def get_spending_insights(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    month, year = current_month_year()
    ctx = _load_user_context(db, current_user.id, month, year)
    return asdict(ctx["insights"])


@router.get("/health-summary")
def get_health_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    month, year = current_month_year()
    ctx = _load_user_context(db, current_user.id, month, year)
    goals = ctx["goals"]
    em_goals = [g for g in goals if "emergency" in g.goal_name.lower() or g.bucket == "Safety Cushion"]
    em_saved = sum((to_decimal(g.current_amount) for g in em_goals), ZERO)
    em_target = sum((to_decimal(g.target_amount) for g in em_goals), ZERO)
    total_saved = sum((to_decimal(g.current_amount) for g in goals), ZERO)
    total_target = sum((to_decimal(g.target_amount) for g in goals), ZERO)

    health = compute_financial_health_summary(
        safe_report=ctx["safe_report"],
        emergency_saved=em_saved,
        emergency_target=em_target,
        total_goals_saved=total_saved,
        total_goals_target=total_target,
        small_purchases_count=ctx["insights"].small_purchases_count,
    )
    return asdict(health)


@router.get("/dashboard")
def get_financial_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    month, year = current_month_year()
    ctx = _load_user_context(db, current_user.id, month, year)
    profile: FinancialProfile = ctx["profile"]
    safe_report = ctx["safe_report"]
    budget_summary = ctx["budget_summary"]
    insights = ctx["insights"]
    goals = ctx["goals"]

    em_goals = [g for g in goals if "emergency" in g.goal_name.lower() or g.bucket == "Safety Cushion"]
    em_saved = sum((to_decimal(g.current_amount) for g in em_goals), ZERO)
    em_target = sum((to_decimal(g.target_amount) for g in em_goals), ZERO)
    total_saved = sum((to_decimal(g.current_amount) for g in goals), ZERO)
    total_target = sum((to_decimal(g.target_amount) for g in goals), ZERO)

    health = compute_financial_health_summary(
        safe_report=safe_report,
        emergency_saved=em_saved,
        emergency_target=em_target,
        total_goals_saved=total_saved,
        total_goals_target=total_target,
        small_purchases_count=insights.small_purchases_count,
    )
    alerts = generate_smart_alerts(
        safe_report=safe_report,
        budget_summary=budget_summary,
        insights=insights,
        upcoming_bill_count=len(ctx["upcoming_subs"]),
        upcoming_bill_total=safe_report.deduplicated_upcoming_bills_total,
        recurring_unused_count=ctx["unused_count"],
        bill_reminders_enabled=bool(profile.bill_reminders_enabled),
        weekly_summary_enabled=bool(profile.weekly_summary_enabled),
    )

    return {
        "month": month,
        "year": year,
        "safe_to_spend": asdict(safe_report),
        "budget_summary": asdict(budget_summary),
        "spending_insights": asdict(insights),
        "health_summary": asdict(health),
        "alerts": [asdict(a) for a in alerts],
        "savings_summary": {
            "total_saved": total_saved,
            "total_target": total_target,
            "goal_count": len(goals),
        },
    }


@router.post("/budget")
def upsert_financial_budget(
    req: FinancialBudgetRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cur_m, cur_y = current_month_year()
    month = req.month or cur_m
    year = req.year or cur_y

    if any(v is not None for v in (req.monthly_income, req.fixed_expenses, req.emi_total, req.savings_target)):
        budget = db.execute(
            select(Budget).where(
                Budget.user_id == current_user.id,
                Budget.month == month,
                Budget.year == year,
            )
        ).scalar_one_or_none() or Budget(user_id=current_user.id, month=month, year=year)

        if req.monthly_income is not None:
            budget.total_income = to_decimal(req.monthly_income)
        if req.fixed_expenses is not None:
            budget.fixed_expenses = to_decimal(req.fixed_expenses)
        if req.emi_total is not None:
            budget.emi_total = to_decimal(req.emi_total)
        if req.savings_target is not None:
            budget.savings_target = to_decimal(req.savings_target)

        monthly_remaining = calculate_monthly_remaining(
            to_decimal(budget.total_income),
            to_decimal(budget.fixed_expenses),
            to_decimal(budget.emi_total),
        )
        budget.flexible_budget = calculate_flexible_budget(
            monthly_remaining, to_decimal(budget.savings_target)
        )
        db.add(budget)

    for raw_cat, raw_limit in req.category_limits.items():
        cat = normalize_category(raw_cat)
        limit_val = to_decimal(raw_limit)
        row = db.execute(
            select(CategoryBudget).where(
                CategoryBudget.user_id == current_user.id,
                CategoryBudget.month == month,
                CategoryBudget.year == year,
                CategoryBudget.category == cat,
            )
        ).scalar_one_or_none() or CategoryBudget(
            user_id=current_user.id,
            month=month,
            year=year,
            category=cat,
        )
        row.limit_amount = limit_val
        db.add(row)

    db.commit()
    ctx = _load_user_context(db, current_user.id, month, year)
    return asdict(ctx["budget_summary"])


@router.post("/savings-plan")
def create_or_calculate_savings_plan(
    req: SavingsPlanRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    month, year = current_month_year()
    ctx = _load_user_context(db, current_user.id, month, year)
    safe_report = ctx["safe_report"]
    available_monthly_room = max(ZERO, safe_report.monthly_remaining_money)

    plan = build_savings_plan(
        goal_name=req.goal_name.strip(),
        target_amount=req.target_amount,
        current_amount=req.current_amount,
        target_date=req.target_date,
        monthly_available_for_savings=available_monthly_room if safe_report.total_income > ZERO else None,
        planned_monthly_contribution=req.planned_monthly_contribution,
    )

    saved_goal_id: Optional[str] = None
    if req.save_goal:
        goal = SavingsGoal(
            user_id=current_user.id,
            goal_name=req.goal_name.strip(),
            bucket=req.bucket,
            target_amount=to_decimal(req.target_amount),
            current_amount=to_decimal(req.current_amount),
            target_date=req.target_date,
            status="active",
        )
        db.add(goal)
        db.commit()
        db.refresh(goal)
        saved_goal_id = goal.id

    payload = asdict(plan)
    payload["saved_goal_id"] = saved_goal_id
    return payload


@router.post("/purchase-evaluation")
def evaluate_purchase(
    req: PurchaseEvaluationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    month, year = current_month_year()
    ctx = _load_user_context(db, current_user.id, month, year)
    safe_report = ctx["safe_report"]

    memories: list[str] = []
    if req.use_approved_memory:
        rows = list(
            db.execute(
                select(UserMemoryItem).where(
                    UserMemoryItem.user_id == current_user.id,
                    UserMemoryItem.approved_by_user.is_(True),
                )
            )
            .scalars()
            .all()
        )
        needle = req.item_name.strip().lower()
        memories = [
            f"{r.item_name} ({r.detail_label})"
            for r in rows
            if needle in r.item_name.lower() or r.item_name.lower() in needle
        ]

    report = evaluate_purchase_decision(
        item_name=req.item_name.strip(),
        purchase_amount=req.purchase_amount,
        safe_to_spend_today=safe_report.safe_to_spend_daily,
        remaining_flexible_budget=safe_report.remaining_flexible_budget,
        monthly_savings_commitment=safe_report.planned_savings,
        already_own_similar=req.already_own_similar or bool(memories),
        is_urgent_need=req.is_urgent_need,
        using_credit_or_emi=req.using_credit_or_emi,
        emi_tenure_months=req.emi_tenure_months,
        can_repay_credit_in_full=req.can_repay_credit_in_full,
    )
    payload = asdict(report)
    payload["memory_matches"] = memories
    return payload

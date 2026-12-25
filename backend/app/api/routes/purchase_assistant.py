"""Pause-Before-You-Buy purchase assistant endpoints."""

from __future__ import annotations

from dataclasses import asdict

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import FinancialProfile, PurchaseDecision, User, UserMemoryItem
from app.repositories.user_repository import UserRepository
from app.schemas.schemas import (
    PurchaseAnalyzeRequest,
    PurchaseChatTurnRequest,
    PurchaseClarifyRequest,
    PurchaseDecisionRequest,
    PurchaseDecisionResponse,
    SavingsContributionRequest,
    SkipAndSaveRequest,
)
from app.services.financial_service import compute_budget_snapshot
from app.services.purchase_service import evaluate_purchase_rules
from app.services.sarvam import (
    MinimalUserFinancialContext,
    SarvamError,
    SarvamService,
)
from app.services.savings_service import SavingsService
from app.services.transaction_service import TransactionService
from app.utils.currency import ZERO
from app.utils.date_helpers import current_month_year, days_remaining_in_month

router = APIRouter(prefix="/purchases", tags=["Purchase Assistant"])


def _current_snapshot(db: Session, user_id: str):
    profile = UserRepository(db).get_financial_profile(user_id) or FinancialProfile(user_id=user_id)
    month, year = current_month_year()
    summary = TransactionService(db).monthly_summary(user_id, month, year)
    return compute_budget_snapshot(
        monthly_income=profile.monthly_income,
        fixed_expenses=profile.fixed_expenses,
        emi_payments=profile.emi_total,
        planned_savings=profile.monthly_savings_target,
        recorded_expenses=summary["total_expenses"],
        upcoming_known_bills=ZERO,
        remaining_days=days_remaining_in_month(),
        bank_balance=profile.bank_balance,
    )


def _matching_memories(db: Session, user_id: str, item_name: str) -> list[str]:
    stmt = select(UserMemoryItem).where(
        UserMemoryItem.user_id == user_id,
        UserMemoryItem.approved_by_user.is_(True),
    )
    rows = list(db.execute(stmt).scalars().all())
    needle = item_name.strip().lower()
    return [f"{row.item_name} ({row.detail_label})" for row in rows if needle in row.item_name.lower() or row.item_name.lower() in needle]


@router.post("/analyze")
def analyze_purchase(
    req: PurchaseAnalyzeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    snap = _current_snapshot(db, current_user.id)
    memories = _matching_memories(db, current_user.id, req.item_name) if req.use_approved_memory else []
    eval_result = evaluate_purchase_rules(
        item_name=req.item_name,
        purchase_amount=req.purchase_amount,
        safe_to_spend_today=snap.safe_to_spend_today,
        remaining_flexible_budget=snap.remaining_flexible_budget,
        already_own_similar=req.already_own_similar or bool(memories),
        is_urgent_need=req.is_urgent_need,
    )
    return {
        "item_name": req.item_name,
        "purchase_amount": req.purchase_amount,
        "verdict": eval_result.verdict,
        "reason": eval_result.reason,
        "amount_protected": eval_result.amount_protected,
        "safe_to_spend_before": snap.safe_to_spend_today,
        "safe_to_spend_after": eval_result.safe_to_spend_after,
        "remaining_flexible_after": eval_result.remaining_flexible_after,
        "memory_matches": memories,
        "disclaimer": "PennyWise does not invent cheaper products, links, or prices.",
    }


@router.post("/clarify")
def clarify_purchase(
    req: PurchaseClarifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    snap = _current_snapshot(db, current_user.id)
    already_own = True if req.turn_number >= 2 else None
    is_urgent = False if req.turn_number >= 3 else None
    context = MinimalUserFinancialContext(
        preferred_language=current_user.preferred_language or "en",
        safe_to_spend_today=snap.safe_to_spend_today,
        remaining_flexible_budget=snap.remaining_flexible_budget,
        monthly_spending_budget=snap.flexible_budget,
    )
    try:
        res = SarvamService().purchase.evaluate_turn(
            user_message=f"Thinking about buying {req.item_name}",
            item_name=req.item_name,
            purchase_amount=req.purchase_amount,
            safe_to_spend_today=snap.safe_to_spend_today,
            remaining_flexible_budget=snap.remaining_flexible_budget,
            already_own_similar=already_own,
            is_urgent_need=is_urgent,
            context=context,
        )
        return {
            "question": res.follow_up_question or res.reply,
            "turn_number": req.turn_number,
            "provider": res.provider,
        }
    except SarvamError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"code": exc.code, "message": exc.user_message},
        ) from exc


@router.post("/chat")
def purchase_assistant_chat(
    req: PurchaseChatTurnRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Multi-turn Pause-Before-You-Buy chat with Sarvam 105B + deterministic Python verdict."""
    snap = _current_snapshot(db, current_user.id)
    memories = _matching_memories(db, current_user.id, req.item_name) if req.use_approved_memory else []
    context = MinimalUserFinancialContext(
        preferred_language=req.language or current_user.preferred_language or "en",
        safe_to_spend_today=snap.safe_to_spend_today,
        remaining_flexible_budget=snap.remaining_flexible_budget,
        monthly_spending_budget=snap.flexible_budget,
        approved_owned_items=tuple(memories[:5]),
    )
    try:
        result = SarvamService().purchase.evaluate_turn(
            user_message=req.user_message,
            item_name=req.item_name,
            purchase_amount=req.purchase_amount,
            safe_to_spend_today=snap.safe_to_spend_today,
            remaining_flexible_budget=snap.remaining_flexible_budget,
            already_own_similar=req.already_own_similar,
            is_urgent_need=req.is_urgent_need,
            context=context,
            memory_matches=memories,
            request_verdict_now=req.request_verdict_now,
        )
        return asdict(result)
    except SarvamError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"code": exc.code, "message": exc.user_message},
        ) from exc


@router.post("/decision", response_model=PurchaseDecisionResponse)
def record_purchase_decision(
    req: PurchaseDecisionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    snap = _current_snapshot(db, current_user.id)
    memories = _matching_memories(db, current_user.id, req.item_name)
    eval_result = evaluate_purchase_rules(
        item_name=req.item_name,
        purchase_amount=req.purchase_amount,
        safe_to_spend_today=snap.safe_to_spend_today,
        remaining_flexible_budget=snap.remaining_flexible_budget,
        already_own_similar=req.already_own_similar or bool(memories),
        is_urgent_need=req.is_urgent_need,
    )
    decision = PurchaseDecision(
        user_id=current_user.id,
        item_name=req.item_name.strip(),
        purchase_amount=req.purchase_amount,
        verdict=eval_result.verdict,
        reason=eval_result.reason,
        amount_protected=eval_result.amount_protected,
        related_goal_id=req.related_goal_id,
    )
    db.add(decision)
    db.commit()
    db.refresh(decision)
    return PurchaseDecisionResponse(
        decision_id=decision.id,
        item_name=decision.item_name,
        purchase_amount=decision.purchase_amount,
        verdict=decision.verdict,  # type: ignore[arg-type]
        reason=decision.reason,
        amount_protected=decision.amount_protected,
        safe_to_spend_before=snap.safe_to_spend_today,
        safe_to_spend_after=eval_result.safe_to_spend_after,
        remaining_flexible_after=eval_result.remaining_flexible_after,
        memory_matches=memories,
        disclaimer="Calculated deterministically from your stored profile. No real bank action taken.",
    )


@router.post("/skip-and-save")
def skip_and_save(
    req: SkipAndSaveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = SavingsService(db).record_contribution(
        current_user.id,
        SavingsContributionRequest(
            goal_id=req.goal_id,
            amount=req.amount,
            payment_method="UPI",
            notes=f"Skip & Save protected from {req.item_name} (tracked only, no bank transfer)",
        ),
    )
    if result is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Savings goal not found.")
    goal, tx = result
    return {
        "goal_id": goal.id,
        "goal_name": goal.goal_name,
        "new_current_amount": goal.current_amount,
        "transaction_id": tx.id,
        "note": "Tracked manually — no real money transfer executed.",
    }

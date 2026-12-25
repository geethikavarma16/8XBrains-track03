"""Savings goals & contribution tracking endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import User
from app.schemas.schemas import (
    SavingsContributionRequest,
    SavingsGoalCreateRequest,
    SavingsGoalResponse,
    SavingsGoalUpdateRequest,
    TransactionResponse,
)
from app.services.savings_service import SavingsService

router = APIRouter(prefix="/savings", tags=["Savings & Goals"])


@router.get("/goals", response_model=list[SavingsGoalResponse])
def list_goals(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return [SavingsGoalResponse.model_validate(g) for g in SavingsService(db).list_goals(current_user.id)]


@router.post("/goals", response_model=SavingsGoalResponse, status_code=status.HTTP_201_CREATED)
def create_goal(
    req: SavingsGoalCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goal = SavingsService(db).create_goal(current_user.id, req)
    return SavingsGoalResponse.model_validate(goal)


@router.put("/goals/{goal_id}", response_model=SavingsGoalResponse)
def update_goal(
    goal_id: str,
    req: SavingsGoalUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goal = SavingsService(db).update_goal(current_user.id, goal_id, req)
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Savings goal not found.")
    return SavingsGoalResponse.model_validate(goal)


@router.delete("/goals/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal(
    goal_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = SavingsService(db).delete_goal(current_user.id, goal_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Savings goal not found.")
    return None


@router.post("/contributions")
def add_contribution(
    req: SavingsContributionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = SavingsService(db).record_contribution(current_user.id, req)
    if result is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Savings goal not found.")
    goal, tx = result
    return {
        "goal": SavingsGoalResponse.model_validate(goal),
        "transaction": TransactionResponse.model_validate(tx),
    }

"""Savings goal & contribution business logic."""

from __future__ import annotations

from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.models import SavingsGoal, Transaction
from app.schemas.schemas import (
    SavingsContributionRequest,
    SavingsGoalCreateRequest,
    SavingsGoalUpdateRequest,
)
from app.utils.currency import to_decimal


class SavingsService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_goals(self, user_id: str) -> list[SavingsGoal]:
        stmt = (
            select(SavingsGoal)
            .where(SavingsGoal.user_id == user_id)
            .order_by(SavingsGoal.created_at.asc())
        )
        return list(self.db.execute(stmt).scalars().all())

    def get_goal(self, user_id: str, goal_id: str) -> Optional[SavingsGoal]:
        stmt = select(SavingsGoal).where(
            SavingsGoal.id == goal_id,
            SavingsGoal.user_id == user_id,
        )
        return self.db.execute(stmt).scalar_one_or_none()

    def create_goal(self, user_id: str, req: SavingsGoalCreateRequest) -> SavingsGoal:
        goal = SavingsGoal(
            user_id=user_id,
            goal_name=req.goal_name.strip(),
            bucket=req.bucket,
            target_amount=to_decimal(req.target_amount),
            current_amount=to_decimal(req.current_amount),
            target_date=req.target_date,
            status="active",
        )
        self.db.add(goal)
        self.db.commit()
        self.db.refresh(goal)
        return goal

    def update_goal(self, user_id: str, goal_id: str, req: SavingsGoalUpdateRequest) -> Optional[SavingsGoal]:
        goal = self.get_goal(user_id, goal_id)
        if goal is None:
            return None
        if req.goal_name is not None:
            goal.goal_name = req.goal_name.strip()
        if req.target_amount is not None:
            goal.target_amount = to_decimal(req.target_amount)
        if req.current_amount is not None:
            goal.current_amount = to_decimal(req.current_amount)
        if req.target_date is not None:
            goal.target_date = req.target_date
        if req.status is not None:
            goal.status = req.status
        self.db.add(goal)
        self.db.commit()
        self.db.refresh(goal)
        return goal

    def delete_goal(self, user_id: str, goal_id: str) -> bool:
        goal = self.get_goal(user_id, goal_id)
        if goal is None:
            return False
        self.db.delete(goal)
        self.db.commit()
        return True

    def record_contribution(self, user_id: str, req: SavingsContributionRequest) -> Optional[tuple[SavingsGoal, Transaction]]:
        goal = self.get_goal(user_id, req.goal_id)
        if goal is None:
            return None
        amt = to_decimal(req.amount)
        goal.current_amount = to_decimal(goal.current_amount) + amt
        if goal.current_amount >= to_decimal(goal.target_amount):
            goal.status = "completed"

        tx = Transaction(
            user_id=user_id,
            transaction_type="savings_contribution",
            amount=amt,
            currency="INR",
            description=f"Contribution: {goal.goal_name}",
            category="Other",
            payment_method=req.payment_method,
            source="manual",
            confirmation_status="confirmed",
            notes=req.notes.strip() if req.notes else "Tracked manually (no bank transfer executed)",
            related_goal_id=goal.id,
        )
        self.db.add(goal)
        self.db.add(tx)
        self.db.commit()
        self.db.refresh(goal)
        self.db.refresh(tx)
        return goal, tx

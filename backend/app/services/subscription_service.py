"""Subscription and recurring payment tracking service.

Tracks manual entries without falsely claiming automatic bank/UPI AutoPay detection.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.models import RecurringPayment
from app.schemas.schemas import SubscriptionCreateRequest, SubscriptionUpdateRequest
from app.services.financial_service import normalize_monthly_equivalent
from app.utils.currency import ZERO, to_decimal


class SubscriptionService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_all(self, user_id: str) -> list[RecurringPayment]:
        stmt = (
            select(RecurringPayment)
            .where(RecurringPayment.user_id == user_id)
            .order_by(RecurringPayment.created_at.desc())
        )
        return list(self.db.execute(stmt).scalars().all())

    def get_for_user(self, user_id: str, sub_id: str) -> Optional[RecurringPayment]:
        stmt = select(RecurringPayment).where(
            RecurringPayment.id == sub_id,
            RecurringPayment.user_id == user_id,
        )
        return self.db.execute(stmt).scalar_one_or_none()

    def create(self, user_id: str, req: SubscriptionCreateRequest) -> RecurringPayment:
        sub = RecurringPayment(
            user_id=user_id,
            service_name=req.service_name.strip(),
            amount=to_decimal(req.amount),
            frequency=req.frequency,
            category=req.category.strip(),
            next_payment_date=req.next_payment_date,
            source=req.source,
            status="active",
            cancellation_confirmed=False,
        )
        self.db.add(sub)
        self.db.commit()
        self.db.refresh(sub)
        return sub

    def update(self, user_id: str, sub_id: str, req: SubscriptionUpdateRequest) -> Optional[RecurringPayment]:
        sub = self.get_for_user(user_id, sub_id)
        if sub is None:
            return None
        if req.service_name is not None:
            sub.service_name = req.service_name.strip()
        if req.amount is not None:
            sub.amount = to_decimal(req.amount)
        if req.frequency is not None:
            sub.frequency = req.frequency
        if req.next_payment_date is not None:
            sub.next_payment_date = req.next_payment_date
        if req.status is not None:
            sub.status = req.status
        if req.cancellation_confirmed is not None:
            sub.cancellation_confirmed = req.cancellation_confirmed
        self.db.add(sub)
        self.db.commit()
        self.db.refresh(sub)
        return sub

    def delete(self, user_id: str, sub_id: str) -> bool:
        sub = self.get_for_user(user_id, sub_id)
        if sub is None:
            return False
        self.db.delete(sub)
        self.db.commit()
        return True

    def upcoming(self, user_id: str, within_days: int = 30) -> list[RecurringPayment]:
        cutoff = date.today() + timedelta(days=within_days)
        stmt = (
            select(RecurringPayment)
            .where(
                RecurringPayment.user_id == user_id,
                RecurringPayment.status != "paused_by_user",
                RecurringPayment.next_payment_date.is_not(None),
                RecurringPayment.next_payment_date <= cutoff,
            )
            .order_by(RecurringPayment.next_payment_date.asc())
        )
        return list(self.db.execute(stmt).scalars().all())

    def summary(self, user_id: str) -> dict:
        rows = self.list_all(user_id)
        active_count = 0
        flagged_unused = 0
        monthly_total = ZERO
        confirmed_savings = ZERO

        for row in rows:
            monthly_amt = normalize_monthly_equivalent(to_decimal(row.amount), row.frequency)
            if row.cancellation_confirmed:
                confirmed_savings += monthly_amt
                continue
            if row.status != "paused_by_user":
                active_count += 1
                monthly_total += monthly_amt
            if row.status == "unused":
                flagged_unused += 1

        return {
            "active_count": active_count,
            "monthly_equivalent_total": monthly_total,
            "flagged_unused_count": flagged_unused,
            "confirmed_cancelled_savings": confirmed_savings,
            "note": "Manual subscription tracking only — PennyWise does not auto-detect or auto-cancel UPI AutoPay mandates.",
        }

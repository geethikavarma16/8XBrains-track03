"""Transaction business logic: normalization, duplicate warnings, and summaries."""

from __future__ import annotations

from collections import defaultdict
from datetime import date
from decimal import Decimal
from typing import Optional

from sqlalchemy.orm import Session

from app.models.models import Transaction
from app.repositories.transaction_repository import TransactionRepository
from app.schemas.schemas import TransactionCreateRequest, TransactionUpdateRequest
from app.utils.categorization import normalize_category
from app.utils.currency import ZERO, to_decimal


class TransactionService:
    def __init__(self, db: Session) -> None:
        self.repo = TransactionRepository(db)

    def create(self, user_id: str, req: TransactionCreateRequest) -> tuple[Transaction, Optional[str]]:
        amount = to_decimal(req.amount)
        category = (
            "Other"
            if req.transaction_type in ("income", "savings_contribution")
            else normalize_category(req.category)
        )

        duplicate_warning: Optional[str] = None
        if not req.force_save_duplicate:
            dup = self.repo.find_possible_duplicate(
                user_id=user_id,
                transaction_type=req.transaction_type,
                amount=amount,
                tx_date=req.transaction_date,
                description=req.description,
                category=category,
            )
            if dup is not None:
                duplicate_warning = (
                    f"Similar entry already exists: {dup.description} (₹{dup.amount}) "
                    f"on {dup.transaction_date.isoformat()}."
                )

        tx = Transaction(
            user_id=user_id,
            transaction_type=req.transaction_type,
            amount=amount,
            currency=req.currency.upper(),
            description=req.description.strip(),
            category=category,
            payment_method=req.payment_method,
            transaction_date=req.transaction_date,
            source=req.source,
            confirmation_status=req.confirmation_status,
            notes=req.notes.strip() if req.notes else None,
            related_goal_id=req.related_goal_id,
        )
        return self.repo.create(tx), duplicate_warning

    def update(self, user_id: str, tx_id: str, req: TransactionUpdateRequest) -> Optional[Transaction]:
        tx = self.repo.get_for_user(user_id, tx_id)
        if tx is None:
            return None
        if req.transaction_type is not None:
            tx.transaction_type = req.transaction_type
        if req.amount is not None:
            tx.amount = to_decimal(req.amount)
        if req.description is not None:
            tx.description = req.description.strip()
        if tx.transaction_type in ("income", "savings_contribution"):
            tx.category = "Other"
        elif req.category is not None:
            tx.category = normalize_category(req.category)
        if req.payment_method is not None:
            tx.payment_method = req.payment_method
        if req.transaction_date is not None:
            tx.transaction_date = req.transaction_date
        if req.confirmation_status is not None:
            tx.confirmation_status = req.confirmation_status
        if req.notes is not None:
            tx.notes = req.notes.strip() or None
        return self.repo.update(tx)

    def delete(self, user_id: str, tx_id: str) -> bool:
        tx = self.repo.get_for_user(user_id, tx_id)
        if tx is None:
            return False
        self.repo.delete(tx)
        return True

    def monthly_summary(self, user_id: str, month: int, year: int) -> dict:
        start = date(year, month, 1)
        end = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
        items, _ = self.repo.list_for_user(
            user_id,
            start_date=start,
            end_date=end,
            confirmed_only=True,
            page=1,
            page_size=5000,
        )
        total_income = ZERO
        total_expenses = ZERO
        total_savings = ZERO
        by_category: dict[str, Decimal] = defaultdict(lambda: ZERO)

        for tx in items:
            if tx.transaction_date >= end:
                continue
            amt = to_decimal(tx.amount)
            if tx.transaction_type == "income":
                total_income += amt
            elif tx.transaction_type == "savings_contribution":
                total_savings += amt
            else:
                total_expenses += amt
                by_category[normalize_category(tx.category)] += amt

        return {
            "month": month,
            "year": year,
            "total_income": total_income,
            "total_expenses": total_expenses,
            "total_savings_contributions": total_savings,
            "by_category": dict(by_category),
        }

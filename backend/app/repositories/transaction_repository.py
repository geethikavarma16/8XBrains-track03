"""Transaction database repository with strict per-user scoping."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.models import Transaction


class TransactionRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create(self, tx: Transaction) -> Transaction:
        self.db.add(tx)
        self.db.commit()
        self.db.refresh(tx)
        return tx

    def get_for_user(self, user_id: str, transaction_id: str) -> Optional[Transaction]:
        stmt = select(Transaction).where(
            Transaction.id == transaction_id,
            Transaction.user_id == user_id,
        )
        return self.db.execute(stmt).scalar_one_or_none()

    def list_for_user(
        self,
        user_id: str,
        *,
        transaction_type: Optional[str] = None,
        category: Optional[str] = None,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        confirmed_only: bool = False,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[Transaction], int]:
        filters = [Transaction.user_id == user_id]
        if transaction_type:
            filters.append(Transaction.transaction_type == transaction_type)
        if category:
            filters.append(Transaction.category == category)
        if start_date:
            filters.append(Transaction.transaction_date >= start_date)
        if end_date:
            filters.append(Transaction.transaction_date <= end_date)
        if confirmed_only:
            filters.append(Transaction.confirmation_status == "confirmed")

        count_stmt = select(func.count(Transaction.id)).where(*filters)
        total = int(self.db.execute(count_stmt).scalar_one())

        offset = max(0, (page - 1) * page_size)
        data_stmt = (
            select(Transaction)
            .where(*filters)
            .order_by(Transaction.transaction_date.desc(), Transaction.created_at.desc())
            .offset(offset)
            .limit(page_size)
        )
        items = list(self.db.execute(data_stmt).scalars().all())
        return items, total

    def find_possible_duplicate(
        self,
        user_id: str,
        transaction_type: str,
        amount: Decimal,
        tx_date: date,
        description: str,
        category: str,
    ) -> Optional[Transaction]:
        stmt = select(Transaction).where(
            Transaction.user_id == user_id,
            Transaction.transaction_type == transaction_type,
            Transaction.amount == amount,
            Transaction.transaction_date == tx_date,
        )
        candidates = list(self.db.execute(stmt).scalars().all())
        lower_desc = description.strip().lower()
        for row in candidates:
            if row.description.strip().lower() == lower_desc or row.category == category:
                return row
        return None

    def update(self, tx: Transaction) -> Transaction:
        self.db.add(tx)
        self.db.commit()
        self.db.refresh(tx)
        return tx

    def delete(self, tx: Transaction) -> None:
        self.db.delete(tx)
        self.db.commit()

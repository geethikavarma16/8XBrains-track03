"""Transaction CRUD and confirmed-only monthly summary endpoints."""

from __future__ import annotations

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import User
from app.schemas.schemas import (
    TransactionCreateRequest,
    TransactionCreateResult,
    TransactionListResponse,
    TransactionResponse,
    TransactionSummaryResponse,
    TransactionUpdateRequest,
)
from app.services.transaction_service import TransactionService
from app.utils.date_helpers import current_month_year

router = APIRouter(prefix="/transactions", tags=["Transactions"])


@router.get("/summary", response_model=TransactionSummaryResponse)
def get_transaction_summary(
    month: Optional[int] = Query(default=None, ge=1, le=12),
    year: Optional[int] = Query(default=None, ge=2020, le=2100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    default_month, default_year = current_month_year()
    summary = TransactionService(db).monthly_summary(
        current_user.id,
        month=month or default_month,
        year=year or default_year,
    )
    return TransactionSummaryResponse(**summary)


@router.post("", response_model=TransactionCreateResult, status_code=status.HTTP_201_CREATED)
def create_transaction(
    req: TransactionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tx, warning = TransactionService(db).create(current_user.id, req)
    return TransactionCreateResult(
        transaction=TransactionResponse.model_validate(tx),
        duplicate_warning=warning,
    )


@router.get("", response_model=TransactionListResponse)
def list_transactions(
    transaction_type: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    confirmed_only: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items, total = TransactionService(db).repo.list_for_user(
        current_user.id,
        transaction_type=transaction_type,
        category=category,
        start_date=start_date,
        end_date=end_date,
        confirmed_only=confirmed_only,
        page=page,
        page_size=page_size,
    )
    return TransactionListResponse(
        items=[TransactionResponse.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{transaction_id}", response_model=TransactionResponse)
def get_transaction(
    transaction_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tx = TransactionService(db).repo.get_for_user(current_user.id, transaction_id)
    if tx is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found.")
    return TransactionResponse.model_validate(tx)


@router.put("/{transaction_id}", response_model=TransactionResponse)
def update_transaction(
    transaction_id: str,
    req: TransactionUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tx = TransactionService(db).update(current_user.id, transaction_id, req)
    if tx is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found.")
    return TransactionResponse.model_validate(tx)


@router.delete("/{transaction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(
    transaction_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = TransactionService(db).delete(current_user.id, transaction_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found.")
    return None

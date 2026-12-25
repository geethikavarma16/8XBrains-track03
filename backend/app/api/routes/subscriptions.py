"""Subscriptions and recurring payment endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import User
from app.schemas.schemas import (
    SubscriptionCreateRequest,
    SubscriptionResponse,
    SubscriptionSummaryResponse,
    SubscriptionUpdateRequest,
)
from app.services.subscription_service import SubscriptionService

router = APIRouter(prefix="/subscriptions", tags=["Subscriptions"])


@router.get("/upcoming", response_model=list[SubscriptionResponse])
def list_upcoming(
    within_days: int = Query(default=30, ge=1, le=365),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = SubscriptionService(db).upcoming(current_user.id, within_days=within_days)
    return [SubscriptionResponse.model_validate(r) for r in rows]


@router.get("/summary", response_model=SubscriptionSummaryResponse)
def get_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return SubscriptionSummaryResponse(**SubscriptionService(db).summary(current_user.id))


@router.get("", response_model=list[SubscriptionResponse])
def list_subscriptions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = SubscriptionService(db).list_all(current_user.id)
    return [SubscriptionResponse.model_validate(r) for r in rows]


@router.post("", response_model=SubscriptionResponse, status_code=status.HTTP_201_CREATED)
def create_subscription(
    req: SubscriptionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = SubscriptionService(db).create(current_user.id, req)
    return SubscriptionResponse.model_validate(row)


@router.put("/{subscription_id}", response_model=SubscriptionResponse)
def update_subscription(
    subscription_id: str,
    req: SubscriptionUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = SubscriptionService(db).update(current_user.id, subscription_id, req)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subscription not found.")
    return SubscriptionResponse.model_validate(row)


@router.delete("/{subscription_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_subscription(
    subscription_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = SubscriptionService(db).delete(current_user.id, subscription_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subscription not found.")
    return None

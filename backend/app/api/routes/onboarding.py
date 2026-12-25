"""Onboarding financial profile setup endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import FinancialProfile, User
from app.repositories.user_repository import UserRepository
from app.schemas.schemas import FinancialProfileResponse, OnboardingProfileRequest
from app.utils.currency import to_decimal

router = APIRouter(prefix="/onboarding", tags=["Onboarding"])


@router.get("/profile", response_model=FinancialProfileResponse)
def get_onboarding_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    repo = UserRepository(db)
    profile = repo.get_financial_profile(current_user.id)
    if profile is None:
        profile = repo.save_financial_profile(FinancialProfile(user_id=current_user.id))
    return FinancialProfileResponse.model_validate(profile)


@router.put("/profile", response_model=FinancialProfileResponse)
def save_onboarding_profile(
    req: OnboardingProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not req.core_consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Core local storage and privacy acknowledgement is required.",
        )

    repo = UserRepository(db)
    current_user.preferred_language = req.preferred_language
    repo.update(current_user)

    profile = repo.get_financial_profile(current_user.id) or FinancialProfile(user_id=current_user.id)
    profile.monthly_income = to_decimal(req.monthly_income)
    profile.income_type = req.income_type.strip()
    profile.fixed_expenses = to_decimal(req.fixed_expenses)
    profile.emi_total = to_decimal(req.emi_total)
    profile.bank_balance = to_decimal(req.bank_balance) if req.bank_balance is not None else None
    profile.wants_budget = to_decimal(req.wants_budget) if req.wants_budget is not None else None
    profile.monthly_savings_target = to_decimal(req.monthly_savings_target)
    profile.savings_style = req.savings_style
    profile.weekly_summary_enabled = req.weekly_summary_enabled
    profile.bill_reminders_enabled = req.bill_reminders_enabled
    profile.core_consent_accepted = req.core_consent_accepted
    profile.optional_integrations_consent = req.optional_integrations_consent
    saved = repo.save_financial_profile(profile)
    return FinancialProfileResponse.model_validate(saved)

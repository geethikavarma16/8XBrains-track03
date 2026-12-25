"""Voice expense & Sarvam AI API flow.

Pipeline:
  Audio -> Sarvam Saaras (saaras:v4) -> Editable Transcript
        -> Sarvam 105B (sarvam-105b) -> Pydantic/Decimal Validation
        -> Mobile Confirmation Card -> Explicit User Confirm -> Database Transaction

Never auto-saves an unconfirmed AI-extracted transaction to the database.
"""

from __future__ import annotations

from dataclasses import asdict
from datetime import date

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import FinancialProfile, SavingsGoal, User
from app.repositories.transaction_repository import TransactionRepository
from app.repositories.user_repository import UserRepository
from app.schemas.schemas import FinanceChatRequest, VoiceParseRequest, VoiceTTSRequest
from app.services.financial_service import compute_budget_snapshot
from app.services.sarvam import (
    MAX_AUDIO_BYTES,
    MinimalUserFinancialContext,
    SarvamError,
    SarvamService,
)
from app.services.transaction_service import TransactionService
from app.utils.currency import ZERO
from app.utils.date_helpers import current_month_year, days_remaining_in_month

router = APIRouter(prefix="/voice", tags=["Voice & Sarvam AI"])


def _raise_sarvam_http(exc: SarvamError) -> None:
    raise HTTPException(
        status_code=exc.status_code,
        detail={"code": exc.code, "message": exc.user_message},
    ) from exc


def _build_minimal_context(
    db: Session, user: User, override_language: str | None = None
) -> MinimalUserFinancialContext:
    profile = UserRepository(db).get_financial_profile(user.id) or FinancialProfile(user_id=user.id)
    month, year = current_month_year()
    summary = TransactionService(db).monthly_summary(user.id, month, year)
    snap = compute_budget_snapshot(
        monthly_income=profile.monthly_income,
        fixed_expenses=profile.fixed_expenses,
        emi_payments=profile.emi_total,
        planned_savings=profile.monthly_savings_target,
        recorded_expenses=summary["total_expenses"],
        upcoming_known_bills=ZERO,
        remaining_days=days_remaining_in_month(),
        bank_balance=profile.bank_balance,
    )
    goal_stmt = (
        select(SavingsGoal.goal_name, SavingsGoal.current_amount, SavingsGoal.target_amount)
        .where(SavingsGoal.user_id == user.id, SavingsGoal.status == "active")
        .limit(3)
    )
    goals = tuple(f"{name}: ₹{curr}/₹{target}" for name, curr, target in db.execute(goal_stmt).all())
    return MinimalUserFinancialContext(
        preferred_language=override_language or user.preferred_language or "en",
        safe_to_spend_today=snap.safe_to_spend_today,
        remaining_flexible_budget=snap.remaining_flexible_budget,
        monthly_spending_budget=snap.flexible_budget,
        relevant_savings_goals=goals,
    )


@router.post("/transcribe")
async def transcribe_voice(
    audio: UploadFile = File(...),
    language_code: str = Form("unknown"),
    mode: str = Form("codemix"),
    _current_user: User = Depends(get_current_user),
):
    raw_bytes = await audio.read(MAX_AUDIO_BYTES + 1)
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "empty_audio", "message": "Empty audio upload. Please record again."},
        )
    if len(raw_bytes) > MAX_AUDIO_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail={
                "code": "audio_too_large",
                "message": "Recording is too large. Please keep voice notes under 30 seconds (max 10 MB).",
            },
        )
    service = SarvamService()
    try:
        return await service.atranscribe_audio(
            audio_bytes=raw_bytes,
            filename=audio.filename or "expense.webm",
            content_type=audio.content_type,
            language_code=language_code,
            mode=mode,
        )
    except SarvamError as exc:
        _raise_sarvam_http(exc)


@router.post("/parse")
async def parse_voice_expense(
    req: VoiceParseRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    service = SarvamService()
    try:
        extracted = await service.aextract_transaction(req.transcript, language=req.language)
    except SarvamError as exc:
        _raise_sarvam_http(exc)

    duplicate_warning = None
    if extracted.amount is not None and extracted.amount > ZERO and extracted.description:
        dup = TransactionRepository(db).find_possible_duplicate(
            user_id=current_user.id,
            transaction_type=extracted.transaction_type,
            amount=extracted.amount,
            tx_date=date.today(),
            description=extracted.description,
            category=extracted.category,
        )
        if dup is not None:
            duplicate_warning = (
                f"This looks similar to an entry you already recorded ({dup.description}, ₹{dup.amount})."
            )

    return {
        "extracted": asdict(extracted),
        "confirmation_required": True,
        "saved_to_database": False,
        "duplicate_warning": duplicate_warning,
    }


@router.post("/chat")
async def finance_assistant_chat(
    req: FinanceChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    context = _build_minimal_context(db, current_user, override_language=req.language)
    history = [{"role": m.role, "content": m.content} for m in req.history]
    service = SarvamService()
    try:
        result = await service.chat.areply(
            req.message,
            topic=req.topic,
            context=context,
            history=history,
        )
        return asdict(result)
    except SarvamError as exc:
        _raise_sarvam_http(exc)


@router.post("/tts")
async def synthesize_voice_reply(
    req: VoiceTTSRequest,
    _current_user: User = Depends(get_current_user),
):
    service = SarvamService()
    try:
        return await service.asynthesize_speech(
            text=req.text,
            language_code=req.language_code,
            speaker=req.speaker,
        )
    except SarvamError as exc:
        _raise_sarvam_http(exc)

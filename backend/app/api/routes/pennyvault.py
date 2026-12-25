"""PennyVault financial education, quiz, and hypothetical simulator endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import QuizAttempt, User
from app.schemas.schemas import QuizSubmissionRequest, SimulatorRequest
from app.services.financial_service import calculate_sip_projection

router = APIRouter(prefix="/pennyvault", tags=["PennyVault"])

LEARNING_MODULES = [
    {
        "id": "why-emergency-first",
        "title": "Why build an emergency fund first?",
        "level": "Beginner",
        "summary": "Keep 3–6 months of essential expenses liquid before taking market risk.",
    },
    {
        "id": "saving-vs-investing",
        "title": "Saving vs investing",
        "level": "Beginner",
        "summary": "Saving preserves capital for short-term goals; investing seeks long-term growth with market risk.",
    },
    {
        "id": "mutual-fund-basics",
        "title": "Mutual funds & diversification",
        "level": "Beginner",
        "summary": "Pooled baskets spread risk across many companies rather than betting on one tip.",
    },
    {
        "id": "avoid-scams-fno",
        "title": "Avoiding scams & F&O risk",
        "level": "Safety",
        "summary": "Avoid guaranteed-return promises, tip groups, and leveraged derivatives until thoroughly educated.",
    },
]

QUIZ_ITEMS = [
    {
        "id": "q1",
        "question": "What should most beginners prioritize before equity investing?",
        "options": ["Emergency fund", "Intraday F&O", "Crypto tips", "Personal loan"],
        "correct_index": 0,
    },
    {
        "id": "q2",
        "question": "Are mutual fund or equity SIP returns guaranteed?",
        "options": ["Yes, always 15%", "No, they fluctuate with markets", "Only on weekends", "Guaranteed by banks"],
        "correct_index": 1,
    },
    {
        "id": "q3",
        "question": "What is the biggest warning sign of an investment scam?",
        "options": ["Official SEBI filing", "Guaranteed high returns with no risk", "Clear fee disclosure", "Long-term horizon"],
        "correct_index": 1,
    },
]


@router.get("/learning")
def get_learning_modules(_current_user: User = Depends(get_current_user)):
    return {
        "modules": LEARNING_MODULES,
        "disclaimer": "Educational content only — PennyWise is not a SEBI-registered investment advisor.",
    }


@router.get("/quiz")
def get_quiz(_current_user: User = Depends(get_current_user)):
    public_questions = [
        {"id": q["id"], "question": q["question"], "options": q["options"]} for q in QUIZ_ITEMS
    ]
    return {"questions": public_questions}


@router.post("/quiz/submit")
def submit_quiz(
    req: QuizSubmissionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    score = 0
    for idx, q in enumerate(QUIZ_ITEMS):
        if idx < len(req.answers) and req.answers[idx] == q["correct_index"]:
            score += 1
    attempt = QuizAttempt(
        user_id=current_user.id,
        score=score,
        total_questions=len(QUIZ_ITEMS),
    )
    db.add(attempt)
    db.commit()
    return {
        "score": score,
        "total_questions": len(QUIZ_ITEMS),
        "message": "Great job building your money knowledge!",
    }


@router.post("/simulator")
def run_hypothetical_simulator(
    req: SimulatorRequest,
    _current_user: User = Depends(get_current_user),
):
    result = calculate_sip_projection(
        monthly_contribution=req.monthly_contribution,
        annual_rate_percent=req.annual_rate_percent,
        years=req.years,
    )
    return {
        "hypothetical": True,
        "total_invested": result["total_invested"],
        "estimated_value": result["estimated_value"],
        "estimated_gain": result["estimated_gain"],
        "disclaimer": "Hypothetical mathematical illustration only. Market returns are not guaranteed and no real investments are executed.",
    }

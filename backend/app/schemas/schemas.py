"""Strict Pydantic v2 request/response schemas with Decimal-safe monetary fields."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

LanguageCode = Literal["en", "te", "tenglish", "hi", "ta"]
TxType = Literal["income", "expense", "savings_contribution"]
TxSource = Literal["voice", "manual", "imported"]
ConfirmationStatus = Literal["pending", "confirmed"]
PaymentMethod = Literal["UPI", "Cash", "Card", "Bank"]
PurchaseVerdict = Literal["SKIP_AND_SAVE", "CHEAPER_SWAP", "WAIT_24H", "GOOD_BUY"]


# ---------- Auth ----------
class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone_number: Optional[str] = Field(default=None, max_length=24)
    password: str = Field(min_length=6, max_length=128)
    preferred_language: LanguageCode = "tenglish"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_seconds: int
    user: UserResponse


# ---------- Users & Onboarding ----------
class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    full_name: str
    email: str
    phone_number: Optional[str]
    preferred_language: str
    created_at: datetime


class UserUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    phone_number: Optional[str] = Field(default=None, max_length=24)
    preferred_language: Optional[LanguageCode] = None


class OnboardingProfileRequest(BaseModel):
    preferred_language: LanguageCode = "tenglish"
    monthly_income: Decimal = Field(default=Decimal("0.00"), ge=0)
    income_type: str = Field(default="Salary", max_length=40)
    fixed_expenses: Decimal = Field(default=Decimal("0.00"), ge=0)
    emi_total: Decimal = Field(default=Decimal("0.00"), ge=0)
    bank_balance: Optional[Decimal] = Field(default=None, ge=0)
    wants_budget: Optional[Decimal] = Field(default=None, ge=0)
    monthly_savings_target: Decimal = Field(default=Decimal("0.00"), ge=0)
    savings_style: Literal["gentle", "challenges", "minimal"] = "gentle"
    weekly_summary_enabled: bool = True
    bill_reminders_enabled: bool = True
    core_consent_accepted: bool = True
    optional_integrations_consent: bool = False


class FinancialProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    monthly_income: Decimal
    income_type: str
    fixed_expenses: Decimal
    emi_total: Decimal
    bank_balance: Optional[Decimal]
    currency: str
    wants_budget: Optional[Decimal]
    monthly_savings_target: Decimal
    savings_style: str
    weekly_summary_enabled: bool
    bill_reminders_enabled: bool
    core_consent_accepted: bool
    optional_integrations_consent: bool


# ---------- Transactions ----------
class TransactionCreateRequest(BaseModel):
    transaction_type: TxType
    amount: Decimal = Field(gt=0)
    currency: str = Field(default="INR", max_length=8)
    description: str = Field(min_length=1, max_length=200)
    category: str = Field(default="Other", max_length=64)
    payment_method: PaymentMethod = "UPI"
    transaction_date: date = Field(default_factory=date.today)
    source: TxSource = "manual"
    confirmation_status: ConfirmationStatus = "confirmed"
    notes: Optional[str] = Field(default=None, max_length=500)
    related_goal_id: Optional[str] = None
    force_save_duplicate: bool = False


class TransactionUpdateRequest(BaseModel):
    transaction_type: Optional[TxType] = None
    amount: Optional[Decimal] = Field(default=None, gt=0)
    description: Optional[str] = Field(default=None, min_length=1, max_length=200)
    category: Optional[str] = Field(default=None, max_length=64)
    payment_method: Optional[PaymentMethod] = None
    transaction_date: Optional[date] = None
    confirmation_status: Optional[ConfirmationStatus] = None
    notes: Optional[str] = Field(default=None, max_length=500)


class TransactionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    transaction_type: str
    amount: Decimal
    currency: str
    description: str
    category: str
    payment_method: str
    transaction_date: date
    source: str
    confirmation_status: str
    notes: Optional[str]
    related_goal_id: Optional[str]
    created_at: datetime


class TransactionListResponse(BaseModel):
    items: list[TransactionResponse]
    total: int
    page: int
    page_size: int
    duplicate_warning: Optional[str] = None


class TransactionCreateResult(BaseModel):
    transaction: TransactionResponse
    duplicate_warning: Optional[str] = None


class TransactionSummaryResponse(BaseModel):
    month: int
    year: int
    total_income: Decimal
    total_expenses: Decimal
    total_savings_contributions: Decimal
    by_category: dict[str, Decimal]


# ---------- Budgets ----------
class BudgetUpsertRequest(BaseModel):
    month: int = Field(ge=1, le=12)
    year: int = Field(ge=2020, le=2100)
    total_income: Decimal = Field(ge=0)
    fixed_expenses: Decimal = Field(ge=0)
    emi_total: Decimal = Field(default=Decimal("0.00"), ge=0)
    savings_target: Decimal = Field(default=Decimal("0.00"), ge=0)


class BudgetResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    month: int
    year: int
    total_income: Decimal
    fixed_expenses: Decimal
    emi_total: Decimal
    flexible_budget: Decimal
    savings_target: Decimal


# ---------- Savings Goals ----------
class SavingsGoalCreateRequest(BaseModel):
    goal_name: str = Field(min_length=1, max_length=120)
    bucket: Literal["Safety Cushion", "3–5 Year Goals", "Long-Term Growth"] = "Safety Cushion"
    target_amount: Decimal = Field(gt=0)
    current_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    target_date: Optional[date] = None


class SavingsGoalUpdateRequest(BaseModel):
    goal_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    target_amount: Optional[Decimal] = Field(default=None, gt=0)
    current_amount: Optional[Decimal] = Field(default=None, ge=0)
    target_date: Optional[date] = None
    status: Optional[Literal["active", "completed", "paused"]] = None


class SavingsGoalResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    goal_name: str
    bucket: str
    target_amount: Decimal
    current_amount: Decimal
    target_date: Optional[date]
    status: str


class SavingsContributionRequest(BaseModel):
    goal_id: str
    amount: Decimal = Field(gt=0)
    payment_method: PaymentMethod = "UPI"
    notes: Optional[str] = Field(default=None, max_length=300)


# ---------- Subscriptions ----------
class SubscriptionCreateRequest(BaseModel):
    service_name: str = Field(min_length=1, max_length=120)
    amount: Decimal = Field(gt=0)
    frequency: Literal["Monthly", "Quarterly", "Annual"] = "Monthly"
    category: str = Field(default="Subscription", max_length=64)
    next_payment_date: Optional[date] = None
    source: Literal["manual", "imported"] = "manual"


class SubscriptionUpdateRequest(BaseModel):
    service_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    amount: Optional[Decimal] = Field(default=None, gt=0)
    frequency: Optional[Literal["Monthly", "Quarterly", "Annual"]] = None
    next_payment_date: Optional[date] = None
    status: Optional[Literal["active", "review", "unused", "paused_by_user"]] = None
    cancellation_confirmed: Optional[bool] = None


class SubscriptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    service_name: str
    amount: Decimal
    frequency: str
    category: str
    next_payment_date: Optional[date]
    source: str
    status: str
    cancellation_confirmed: bool


class SubscriptionSummaryResponse(BaseModel):
    active_count: int
    monthly_equivalent_total: Decimal
    flagged_unused_count: int
    confirmed_cancelled_savings: Decimal
    note: str


# ---------- Purchase Assistant ----------
class PurchaseAnalyzeRequest(BaseModel):
    item_name: str = Field(min_length=1, max_length=160)
    purchase_amount: Decimal = Field(gt=0)
    already_own_similar: bool = False
    is_urgent_need: bool = False
    use_approved_memory: bool = True
    language: LanguageCode = "en"


class PurchaseClarifyRequest(BaseModel):
    item_name: str = Field(min_length=1, max_length=160)
    purchase_amount: Optional[Decimal] = Field(default=None, gt=0)
    turn_number: int = Field(default=1, ge=1, le=5)


class PurchaseDecisionRequest(BaseModel):
    item_name: str = Field(min_length=1, max_length=160)
    purchase_amount: Decimal = Field(gt=0)
    already_own_similar: bool = False
    is_urgent_need: bool = False
    related_goal_id: Optional[str] = None
    language: LanguageCode = "en"


class PurchaseDecisionResponse(BaseModel):
    decision_id: str
    item_name: str
    purchase_amount: Decimal
    verdict: PurchaseVerdict
    reason: str
    amount_protected: Decimal
    safe_to_spend_before: Decimal
    safe_to_spend_after: Decimal
    remaining_flexible_after: Decimal
    memory_matches: list[str]
    disclaimer: str


class SkipAndSaveRequest(BaseModel):
    decision_id: Optional[str] = None
    item_name: str = Field(min_length=1, max_length=160)
    amount: Decimal = Field(gt=0)
    goal_id: str


# ---------- PennyVault ----------
class QuizSubmissionRequest(BaseModel):
    answers: list[int] = Field(min_length=1, max_length=20)


class SimulatorRequest(BaseModel):
    monthly_contribution: Decimal = Field(gt=0)
    annual_rate_percent: Decimal = Field(ge=0, le=30)
    years: int = Field(ge=1, le=40)


# ---------- Voice & Sarvam AI ----------
class VoiceParseRequest(BaseModel):
    transcript: str = Field(min_length=1, max_length=500)
    language: LanguageCode = "en"


class VoiceTTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2500)
    language_code: str = "en-IN"
    speaker: Optional[str] = Field(default=None, max_length=40)


class FinanceChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=500)


class FinanceChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=800)
    topic: Literal["financial_suggestion", "subscription_review", "savings", "education"] = (
        "financial_suggestion"
    )
    language: Optional[LanguageCode] = None
    history: list[FinanceChatMessage] = Field(default_factory=list, max_length=10)


class PurchaseChatTurnRequest(BaseModel):
    user_message: str = Field(min_length=1, max_length=500)
    item_name: str = Field(min_length=1, max_length=160)
    purchase_amount: Optional[Decimal] = Field(default=None, gt=0)
    already_own_similar: Optional[bool] = None
    is_urgent_need: Optional[bool] = None
    use_approved_memory: bool = True
    request_verdict_now: bool = False
    language: Optional[LanguageCode] = None


# ---------- Dashboard ----------
class DashboardSummaryResponse(BaseModel):
    month: int
    year: int
    monthly_income: Decimal
    fixed_expenses: Decimal
    emi_payments: Decimal
    monthly_remaining_money: Decimal
    planned_savings: Decimal
    flexible_budget: Decimal
    total_recorded_expenses: Decimal
    remaining_flexible_budget: Decimal
    bank_balance: Optional[Decimal]
    safe_to_spend_today: Decimal
    days_remaining_in_period: int
    savings_progress_amount: Decimal
    savings_target_amount: Decimal
    upcoming_bills: list[SubscriptionResponse]
    recent_transactions: list[TransactionResponse]
    balance_note: str

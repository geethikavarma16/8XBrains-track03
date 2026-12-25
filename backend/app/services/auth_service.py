"""Authentication business logic (register, login, logout)."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.security import hash_password, issue_access_token, TokenPayload, verify_password
from app.models.models import FinancialProfile, User
from app.repositories.user_repository import UserRepository
from app.schemas.schemas import LoginRequest, RegisterRequest


class AuthError(ValueError):
    """Domain error for authentication conflicts or invalid credentials."""


class AuthService:
    def __init__(self, db: Session) -> None:
        self.repo = UserRepository(db)

    def register(self, req: RegisterRequest) -> tuple[User, str, int]:
        email = req.email.strip().lower()
        if self.repo.get_by_email(email) is not None:
            raise AuthError("An account with this email already exists.")
        if req.phone_number and self.repo.get_by_phone(req.phone_number) is not None:
            raise AuthError("An account with this phone number already exists.")

        user = User(
            full_name=req.full_name.strip(),
            email=email,
            phone_number=req.phone_number.strip() if req.phone_number else None,
            password_hash=hash_password(req.password),
            preferred_language=req.preferred_language,
        )
        created = self.repo.create(user)
        # Initialize empty FinancialProfile so dashboard calculations never fail
        self.repo.save_financial_profile(FinancialProfile(user_id=created.id))

        token, payload = issue_access_token(created.id)
        return created, token, max(60, payload.exp - payload.iat)

    def login(self, req: LoginRequest) -> tuple[User, str, int]:
        user = self.repo.get_by_email(req.email)
        if user is None or not verify_password(req.password, user.password_hash):
            raise AuthError("Invalid email or password.")
        token, payload = issue_access_token(user.id)
        return user, token, max(60, payload.exp - payload.iat)

    def logout(self, payload: TokenPayload) -> None:
        self.repo.revoke_token(payload.jti, payload.sub, payload.exp)

"""User and FinancialProfile database repository."""

from __future__ import annotations

from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.models import FinancialProfile, RevokedToken, User


class UserRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, user_id: str) -> Optional[User]:
        return self.db.get(User, user_id)

    def get_by_email(self, email: str) -> Optional[User]:
        stmt = select(User).where(User.email == email.strip().lower())
        return self.db.execute(stmt).scalar_one_or_none()

    def get_by_phone(self, phone: str) -> Optional[User]:
        stmt = select(User).where(User.phone_number == phone.strip())
        return self.db.execute(stmt).scalar_one_or_none()

    def create(self, user: User) -> User:
        self.db.add(user)
        self.db.commit()
        self.db.refresh(user)
        return user

    def update(self, user: User) -> User:
        self.db.add(user)
        self.db.commit()
        self.db.refresh(user)
        return user

    def get_financial_profile(self, user_id: str) -> Optional[FinancialProfile]:
        stmt = select(FinancialProfile).where(FinancialProfile.user_id == user_id)
        return self.db.execute(stmt).scalar_one_or_none()

    def save_financial_profile(self, profile: FinancialProfile) -> FinancialProfile:
        self.db.add(profile)
        self.db.commit()
        self.db.refresh(profile)
        return profile

    def revoke_token(self, jti: str, user_id: str, expires_at: int) -> None:
        if self.db.get(RevokedToken, jti) is None:
            self.db.add(RevokedToken(jti=jti, user_id=user_id, expires_at=expires_at))
            self.db.commit()

    def is_token_revoked(self, jti: str) -> bool:
        return self.db.get(RevokedToken, jti) is not None

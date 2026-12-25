"""Environment-based application configuration."""

from __future__ import annotations

import os
import secrets
from dataclasses import dataclass, field
from typing import List


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_origins(raw: str | None) -> List[str]:
    if not raw:
        return ["http://localhost:3000", "http://127.0.0.1:3000"]
    origins = [item.strip() for item in raw.split(",") if item.strip() and item.strip() != "*"]
    return origins or ["http://localhost:3000"]


# Per-process random fallback if SECRET_KEY is not set in local dev (never hardcoded).
_EPHEMERAL_SECRET = secrets.token_urlsafe(32)


@dataclass(frozen=True)
class Settings:
    app_env: str = field(default_factory=lambda: os.getenv("APP_ENV", "development"))
    app_name: str = field(default_factory=lambda: os.getenv("APP_NAME", "PennyWise API"))
    api_v1_prefix: str = field(default_factory=lambda: os.getenv("API_V1_PREFIX", "/api/v1"))

    # Database: PostgreSQL in production, SQLite fallback for local development.
    database_url: str = field(
        default_factory=lambda: os.getenv("DATABASE_URL", "sqlite:///./pennywise_dev.db")
    )

    # Auth / Token signing
    secret_key: str = field(
        default_factory=lambda: os.getenv("SECRET_KEY", "").strip() or _EPHEMERAL_SECRET
    )
    access_token_expire_minutes: int = field(
        default_factory=lambda: int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))
    )

    # CORS — explicit allowlist only
    allowed_origins: List[str] = field(
        default_factory=lambda: _parse_origins(os.getenv("ALLOWED_ORIGINS"))
    )

    # Sarvam AI (strictly server-side)
    sarvam_api_key: str = field(default_factory=lambda: os.getenv("SARVAM_API_KEY", "").strip())
    sarvam_base_url: str = field(
        default_factory=lambda: os.getenv("SARVAM_BASE_URL", "https://api.sarvam.ai").rstrip("/")
    )
    sarvam_stt_model: str = field(default_factory=lambda: os.getenv("SARVAM_STT_MODEL", "saaras:v4"))
    sarvam_llm_model: str = field(default_factory=lambda: os.getenv("SARVAM_LLM_MODEL", "sarvam-105b"))
    sarvam_tts_model: str = field(default_factory=lambda: os.getenv("SARVAM_TTS_MODEL", "bulbul:v3"))
    sarvam_tts_speaker: str = field(default_factory=lambda: os.getenv("SARVAM_TTS_SPEAKER", "priya"))
    sarvam_mock_mode: bool = field(
        default_factory=lambda: _parse_bool(os.getenv("SARVAM_MOCK_MODE"), default=False)
    )
    sarvam_timeout_seconds: float = field(
        default_factory=lambda: float(os.getenv("SARVAM_TIMEOUT_SECONDS", "20"))
    )
    sarvam_max_retries: int = field(
        default_factory=lambda: int(os.getenv("SARVAM_MAX_RETRIES", "2"))
    )

    @property
    def sarvam_configured(self) -> bool:
        return bool(self.sarvam_api_key and self.sarvam_api_key != "MY_SARVAM_API_KEY")


def get_settings() -> Settings:
    return Settings()

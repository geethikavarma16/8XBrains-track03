"""PennyWise FastAPI Application Entry Point."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import (
    auth,
    budgets,
    dashboard,
    financial,
    onboarding,
    pennyvault,
    purchase_assistant,
    savings,
    subscriptions,
    transactions,
    users,
    voice,
)
from app.core.config import get_settings
from app.core.database import init_db

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


def create_app() -> FastAPI:
    application = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description=(
            "PennyWise personal finance companion API. "
            "AI understands the user. Python handles the financial logic. The user always stays in control."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @application.get("/health", tags=["System"])
    def health_check():
        return {
            "status": "ok",
            "environment": settings.app_env,
            "sarvam_configured": settings.sarvam_configured,
            "sarvam_mock_mode": settings.sarvam_mock_mode,
        }

    prefix = settings.api_v1_prefix
    application.include_router(auth.router, prefix=prefix)
    application.include_router(users.router, prefix=prefix)
    application.include_router(onboarding.router, prefix=prefix)
    application.include_router(transactions.router, prefix=prefix)
    application.include_router(budgets.router, prefix=prefix)
    application.include_router(savings.router, prefix=prefix)
    application.include_router(subscriptions.router, prefix=prefix)
    application.include_router(purchase_assistant.router, prefix=prefix)
    application.include_router(pennyvault.router, prefix=prefix)
    application.include_router(voice.router, prefix=prefix)
    application.include_router(dashboard.router, prefix=prefix)
    # Prompt 10 Financial Intelligence Engine endpoints (/api/financial/*)
    application.include_router(financial.router, prefix="/api")

    return application


app = create_app()

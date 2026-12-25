"""FastAPI end-to-end API tests (run with `pytest` after `pip install -r requirements.txt`)."""

from __future__ import annotations

import os
import tempfile

import pytest

fastapi = pytest.importorskip("fastapi")
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from app.core.database import Base, get_db  # noqa: E402
from app.main import create_app  # noqa: E402


@pytest.fixture()
def client():
    os.environ["SARVAM_MOCK_MODE"] = "true"
    os.environ["SARVAM_API_KEY"] = ""
    tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
    tmp.close()
    engine = create_engine(f"sqlite:///{tmp.name}", connect_args={"check_same_thread": False})
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    app = create_app()

    def override_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    with TestClient(app) as tc:
        yield tc
    os.unlink(tmp.name)


def _register(client: TestClient, email: str, password: str = "SafePass@123") -> str:
    res = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Test User", "email": email, "password": password},
    )
    assert res.status_code == 201, res.text
    return res.json()["access_token"]


def test_auth_and_user_isolation(client: TestClient):
    token_a = _register(client, "alice@pennywise.test")
    token_b = _register(client, "bob@pennywise.test")

    created = client.post(
        "/api/v1/transactions",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "transaction_type": "expense",
            "amount": "150.00",
            "description": "Lunch",
            "category": "Food & Dining",
            "payment_method": "UPI",
        },
    )
    assert created.status_code == 201
    tx_id = created.json()["transaction"]["id"]

    # Bob cannot read Alice's transaction
    forbidden = client.get(
        f"/api/v1/transactions/{tx_id}",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert forbidden.status_code == 404

    # Logout invalidates token immediately
    logout = client.post("/api/v1/auth/logout", headers={"Authorization": f"Bearer {token_a}"})
    assert logout.status_code == 204
    after = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {token_a}"})
    assert after.status_code == 401


def test_voice_parse_does_not_autosave(client: TestClient):
    token = _register(client, "voice@pennywise.test")
    res = client.post(
        "/api/v1/voice/parse",
        headers={"Authorization": f"Bearer {token}"},
        json={"transcript": "I spent 150 rupees on lunch using UPI.", "language": "en"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["confirmation_required"] is True
    assert body["saved_to_database"] is False
    listed = client.get("/api/v1/transactions", headers={"Authorization": f"Bearer {token}"})
    assert listed.json()["total"] == 0


def test_dashboard_and_savings_flow(client: TestClient):
    token = _register(client, "dash@pennywise.test")
    headers = {"Authorization": f"Bearer {token}"}

    client.put(
        "/api/v1/onboarding/profile",
        headers=headers,
        json={
            "monthly_income": "35000",
            "fixed_expenses": "15250",
            "emi_total": "3250",
            "monthly_savings_target": "5000",
            "core_consent_accepted": True,
        },
    )
    goal = client.post(
        "/api/v1/savings/goals",
        headers=headers,
        json={"goal_name": "Emergency Fund", "target_amount": "50000"},
    ).json()
    client.post(
        "/api/v1/savings/contributions",
        headers=headers,
        json={"goal_id": goal["id"], "amount": "2500"},
    )
    summary = client.get("/api/v1/dashboard/summary", headers=headers).json()
    assert summary["monthly_income"] == "35000.00"
    assert summary["savings_progress_amount"] == "2500.00"

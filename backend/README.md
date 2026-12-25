# PennyWise Backend API (FastAPI + SQLAlchemy + Sarvam AI)

> **Core Principle:** *"Sarvam understands the user's voice. Python protects financial accuracy. PennyWise turns understanding into better money habits."*

## Important Runtime Note
This workspace currently runs the **React + Vite + Express** PennyWise web/mobile app on port `3000`.  
This `backend/` folder provides the **modular Python FastAPI + SQLAlchemy + Alembic backend** with a single-responsibility `app/services/sarvam/` package for PostgreSQL/SQLite persistence, Flutter mobile clients, and production deployment — without redesigning any existing UI screens.

## Sarvam AI Service Architecture
```
backend/app/services/sarvam/
├── __init__.py            # Package exports & unified SarvamService facade
├── client.py              # Shared HTTP client (auth header, timeouts, retries, safe logging)
├── schemas.py             # Validated dataclasses, audio/TTS limits & strict validators
├── prompts.py             # Centralized prompts & Sarvam V2 json_schema definitions
├── speech_to_text.py      # Sarvam Saaras (saaras:v4) — POST /speech-to-text
├── expense_extractor.py   # Sarvam 105B (sarvam-105b) — POST /v2/chat/completions
├── purchase_assistant.py  # Pause-Before-You-Buy (Python rule verdicts + Sarvam phrasing)
├── chat.py                # Suggestions, subscription review, savings & education
└── text_to_speech.py      # Optional Sarvam Bulbul (bulbul:v3) — POST /text-to-speech
```

## Verified Official Sarvam AI Specs (`docs.sarvam.ai`)
- **Authentication:** `api-subscription-key: <SARVAM_API_KEY>` (kept strictly server-side; never logged or sent to mobile clients).
- **Saaras STT (`saaras:v4`):** `POST /speech-to-text`, multipart form (`file`, `model`, `language_code`, `mode=codemix|transcribe|...`), supports 23 languages, WAV/MP3/AAC/OGG/OPUS/FLAC/M4A/WebM/PCM, REST clip limit **≤ 30 seconds** (10 MB backend cap).
- **Sarvam 105B (`sarvam-105b`):** `POST /v2/chat/completions`, supports strict `response_format: { type: "json_schema", ... }`.
- **Bulbul TTS (`bulbul:v3`):** `POST /text-to-speech`, 11 BCP-47 languages (`en-IN`, `te-IN`, `hi-IN`, `ta-IN`, etc.), lowercase speaker names (default `priya`/`shubh`), max **2,500 chars** per REST request, returns base64 WAV audio. Strictly optional with text-only fallback.

## Voice-to-Expense Flow (Never Auto-Saves)
```
Mobile App → Mic Recording → /api/v1/voice/transcribe (Saaras v4)
  → Editable Transcript → /api/v1/voice/parse (Sarvam 105B + validation)
  → Mobile Confirmation Card (Confirm & Save / Edit / Cancel)
  → POST /api/v1/transactions (PostgreSQL/SQLite storage) → Dashboard Updated
```

## Quick Start
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env
# Set DATABASE_URL, SECRET_KEY, and your newly generated SARVAM_API_KEY.
# Set SARVAM_MOCK_MODE=false to call live Sarvam APIs.

alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

- **Swagger UI:** `http://localhost:8000/docs`
- **ReDoc:** `http://localhost:8000/redoc`
- **Health check:** `http://localhost:8000/health`

## Financial Intelligence Engine (`backend/app/services/intelligence/`)
All financial calculations run strictly in Python using `Decimal` arithmetic (never floating-point, never LLM math):
- `safe_to_spend.py`: Monthly remaining money, flexible budget, duplicate-bill prevention, missing-field warnings, and daily/weekly/monthly Safe-to-Spend estimates.
- `budget_allocation.py`: Customizable category-wise limits across all 11 categories (no forced percentage rules).
- `spending_analysis.py`: History-backed daily average, top categories, small-purchase tracking, and week/month comparisons only when sufficient history exists.
- `savings_intelligence.py`: Required monthly/weekly goal contributions with budget feasibility explanations.
- `purchase_evaluator.py`: Deterministic 4-verdict evaluation (`SKIP_AND_SAVE`, `CHEAPER_SWAP`, `WAIT_24H`, `GOOD_BUY`) with EMI and credit-repayment risk checks.
- `health_and_alerts.py`: Transparent educational health ratio breakdown (not a credit score) and preference-aware alerts.

Mounted at `/api/financial/*` (all endpoints authenticated and user-isolated):
`GET /dashboard`, `GET /safe-to-spend`, `GET /budget-summary`, `GET /spending-insights`, `GET /health-summary`, `POST /budget`, `POST /savings-plan`, `POST /purchase-evaluation`.

## Running Tests
Stdlib unit & engine tests (no extra installs needed):
```bash
python3 -m unittest backend/app/tests/test_core_logic.py backend/app/tests/test_sarvam_integration.py backend/app/tests/test_financial_intelligence.py -v
```
Full FastAPI integration tests (after `pip install -r backend/requirements.txt`):
```bash
cd backend && pytest -v
```

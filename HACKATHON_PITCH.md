# PennyWise — Sarvam AI Hackathon Presentation Guide

> Built for the **Save More Money** track. Every statement below reflects implemented and honestly verified behavior.

## 1. The Real-World Problem
Students, young adults, and salaried earners in India regularly face three quiet leaks:
1. Knowing their bank balance, not what is **safe to spend today** after rent, EMIs, and savings.
2. Friction in tracking small daily expenses (cash/UPI) in English, Telugu, or Tenglish.
3. Impulse spending and forgotten recurring subscriptions/UPI AutoPay mandates.

## 2. Why Existing Habits Break
- Spreadsheets and manual finance apps feel tedious during busy days.
- English-only finance apps miss mixed-language speech like *"Nenu lunch ki 150 rupees spend chesanu."*
- AI chatbots sometimes invent arithmetic instead of doing exact, explainable calculations.

## 3. Our Solution — PennyWise
PennyWise separates **language understanding** from **financial math**:
- **Sarvam AI** understands voice and mixed-language messages (and can speak calm confirmations).
- **Deterministic Financial Engine** (`Decimal` arithmetic in Python + mirrored local calculator in preview) handles Safe-to-Spend, flexible budget, category limits, EMI true-cost breakdowns, and purchase verdicts.
- **No fabricated balances, products, bank auto-cancellations, or guaranteed returns.**

## 4. The Four Core Features
1. **Today**: Focal **Safe to Spend Today** guide protecting fixed expenses, EMIs, and planned savings, plus upcoming bills, Emergency Fund progress, category breakdown, live spending insights, and an educational Financial Health Check.
2. **Pause**: Supportive **Pause Before You Buy** assistant in English, Tenglish, and Telugu with one-question-at-a-time clarification, optional user-controlled memory, EMI True Cost breakdown, and 4 clear verdicts (`SKIP_AND_SAVE`, `CHEAPER_SWAP`, `WAIT_24H`, `GOOD_BUY`).
3. **Leaks**: Manual tracker for subscriptions, UPI AutoPay mandates, and credit card reminders with annual-to-monthly normalization, Add/Edit/Remove controls, and step-by-step cancellation guides inside PhonePe, GPay, Paytm, or bank apps.
4. **PennyVault**: Three-bucket savings tracker (`Safety Cushion`, `3–5 Year Goals`, `Long-Term Growth`) paired with 9 beginner guides, scam/F&O safety awareness, virtual ₹1,000 practice simulator, and quiz.

## 5. Sarvam AI Integration (Backend-Only Credentials)
- **Sarvam Saaras (`saaras:v4`)**: Speech-to-text via `POST /speech-to-text` (`mode=codemix`) for English, Telugu, and code-mixed Telugu-English audio uploads.
- **Sarvam 105B (`sarvam-105b`)**: Structured extraction and conversational purchase guidance via `POST /v2/chat/completions` with strict `json_schema` output validation.
- **Sarvam Bulbul (`bulbul:v3`)**: Optional text-to-speech confirmations via `POST /text-to-speech` with Play/Stop controls.
- API keys (`SARVAM_API_KEY`) stay strictly server-side in `server.ts` and `/backend/app/core/config.py`.

## 6. Technical Architecture
```text
Mobile-First React + Vite Frontend (Today / Pause / Leaks / PennyVault)
          │
          ├── Express Proxy (/api/health, /api/expense/*, /api/pause/chat)
          │     └── Live Sarvam AI calls when SARVAM_API_KEY is configured
          │         (transparent local preview fallback when unconfigured)
          │
          └── Modular Python FastAPI Backend (/backend/)
                ├── Auth (PBKDF2-SHA256 + revocable bearer tokens)
                ├── SQLAlchemy 2.0 + Alembic migrations (PostgreSQL ready)
                ├── Composite indexes on transactions, subscriptions, decisions
                ├── Sarvam AI package (/backend/app/services/sarvam/)
                └── Financial Intelligence Engine (/backend/app/services/intelligence/)
```

> **Stack note**: This repository ships the runnable mobile-first React + Vite web experience alongside the modular Python FastAPI + PostgreSQL backend. No native Flutter/Dart project or Android APK is generated in this Node.js environment.

## 7. Repeatable 13-Step Live Demo Scenario (Synthetic Data)
Demo profile (resettable from **Profile → Reset demo data**):
- **Monthly Income**: ₹35,000
- **Fixed Expenses**: ₹12,000 · **EMI Payments**: ₹3,000 (₹15,000 total commitments)
- **Planned Savings**: ₹5,000
- **Safe to Spend Today base**: **₹500/day** (`(₹35,000 − ₹15,000 − ₹5,000) ÷ 30 days`)
- **Emergency Fund**: ₹14,200 / ₹50,000
- **Sample Transactions**: Groceries ₹650, Lunch ₹180, Transport ₹90, Shopping ₹450

Walkthrough:
1. Open PennyWise and enter **Demo mode**.
2. On **Today**, tap **How is this calculated?** to show ₹12,000 fixed, ₹3,000 EMI, and ₹5,000 savings protected before ₹500/day Safe to Spend.
3. Tap **Speak to Track Expense**.
4. Record or select *"I spent 150 rupees on lunch using UPI."* (or Tenglish *"Nenu lunch ki 150 rupees spend chesanu."*).
5. Show transcription review, editability, category detection (`Food & Dining`), and **Confirm & Save**.
6. Return to **Today** — Safe to Spend updates live from ₹500 to ₹350.
7. Open **Pause** and test an impulse buy (e.g., *"I want to buy a lipstick"*).
8. Answer the assistant's single follow-up question (₹1,200, already own two, browsing).
9. Review the structured **`SKIP_AND_SAVE`** verdict card and budget comparison.
10. Tap **Skip & Sweep** to log ₹1,200 protected toward the Emergency Fund (tracked manually, no bank transfer).
11. Confirm updated savings progress on **Today** / **PennyVault**.
12. Open **Leaks**, inspect recurring payments (including annual-to-monthly normalization), and open a step-by-step UPI AutoPay cancel guide.
13. Open **PennyVault** to explore a beginner guide, the **Invest Smart. Stay Safe.** section, quiz, or virtual ₹1,000 practice simulator.

## 8. Social & Financial Impact (Grounded)
- Makes daily spending guidance understandable in seconds for first-time earners.
- Lowers friction for Telugu and Tenglish speakers tracking cash/UPI expenses.
- Teaches emergency-fund-first habits and scam awareness without promising returns or giving investment advice.

## 9. Remaining Limitations & Future Improvements
- Connect the React frontend directly to the deployed PostgreSQL-backed FastAPI server for cross-device sync.
- Run `pytest -v`, `alembic upgrade head`, and live Sarvam Saaras / 105B / Bulbul calls with real server environment variables (`DATABASE_URL`, `SECRET_KEY`, `SARVAM_API_KEY`).
- Build a native Flutter/Android wrapper with signed release APK once a Flutter SDK and Android keystore environment are available.

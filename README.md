# Waste2Wealth AI
**AI-Powered Industrial Waste Intelligence & Circular Economy Network**

> *Turning Industrial Waste Into Valuable Resources.*

Software-only enterprise circular economy ecosystem connecting industrial waste sellers, raw-material buyers, and recycling processors through explainable AI, graph-based industrial symbiosis, deterministic profitability modeling, and transaction-linked impact reporting.

---

## Architecture Overview

- **Backend (`backend/`)**: Python **FastAPI** + **SQLite** (normalized relational schema with foreign keys, indexes, and audit logs) + **NetworkX** (with built-in graph fallback) + **Google Gemini API** (optional via `GEMINI_API_KEY`, with transparent rule-based baseline fallback).
- **Frontend (`frontend/`)**: **React 18** + **TypeScript** + **Vite** + **Tailwind CSS** + **Recharts** + **Lucide Icons**.
- **Security**: PBKDF2-SHA256 password hashing, HMAC-SHA256 signed bearer tokens, backend Role-Based Access Control (`seller`, `buyer`, `recycler`, `admin`), organization-level scoping, and anomaly flagging for human review.

---

## Implemented Modules

| # | Module | Location |
|---|--------|----------|
| 1 | AI Industrial Waste Classification (photo + metadata, uncertainty questions) | `backend/ai_engine.py`, `MarketplacePage.tsx` |
| 2 | Intelligent Buyer–Seller Matching (weighted explainable score) | `backend/ai_engine.py`, `MarketplacePage.tsx` |
| 3 | Indicative Waste Price Estimation (clearly separated from live quotes) | `backend/ai_engine.py`, `MarketplacePage.tsx` |
| 4 | AI Industrial Symbiosis Network (interactive SVG + NetworkX) | `backend/symbiosis.py`, `SymbiosisPage.tsx` |
| 5 | AI Waste Transformation Discovery (curated DB validation) | `backend/ai_engine.py`, `TransformationsPage.tsx` |
| 6 | Deterministic Circular Profitability Simulator (Options A–E) | `backend/simulator.py`, `SimulatorPage.tsx` |
| 7 | AI Waste-to-Demand Reverse Matching (combined supply gap analysis) | `backend/ai_engine.py`, `ReverseMatchingPage.tsx` |
| 8 | Material Quality & Trust Tiers (`Seller Declared` → `Laboratory Verified`) | `backend/database.py`, `QRPassportModal.tsx` |
| 9 | Circular Economy Opportunity Finder (supply–demand corridors) | `backend/ai_engine.py`, `DashboardPage.tsx` |
| 10 | Collaborative Waste Pooling | `backend/main.py`, `PoolsPage.tsx` |
| 11 | AI Contract & Negotiation Draft Assistant (non-binding drafts) | `backend/ai_engine.py`, `MarketplacePage.tsx`, `TransactionsPage.tsx` |
| 12 | Circular Impact Proof & Sustainability Leaderboard (PDF/Print ready) | `backend/main.py`, `ImpactPage.tsx` |
| + | Digital Waste Passport with deterministic QR SVG | `QRPassportModal.tsx` |
| + | Platform-Grounded AI Waste Assistant Chatbot | `AIAssistant.tsx` |
| + | Administrator Control Center & Audit Logs | `AdminPage.tsx` |
| + | 10-Step Guided Hackathon Demonstration Mode | `App.tsx`, `LandingPage.tsx` |

---

## Quick Start

### Option A: One-Click Windows Launcher
Double-click `start.bat` (installs dependencies and starts both servers).

### Option B: Manual Startup

1. **Backend (Terminal 1)**:
   ```bash
   cd backend
   pip install -r requirements.txt
   uvicorn main:app --reload --port 8000
   ```
   API docs will be available at `http://localhost:8000/docs`.

2. **Frontend (Terminal 2)**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`.

3. **Optional Gemini AI Integration**:
   Copy `.env.example` to `.env` and set `GEMINI_API_KEY`. Without a key, the platform automatically runs with transparent, deterministic rule-based baselines.

---

## Clearly Labelled Demonstration Accounts `[DEMO]`

| Role | Email | Password |
|------|-------|----------|
| Industrial Seller | `seller@demo.w2w.ai` | `DemoPass123!` |
| Industrial Buyer | `buyer@demo.w2w.ai` | `DemoPass123!` |
| Recycler / Processor | `recycler@demo.w2w.ai` | `DemoPass123!` |
| Platform Admin | `admin@demo.w2w.ai` | `AdminPass123!` |

All seeded organizations, listings, offers, and exchanges are explicitly tagged `[DEMO]` and can be reset at any time from the **Admin Center**.

---

## Verification Status

Because shell execution (`powershell`) was unavailable in the generation environment, dependency installation, live server startup, and automated runtime tests were **not executed here**. Run the two startup commands above locally to install packages, verify TypeScript/Vite compilation, and exercise the full end-to-end 10-step demo.

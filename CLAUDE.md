# Project: Offline-Capable Web-Based Poultry Farm Management Information System

Final Year Project (BIT304), two students. Partner farm: Beneng Bahagia Poultry Farm,
Getakan, Klungkung, Bali. About 20,000 laying hens in 4 chicken houses. Signal at the
chicken houses is weak or absent, so data entry MUST work offline.

## Users and roles
- Owner: full access (users, houses, flocks, schedules, sales, dashboard, reports, AI).
- Owner registers the farm (UC1) and creates workers' accounts; workers never self-register.
- Farm Worker: daily flock and symptom data, notebook photos, voice notes and biosecurity
  activities, on a low-cost Android phone, often offline.
- Veterinarian: NOT a system user. Domain expert only. Receives health observations from
  the owner as a PDF (WhatsApp or email).

## Use cases (interim presentation, ADR 0004, full detail in docs/prd.md)
Member A (data & detection): UC1 Register Account, UC3 Manage Farm, UC4 Manage Daily Flock
& Symptom Data, UC5 Digitise Notebook Photo (Gemini), UC7 Create Detection Model (AI),
UC8 Detect Production Anomaly (AI), UC14 Manage Feed Stock & Batches in a Farm.
Member B (health & follow-up): UC2 Login, UC6 Record Voice Notes (Gemini), UC9 Rank
Probable Diseases (AI), UC10 Manage Health Alerts & Follow-up, UC11 Ask Farm Assistant
(Gemini), UC12 View Dashboard, UC13 Record Flock Biosecurity Activity.
External: Weather API (day's weather, when online).
- Offline: UC2 (after first login), UC4, UC8, UC9, UC13, and capture for UC5/UC6.
- Gemini (internet only, backend only): UC5, UC6, UC11.
- Our own AI, runs offline: UC7 trains on the server and exports a small JSON model;
  UC8 and UC9 run on the phone and on the server.
- Earlier work maps as: health observations -> UC4 symptoms + UC10; treatments and
  withdrawal -> UC10; vaccinations -> UC13; feed purchases -> UC14 batches; egg tray photos
  -> optional UC4 attachment; egg stock and sales kept outside the 14 use cases.

## Decisions kept from earlier iterations
- Eggs are sorted at the farm; daily records have good, cracked, dirty and rejected eggs.
- Egg sales in kg and price per kg; eggs from a house in a withdrawal period are withheld
  and cannot be sold (ADR 0003).
- One feed stock per farm, low-stock warning under 7 days; becomes batches in UC14.
- Health reports go to the veterinarian as a PDF via WhatsApp or email (ADR 0002).

## Tech stack (do not change without asking)
- Frontend: React + TypeScript + Vite, installable PWA (vite-plugin-pwa / Workbox),
  React Router, Dexie.js on IndexedDB for offline storage.
- Backend: Python, FastAPI, SQLAlchemy 2.x + Alembic, Pydantic v2, JWT auth,
  passwords hashed with bcrypt or argon2.
- Database: PostgreSQL. Docker Compose for local development.
- Gemini API via the `google-genai` Python SDK (backend only); model from GEMINI_MODEL.
- Weather: Open-Meteo by default (no key). ML for UC7: pandas + scikit-learn in backend/ml.
- Tests: Pytest (backend), Vitest + React Testing Library (frontend),
  Playwright (end-to-end, including offline mode).
- Use current stable versions. Check official docs before using an API you are unsure about.

## Repository layout
- /frontend  React PWA
- /backend   FastAPI app, Alembic migrations, tests
- /docs      decisions (ADR), API notes, test reports
- docker-compose.yml, README.md

## Rules
- UI text in Bahasa Indonesia. Code, comments, commits and docs in English.
- Responsive UI (docs/prd.md section 7, Redesign V2): full-width desktop glassmorphism app
  (>= 1280 px floating glass sidebar + topbar, 1024-1279 px compact sidebar, 768-1023 px
  tablet drawer, < 768 px phone-first single column with floating glass bottom bar and
  min 48 px touch targets; >= 40 px on desktop; numeric keyboard for numbers). Green-only
  brand palette via CSS tokens in `frontend/src/styles/tokens.css`, bundled Plus Jakarta
  Sans + Lucide icons (no CDN, offline-ready), base text 18 px, words + icons together,
  everyday Indonesian, AA >= 4.5:1 contrast on blended glass, blur restricted to shell/hero/
  stat/modal surfaces (never repeated list/table rows), shared UI primitives only.
- Every record created on a device has a client-generated UUID, so syncing twice never
  creates duplicates (idempotent sync).
- Never lose a record: if sync fails, it stays in the queue and retries.
- Key indicators:
  - HDP (hen-day production) = eggs / live birds that day x 100
  - FCR = kg feed / kg eggs (default average egg weight 62 g, configurable)
  - Mortality rate = dead birds / bird count at start of period x 100
- Business dates use the farm time zone Asia/Makassar (WITA, UTC+8): "today", the
  no-future-date rule and the "edit today or yesterday" rule are all based on WITA.
- Workers may only enter or edit the record for today or yesterday, judged by when the
  record was saved on the phone (so a late sync does not reject it).
- Sync conflicts (one record edited on two devices, or two records for the same house and
  day) are resolved first by the worker on their own phone. Only conflicts still open
  after the edit window (today/yesterday) go to the owner. The losing copy is always kept.
  See docs/decisions/0001-sync-conflict-resolution.md.
- Every table with farm data has `farm_id`; every endpoint checks role AND farm.
- Gemini and weather keys live only in backend environment variables, never in the
  frontend or in git. Gemini is used only for UC5, UC6 and UC11, and only when online.
- AI safety (ADR 0004): UC9 ranks possible causes to discuss with the veterinarian; it is
  never called a diagnosis, never gives treatment or dosage, always shows "Ini bukan
  diagnosis. Hubungi dokter hewan.", and uses a vet-approved knowledge base. UC11 never
  diagnoses and refers health questions to the veterinarian. Values extracted by Gemini
  (UC5, UC6) are never saved without the worker's confirmation.
- Keep it simple: this is a 2-person student project. Prefer clear code over clever code.
- Before large changes: show a short plan and wait for approval.
- After each task: run the tests and report what passed, what failed and what is untested.
- Do not invent requirements. If something is unclear, ask.

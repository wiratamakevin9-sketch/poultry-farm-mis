# Prompts for Google Antigravity

How to use:
1. Do the manual steps in `docs/setup-manual.md` first (at least 1–4, 12).
2. Open the project folder in Antigravity. It reads `AGENTS.md` automatically.
3. Start a **new conversation for each phase**, paste the **start prompt** first, then the
   phase prompt. Approve the plan only when it matches the PRD.
4. After each phase: check the test results yourself, then commit and push.

Phases follow the release plan in `docs/prd.md` section 12 (Phase U, the UI redesign, goes before Phase 1). Member A = data & detection,
Member B = health & follow-up; phases of different members can run in parallel only after
phase 1 (it changes the data model for everyone).

---

## Start prompt (paste at the start of every conversation)

```text
You are working on an existing, tested project: an offline-capable web-based Poultry Farm
MIS (FastAPI + PostgreSQL backend, React + TypeScript + Vite PWA with Dexie/IndexedDB).

Before anything else, read AGENTS.md, CLAUDE.md, docs/prd.md and docs/decisions/
(ADR 0001-0004). Then look at the code that the phase below touches. Do not rewrite
working parts: extend them and keep their tests passing.

Rules for this conversation:
- First tell me in a few lines what you understood and which files you will change.
- Then give a short plan (data model, endpoints, screens, tests) and WAIT for my approval.
- Build in small steps. After each step run: backend `cd backend && uv run pytest`,
  frontend `cd frontend && npm test`, and at the end `npm run test:e2e` (Docker must run
  the database: `docker compose up -d db`). Report what passed, what failed, what is
  untested. Never claim a test passed without running it.
- Alembic migrations for every database change; test upgrade and downgrade.
- UI text in Bahasa Indonesia; code, comments and docs in English.
- Offline first, client UUIDs, idempotent sync, nothing lost when sync fails.
- Every query and endpoint limited to the user's farm (farm_id) and role.
- Secrets only from environment variables (backend/.env). Never print or commit them.
- If something is unclear or not in the PRD, ask me instead of inventing it.
- End with a summary I can paste into the iteration report.
```

---

## Phase 0: check the gap analysis (no code)

```text
Phase 0. Do not change code.
Compare docs/prd.md section 4 (current state and gaps) with the actual code. For each of
UC1-UC14 tell me: what exists (files, endpoints, screens, tests), what is missing, and any
place where the PRD and the code disagree. Then list the risks you see for phases 1-8.
```

## Phase U: modern, simple UI redesign (all screens) · Member B

Do this after Phase 0 and before Phase 1, so later phases build on the new components.
Attach the use case diagram image to the conversation as well.

```text
Phase U: redesign the whole user interface (docs/prd.md section 7).

Audience: adults (about 30-65) with little technical experience (bapak-bapak, ibu-ibu)
and teenagers, outdoors on cheap Android phones. The look must be modern but very simple.
Do NOT change behaviour, data rules, sync or offline logic; only look, wording,
navigation and layout. Keep every existing test passing (update selectors only where the
markup changed).

Step 1, before any code changes: save screenshots of the current screens at 360, 768 and
1280 px in docs/ui/before/ (use the built-in browser; docker compose up --build).
Step 2: propose the design system and wait for my approval: tokens in one CSS file
(colours with brand green #15803d, spacing, radius, font sizes: base 18 px), one bundled
font and one bundled icon set (no CDN, it must work offline), and the component list from
section 7.5 (Button, Card, Field, NumberInput, Badge/StatusChip, Banner, BottomNav,
SideNav, TopBar, Stepper, EmptyState, ConfirmSheet, Toast, Skeleton, PageHeader).
Step 3: build the components, then redesign THREE screens first: worker home, the daily
record as a 3-step flow with a summary and a big success screen, and the owner dashboard.
Take screenshots at 360, 768 and 1280 px and WAIT for my approval.
Step 4: roll out to every other screen in this order: login, worker (health report,
conflicts, today panel, photos), owner (records, health inbox, schedule, stock, sales,
farm, users, more menu). Navigation as in section 7.3: bottom tab bar for the worker (4
tabs) and owner (5 tabs) on phones, side navigation from 768 px.
Step 5: add the text size setting (Normal, Besar, Sangat besar) in the profile menu.
Step 6: tests. Keep all existing suites green. Add Playwright checks: touch targets at
least 48 px on worker screens at 360 px, no horizontal scroll at 360/768/1280 px, axe-core
shows no serious or critical violation, fonts and icons load offline. Save after
screenshots in docs/ui/after/.
Step 7: write docs/ui/usability-script.md with the five tasks from section 7.8 so I can
try it with three real people.

Rules: Bahasa Indonesia, everyday words, no English jargon in the UI; words and icons
together; never colour alone; a friendly sentence and one action in empty and error
states; respect prefers-reduced-motion. No page styles its own buttons or inputs.
End with a summary I can paste into the report, and list anything you could not verify.
```

---

## Phase 1: multi-farm and registration (UC1, UC3) · Member A

```text
Phase 1: UC1 Register Account and UC3 Manage Farm (docs/prd.md).

Build:
1. A `farms` table: name, address, latitude, longitude, egg_weight_g (62), eggs_per_tray
   (30), feed_low_days (7), timezone (Asia/Makassar), created_at.
2. `farm_id` on users and on every table with farm data (houses, flocks, daily records,
   photos, health observations, conflicts, vaccinations, treatments, stock, sales, buyers,
   feed purchases, ...). A migration creates one farm for the existing data and fills
   farm_id, then makes it NOT NULL. Unique constraints that were global become per farm
   (e.g. house name, buyer name). Usernames stay globally unique.
3. Every endpoint and the sync pull/push only see the current user's farm. Add tests that
   a user of farm A cannot read or change anything of farm B (records, photos, PDFs,
   reports, sync pull).
4. Settings that were global (egg weight, eggs per tray, feed low days) are read from the
   farm; environment values become defaults for new farms.
5. UC1: POST /api/auth/register (owner name, username, password >= 8, farm name) creates
   the farm and the OWNER and logs in. Disabled unless REGISTRATION_ENABLED=true (403
   with an Indonesian message). Workers are still created by the owner.
6. UC3 screen "Atur peternakan" for the owner: farm profile including latitude/longitude,
   plus the existing houses/flocks and users pages.
7. Registration page linked from the login page only when registration is enabled
   (the frontend asks GET /api/auth/config).
Tests: registration, disabled registration, farm isolation everywhere, migration of
existing data, settings per farm. Update README (registration, REGISTRATION_ENABLED).
```

## Phase 2: feed batches and weather on daily records (UC14, UC4) · Member A

```text
Phase 2: UC14 Manage Feed Stock & Batches, and UC4 additions (docs/prd.md).

Build:
1. Turn feed purchases into feed batches: feed type, supplier, batch/lot number, received
   date, quantity kg, price (optional), expiry (optional). Migrate existing purchases to
   batches. Stock per batch = received - used - adjustments; total stock and the 7-day
   low-stock warning stay.
2. Daily records get an optional feed_batch_id. The phone receives batches with stock > 0
   in the pull and shows a "Batch pakan" select in the daily form (works offline, defaults
   to the oldest batch with stock - FIFO). Feed used is taken from that batch; without a
   batch, from the oldest batch.
3. Weather: a `daily_weather` table per farm and date (max/min temperature, humidity,
   rain). A backend service fetches it from Open-Meteo (no key) using the farm's latitude
   and longitude, when a daily record for that date arrives and once a day; failures are
   retried later and never block sync. The owner's records table and the daily form (when
   available) show the day's weather.
4. Owner screens: batch list with stock, add batch, weighing per batch.
Tests: FIFO, batch chosen offline and synced, stock per batch, migration of purchases,
weather fetch with the HTTP call mocked (no real network in tests), weather failure does
not affect sync.
```

## Phase 3: biosecurity activities (UC13) · Member B

```text
Phase 3: UC13 Record Flock Biosecurity Activity (docs/prd.md).

Build:
1. `biosecurity_activities`: client UUID, farm, house (or whole farm), activity type
   (CLEANING, DISINFECTION, FOOTBATH_CHANGE, PEST_CONTROL, VISITOR_ENTRY, VEHICLE_ENTRY,
   DEAD_BIRD_DISPOSAL, VACCINATION, OTHER), date/time, product used, notes, optional photo,
   created_by. Recorded offline by workers and the owner through the same sync pattern
   (outbox, idempotent push, pull).
2. Vaccinations stay as they are (schedules + worker confirmation) but appear in the same
   "Biosekuriti" history; a confirmed vaccination is shown as a VACCINATION activity.
   Do not break the existing vaccination tests.
3. Worker screen: "Catat biosekuriti" from the home page; list of recent activities with
   sync status. Owner screen: history per house with filters, and "last disinfection N
   days ago" per house.
Tests: offline create and sync, idempotency, farm isolation, owner history, e2e offline.
```

## Phase 4: notebook photo and voice notes with Gemini (UC5 Member A, UC6 Member B)

```text
Phase 4: UC5 Digitise Notebook Photo and UC6 Record Voice Notes (docs/prd.md).

Gemini rules: use the official Python SDK `google-genai`, only in the backend, with
GEMINI_API_KEY and GEMINI_MODEL from the environment (check the current SDK docs before
using an API you are unsure about). Ask Gemini for JSON with a response schema. Timeouts
and quota errors keep the item queued for a later retry. If GEMINI_API_KEY is empty, the
endpoints answer 503 "Fitur belum diaktifkan" and the UI explains it. Tests never call
the real API: mock the client.

UC5:
1. The worker takes a photo of a notebook page (offline; reuse the photo queue).
2. When online, the backend sends it to Gemini and returns draft records (date, house,
   eggs good/cracked/dirty/rejected, feed kg, dead, culled, notes) with a per-field
   confidence; unreadable fields are null.
3. The phone shows a review screen per draft with each field pre-filled and highlighted;
   the worker corrects and saves, which creates a normal daily record (same validation,
   same sync, same edit window). Nothing is saved without confirmation.
4. Evaluation script backend/ml/eval_notebook.py over the 30-photo test set
   (photos + correct values in a CSV) reporting field accuracy.

UC6:
1. Record a voice note of up to 2 minutes with MediaRecorder (offline; store the audio
   blob in IndexedDB; upload queue like photos). Microphone permission needs HTTPS or
   localhost; show a clear message when it is missing.
2. When online, the backend sends the audio to Gemini: Indonesian transcript + extracted
   numbers (eggs, feed, dead, culled) and symptoms from the existing symptom codes.
3. The worker sees the transcript and the proposed values and chooses to apply them to
   the daily record or a symptom report, then confirms. The transcript is kept as a note.
4. Evaluation script backend/ml/eval_voice.py over the 30 voice-note test set.
Tests: queueing offline, mocked Gemini responses (good, partial, error, timeout),
confirmation required, nothing saved automatically, farm isolation.
```

## Phase 5: detection model and offline anomaly detection (UC7, UC8) · Member A

```text
Phase 5: UC7 Create Detection Model and UC8 Detect Production Anomaly (docs/prd.md).
No Gemini in this phase.

UC7:
1. backend/ml/ with a training pipeline (pandas, scikit-learn) that builds, per flock, the
   expected HDP, feed per bird and mortality (rolling statistics adjusted for flock age,
   with the day's weather as an extra feature where available) and an anomaly score.
   Compare at least two methods (robust z-score baseline vs Isolation Forest) on a
   vet-labelled test set: recall, false alarms per flock-month. Targets: recall >= 80 %,
   <= 2 false alarms per flock-month.
2. Export the chosen model per farm as a small JSON file (< 100 KB) with a version and
   training date: GET /api/models/anomaly/latest. Retrain on demand by the owner, nightly,
   and when new outcome labels arrive (phase 6).
3. A reproducible notebook or script and a metrics file in docs/ (model-evaluation.md).

UC8:
1. A TypeScript evaluator on the phone uses the downloaded JSON model after each saved
   daily record, offline, and shows an alert on the house card. Without a model, the
   fallback rules from the PRD apply (thresholds configurable per farm).
2. The server runs the same model after sync and stores alerts (severity, house, what
   changed, values, model version); the phone's alert and the server's alert for the same
   record are one alert (deduplicated by record id).
3. Tests: the TypeScript and Python evaluators give the same result on shared test
   vectors (a JSON fixture used by both test suites); offline e2e: save a record with a
   big HDP drop offline and see the alert without network.
```

## Phase 6: probable-cause ranking, alerts and follow-up (UC9, UC10) · Member B

```text
Phase 6: UC9 Rank Probable Diseases and UC10 Manage Health Alerts & Follow-up
(docs/prd.md, ADR 0004). No Gemini in this phase.

Safety (must be visible in code, UI, PDF and tests):
- UC9 output is "kemungkinan penyebab untuk dibahas dengan dokter hewan", never a
  diagnosis; never a treatment or dosage; every screen and PDF shows "Ini bukan diagnosis.
  Hubungi dokter hewan."; sudden high mortality always says "Hubungi dokter hewan
  sekarang".

UC9:
1. A knowledge-base file backend/ml/conditions.json: conditions (including non-disease
   causes such as heat stress, feed or water problems, lighting, post-vaccination stress)
   with weighted signs: symptom codes, production pattern (HDP drop, feed drop, mortality
   spike), weather (heat), biosecurity gaps. Header: source, reviewed_by (veterinarian),
   reviewed_on. Leave reviewed_by empty for me to fill in after the vet's review.
2. A scoring function (same logic in Python and TypeScript, shared test vectors) that
   ranks the top 3-5 causes for an alert + the latest symptom reports of that house, with
   matched signs and a relative score. Runs offline on the phone and on the server.
3. Evaluation on past vet-labelled cases: top-3 accuracy, in docs/model-evaluation.md.

UC10:
1. One alerts inbox for the owner: anomaly alerts (UC8) with their ranked causes (UC9)
   and the existing health observations; statuses New -> Seen -> Forwarded -> Closed.
2. Follow-up actions (what, who, when) and an outcome confirmed by the vet (cause from the
   knowledge base, "other", or false alarm). Outcomes become labels that trigger UC7
   retraining.
3. The existing PDF to the vet includes the alert, values and ranked causes with the
   disclaimer. Treatments and withdrawal periods (existing) are linked from the alert.
4. The worker sees the status and the vet's advice (existing pattern).
Tests: scoring vectors, disclaimer present on every response and in the PDF, no dosage
text, outcome labels stored and retraining triggered, farm isolation, e2e offline.
```

## Phase 7: farm assistant and dashboard (UC11, UC12) · Member B

```text
Phase 7: UC11 Ask Farm Assistant (Gemini) and UC12 View Dashboard additions (docs/prd.md).

UC11:
1. POST /api/assistant/ask (owner only, online). The backend picks the relevant records
   for the question (houses, date range, daily records, weekly indicators, alerts, ranked
   causes, treatments and withdrawal, biosecurity, feed batches, weather), builds a prompt
   with the question, those records (with ids) and safety rules, and calls Gemini
   (google-genai, GEMINI_MODEL).
2. The answer cites the records used (ids shown as links in the UI). Health questions
   always recommend contacting the veterinarian; the assistant never diagnoses or gives
   dosages, even if asked.
3. Log question, records used, answer, latency and model for evaluation; a 30-question
   test set with expected answers and a script that runs it and stores the results.
4. Offline: the page says the assistant needs internet.
UC12:
1. Add to the dashboard: open alerts and withdrawal periods panel, this week's weather,
   anomaly model version and training date.
Tests with a mocked Gemini client: citations present, refusal to diagnose, empty-key
behaviour, farm isolation of retrieved records.
```

## Phase 8: deployment and evaluation (Member A + B)

```text
Phase 8: deployment and evaluation.
1. Production setup: docker-compose.prod.yml with the frontend production build behind
   Caddy (automatic HTTPS), backend and PostgreSQL; no dev seed; secrets only from
   backend/.env on the server; daily backups of the database and the photo volume, and a
   restore test. Document every step in docs/deployment.md.
2. User acceptance test scripts for owner and workers covering UC1-UC14, with success
   criteria; a SUS questionnaire in Bahasa Indonesia; a user manual in Bahasa Indonesia
   for workers and the owner (with screenshots).
3. Run the full test suites, the AI evaluations (UC5, UC6, UC7/8, UC9, UC11) and write
   docs/final-report.md against the success measures in docs/prd.md section 1.
```

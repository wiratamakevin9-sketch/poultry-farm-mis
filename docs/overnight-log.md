# Overnight Run Log

Started: 2026-12-10 00:43 WITA (`before-overnight` baseline on `main`).

## Environment & Baseline Check
- Tools verified: Docker 29.10.1 (daemon running, `poultry-farm-mis-db-1` up), Node v24.11.0, npm 11.18.0, Python 3.14.0, `uv` 0.13.13 (installed to `C:\Users\LENOVO\.local\bin`), Playwright Chromium installed.
- Baseline test suites (before any code changes):
  - Backend (`uv run pytest`): **157 passed, 0 failed, 0 skipped** (62.92s)
  - Frontend (`npm test`): **81 passed, 0 failed, 0 skipped** (15 test files, 9.05s)
  - E2E (`npm run test:e2e`): **9 passed, 0 failed, 0 skipped** (26.6s; main page ready in 318 ms under 4x CPU slowdown)

### Phase 0 Completion
- Completed: 2026-12-10 00:47 WITA. Zero code changes. Tagged `phase-0-done`.

---

## Phase 0: Gap Analysis (No Code Changes)

### Use Case Diagram vs PRD Section 4 Check
Verified attached image (`System functionality: 14 use cases`, BIT304 Interim Presentation slide 10) against `docs/prd.md` section 4:
- **Exact match.** Member A (7 use cases: UC1, UC3, UC4, UC5, UC7, UC8, UC14) and Member B (7 use cases: UC2, UC6, UC9, UC10, UC11, UC12, UC13), external Weather API feeding UC4, `<<extend>>` relationships from UC5 & UC6 to UC4, UC13 & UC14 feeding UC4, UC4 -> UC7 -> UC8 -> UC9 -> UC10 -> UC11 & UC12, and feedback loop UC10 -> UC7 all match `docs/prd.md` section 4 without disagreement.

### Per-Use-Case Gap Analysis (UC1–UC14)

| UC | Name | What Exists (Files, Endpoints, Screens, Tests) | What Is Missing | PRD vs Code Disagreements |
|---|---|---|---|---|
| **UC1** | Register Account | `backend/app/routers/users.py` (`POST /api/users` owner creates users), `backend/app/security.py` (argon2), `frontend/src/pages/owner/UsersPage.tsx`, `backend/tests/test_owner_management.py`. | `POST /api/auth/register`, `GET /api/auth/config`, `REGISTRATION_ENABLED` setting, registration screen linked from LoginPage, farm creation on signup. | None (not started). |
| **UC2** | Login | `backend/app/routers/auth.py` (`POST /api/auth/login`, `/refresh`, `/me`), `backend/app/deps.py`, `backend/app/security.py`, `frontend/src/pages/LoginPage.tsx`, `frontend/src/auth/`, `backend/tests/test_auth.py`. | `farm_id` scoping on user, JWT/session, and all downstream endpoints; `farm_name` in user/session payload so header isn't hardcoded to `"Beneng Bahagia"`. | `Layout.tsx` and `health_pdf.py` hardcode `"Beneng Bahagia"` instead of reading farm name. |
| **UC3** | Manage Farm | `backend/app/routers/houses.py` (`/api/houses`), `flocks.py` (`/api/flocks`), `users.py` (`/api/users`), `backend/app/config.py` (global settings), `frontend/src/pages/owner/HousesPage.tsx`, `UsersPage.tsx`, `backend/tests/test_owner_management.py`. | `farms` table, `farm_id` FK + scoping across every farm table and router, farm profile endpoints (`GET/PATCH /api/farm`), per-farm settings (`egg_weight_g`, `eggs_per_tray`, `feed_low_days`, `latitude`, `longitude`, `address`, `timezone`), `"Atur peternakan"` UI screen. | Unique constraints on `chicken_houses.name` and `buyers.name` are currently global instead of per-farm. |
| **UC4** | Manage Daily Flock & Symptom Data | `backend/app/models.py` (`DailyRecord`, `SyncConflict`, `Photo`, `HealthObservation`), `backend/app/routers/sync.py`, `records.py`, `conflicts.py`, `photos.py`, `health.py`, `backend/app/validation.py`, `frontend/src/pages/worker/RecordForm.tsx`, `TrayPhotos.tsx`, `HealthForm.tsx`, `ConflictsPage.tsx`, `frontend/src/db/`, `frontend/src/sync/`, `test_sync.py`, `test_conflicts.py`, `test_validation.py`, `test_photos.py`, `test_health_observations.py`, `RecordForm.test.tsx`, `HealthForm.test.tsx`, `offline-sync.spec.ts`, `photos-health.spec.ts`. | `feed_batch_id` on `DailyRecord` and offline batch selection (UC14), `daily_weather` fetch from Open-Meteo and display on daily form / owner records table, 3-step wizard UI redesign (PRD §7.4). | Comments in `models.py` / `health.py` still use old numbering ("UC13" for tray photos, "UC14" for health observations), matching ADR 0004 mapping note. |
| **UC5** | Digitise Notebook Photo | Generic photo queue in `frontend/src/db/photos.ts`, `frontend/src/sync/photos.ts`, `backend/app/routers/photos.py`. | `PhotoKind.NOTEBOOK`, `notebook_drafts` table, Gemini extraction service (`google-genai`), endpoints to upload/read/confirm notebook drafts, offline queue + review/confirmation screen, `backend/ml/eval_notebook.py`. | None (not started). |
| **UC6** | Record Voice Notes | None. | `voice_notes` table, MediaRecorder offline recording UI + IndexedDB audio blob store + upload queue, Gemini transcription/extraction service, review/apply screen (to daily record or symptom report), `backend/ml/eval_voice.py`. | None (not started). |
| **UC7** | Create Detection Model | Weekly indicator calculations in `backend/app/reports.py`, `backend/tests/test_reports.py`. | `anomaly_models` table, `backend/ml/` pipeline (`pandas`, `scikit-learn`, synthetic generator `backend/ml/synthetic.py`, comparison of robust z-score vs Isolation Forest), JSON model export (< 100 KB), `GET /api/models/anomaly/latest`, on-demand retrain endpoint, `docs/model-evaluation.md`. | None (not started). |
| **UC8** | Detect Production Anomaly | None. | `alerts` table, shared Python + TypeScript anomaly evaluator with fallback rules and shared JSON test vectors, offline evaluation on save + alert display on worker house card, server evaluation on sync + deduplication by `record_id`, offline e2e test. | None (not started). |
| **UC9** | Rank Probable Diseases | Symptom checklist (`backend/app/symptoms.py`, `frontend/src/lib/symptoms.ts`). | `backend/ml/conditions.json` (draft KB with empty `reviewed_by` and `DRAFT_NOT_VET_REVIEWED`), shared Python + TypeScript ranking scorer with shared test vectors, safeguard banners (`Ini bukan diagnosis. Hubungi dokter hewan.`, `Draf: belum ditinjau dokter hewan`, urgent mortality banner, anti-dosage test), evaluation in `docs/model-evaluation.md`. | `health_pdf.py` disclaimer says `"Laporan ini berisi pengamatan pekerja kandang, bukan diagnosis..."` — PRD §5 UC9 requires exact phrase `"Ini bukan diagnosis. Hubungi dokter hewan."` on every screen and PDF. |
| **UC10** | Manage Health Alerts & Follow-up | `backend/app/routers/health.py`, `treatments.py`, `backend/app/health_pdf.py`, `frontend/src/pages/owner/OwnerHealthPage.tsx`, `OwnerHealthDetail.tsx`, `SchedulePage.tsx`, `TreatmentsSection.tsx`, `frontend/src/pages/worker/HealthList.tsx`, `test_health_observations.py`, `test_treatments.py`. | Unified owner inbox combining UC8 anomaly alerts (with UC9 ranked causes) + worker health observations; `alert_followups` & vet-confirmed outcome labels (`cause` / `other` / `false_alarm`) triggering UC7 retraining; PDF updated with alert values, ranked causes & disclaimers; linking treatments from alerts. | None beyond missing alert/follow-up layer. |
| **UC11** | Ask Farm Assistant | None. | `assistant_logs` table, `POST /api/assistant/ask` (owner only, farm-scoped context retrieval + Gemini with record citations & safety refusal), offline notice & owner chat UI with clickable record citations, 30-question evaluation dataset & runner script. | None (not started). |
| **UC12** | View Dashboard | `backend/app/routers/reports.py`, `backend/app/reports.py`, `frontend/src/pages/owner/DashboardPage.tsx`, `TrendChart.tsx`, `test_reports.py`, `DashboardPage.test.tsx`, `farm-modules.spec.ts`. | Open anomaly alerts & withdrawal periods panel in dashboard, this week's weather summary, anomaly model version & last training date, redesigned layout per PRD §7.4. | None. |
| **UC13** | Record Flock Biosecurity Activity | `backend/app/models.py` (`VaccinationSchedule`), `backend/app/routers/vaccinations.py`, `frontend/src/pages/owner/SchedulePage.tsx`, `frontend/src/pages/worker/TodayPanel.tsx`, `test_vaccinations.py`, `TodayPanel.test.tsx`, `vaccinations.test.ts`. | `biosecurity_activities` table (client UUID, farm, house/whole-farm, 9 activity types, datetime, product, notes, optional photo), offline outbox + sync push/pull, worker `"Catat biosekuriti"` screen & list, owner biosecurity history combining vaccinations + activities with `"disinfeksi terakhir N hari lalu"`. | None. |
| **UC14** | Manage Feed Stock & Batches | `FeedPurchase` model, `backend/app/stock.py`, `backend/app/routers/stock.py`, `frontend/src/pages/owner/FeedSection.tsx`, `StockPage.tsx`, `test_feed.py`, `test_stock.py`. | `feed_batches` table (feed type, supplier, batch/lot number, received date, qty, price, expiry), data migration from `feed_purchases`, per-batch stock & FIFO consumption, `feed_batch_id` on `DailyRecord` + offline batch selector, per-batch weighing/opname UI. | None. |
| **UI (§7)** | UI/UX Redesign | Working React pages with `frontend/src/index.css` (16px base font, 44px links, top-only nav, laptop-style tables). | Design tokens CSS file (18px base font, 28px number inputs, >=48px targets, 56px primary buttons), bundled font + Lucide icons (no CDN), shared component library (§7.5), bottom tab bar (4 worker / 5 owner) + desktop SideNav, 3-step daily record wizard + success screen, text size setting (Normal / Besar / Sangat besar), axe-core + touch-target + offline-asset Playwright tests, before/after screenshots in `docs/ui/`, `docs/ui/usability-script.md`. | Current base font is 16px (`index.css:20`), touch targets min 44px (`offline-sync.spec.ts:166`), nav is top bar only, uses `window.confirm` instead of `ConfirmSheet`, and uses `"Sinkronkan"` instead of everyday `"Kirim data"`. |

### Risks Identified for Phases 1–8
1. **Phase U selector & layout churn:** Redesigning all screens (especially 3-step RecordForm, BottomNav/SideNav, ConfirmSheet replacing `window.confirm`, renaming `"Sinkronkan"` / `"Offline"`) will require careful updates to unit & Playwright selectors while preserving all behavior and keeping 360px / 768px / 1280px free of horizontal overflow.
2. **Phase 1 migration & farm isolation blast radius:** Adding `farm_id` NOT NULL to every table (14+ tables) touches almost every backend query, router, helper (`stock.py`, `reports.py`, `birds.py`, `records.py`, `withdrawal.py`, `health_pdf.py`), and test fixture. Easy to miss a single query without systematic cross-farm tests.
3. **Phase 1–2–3 Dexie schema upgrades:** Worker IndexedDB is at version 4; adding `feed_batches`, `weather`, `biosecurity`, `notebook_drafts`, `voice_notes`, `anomaly_model`, `alerts` across phases requires clean monotonic Dexie versions (v5, v6, v7, ...) without breaking existing stores.
4. **Phase 4 Gemini SDK & MediaRecorder in headless/unit tests:** Need to install `google-genai`, verify current SDK API via `gemini-api-docs` MCP before coding, mock client cleanly in pytest, and mock `MediaRecorder` / `getUserMedia` in Vitest/Playwright.
5. **Phase 5–6 Python/TypeScript parity:** UC8 anomaly detector and UC9 disease ranker must produce identical results in Python and TypeScript; shared JSON fixture vectors in repo tested by both Pytest and Vitest will prevent drift.
6. **Phase 5 ML dependencies (`pandas`, `scikit-learn`) on Python 3.14:** Verify wheels exist for Python 3.14 (or check `uv add` compatibility early in Phase 5).
7. **Phase 6 safety safeguards:** Strict requirement that `conditions.json` has zero dosage words (`dosis`, `mg`, `ml`, `per liter`, `gram per`), `reviewed_by` stays empty, and both disclaimers appear on every screen and PDF.
8. **Git push & Docker runtime:** Verify whether `git push` credentials work non-interactively; ensure Playwright servers shut down cleanly between runs on Windows (ports 8001/4174).

---

## Running Lists

### Decisions without asking
*(Updated as phases progress)*
- **Env:** Installed `uv` 0.13.13 locally (`C:\Users\LENOVO\.local\bin`) and Playwright Chromium so all three test suites (`pytest`, `vitest`, `playwright`) can run natively against Docker PostgreSQL.

### Needs me (User action required after overnight run)
1. Set production `JWT_SECRET` and `GEMINI_API_KEY` + `GEMINI_MODEL` in `backend/.env` (never committed).
2. Set `REGISTRATION_ENABLED` as needed for demos vs production.
3. Enter Beneng Bahagia Poultry Farm's real latitude/longitude (`Atur peternakan`) after Phase 1.
4. Have the farm's veterinarian review `backend/app/symptoms.py` and `backend/ml/conditions.json` (currently `DRAFT_NOT_VET_REVIEWED` with empty `reviewed_by`), then record vet name & date.
5. Inform supervisor about UC9 safeguards change (ADR 0004).
6. Collect real farm records + vet-labelled cases for UC7/UC8/UC9 real evaluation (Phase 5 uses synthetic data).
7. Collect 30 real notebook photos (UC5), 30 voice notes (UC6), and verify 30 assistant questions (UC11) against live Gemini API.
8. Run usability test (`docs/ui/usability-script.md`) with at least 3 real target users and record findings in `docs/ui/usability-notes.md`.
9. Provision Linux VPS + domain and deploy with HTTPS (`docker-compose.prod.yml` + Caddy) for real-phone testing.

### Not verified
*(Updated as phases progress)*
- Real Gemini API calls (mocked overnight per safety rules).
- Real Open-Meteo network calls in automated tests (mocked in tests).
- Real Android phone testing & HTTPS installation (no physical phone/VPS available overnight).
- Usability / SUS testing with real farm workers and owner.

---

## Phase U: Full UI/UX Redesign (PRD §7)
- **Completed:** 2026-12-10 01:06 WITA
- **What was built:**
  - Before screenshots saved in `docs/ui/before/` (`login`, `worker-home`, `daily-record`, `owner-dashboard` at 360, 768, 1280 px).
  - Design system tokens in `frontend/src/styles/tokens.css` (brand green `#15803d`, warm off-white `#f6f7f4`, 16px card radius, 18px base font, 28px number inputs, >=48px targets, 56px primary buttons, WCAG 2.2 AA contrast, `prefers-reduced-motion`).
  - Self-hosted variable font (`@fontsource-variable/plus-jakarta-sans`, precached via Workbox `woff2` glob) and bundled `lucide-react` icons — zero CDN dependencies.
  - Shared UI component library in `frontend/src/components/ui/`: `Button`/`LinkButton`, `Card`, `Field`, `NumberInput`, `Select`, `Badge`/`StatusChip`, `Banner`, `TopBar`, `BottomNav`, `SideNav`, `Stepper`, `EmptyState`, `ConfirmSheet`, `Toast`, `Skeleton`, `PageHeader`, plus updated `PhotoPicker` and `SyncStatus` ("Online" / "Tidak ada sinyal", "Kirim data").
  - Redesigned all screens: Login (with show/hide password), Worker Home (greeting, TodayPanel, action tiles, house cards), 3-step `RecordForm` wizard (Telur → Pakan & air → Ayam + live preview + big success screen "Tersimpan di HP. Akan dikirim saat ada sinyal."), Worker Health/Conflicts/Biosecurity placeholder, Owner Dashboard (Perlu perhatian cards first, 4 KPI tiles with plain Indonesian labels & arrows, charts, table view, CSV/PDF export), Records (cards on phone + collapsible Saring filter, table on >=768px), Health Inbox & Detail, Stock & Sales (with sub-tabs), Schedule & Treatments, Houses & Flocks, Users, Conflicts, More.
  - Navigation: 4-tab worker `BottomNav` (Beranda, Catat, Lapor Ayam, Biosekuriti); 5-tab owner `BottomNav` on phones (Beranda, Catatan, Kesehatan + Baru badge, Stok & Jual, Lainnya) switching to persistent `SideNav` at >=768px.
  - Text size setting (`Normal`, `Besar`, `Sangat besar`) in profile menu (`localStorage` key `poultry.textSize`).
  - After screenshots saved in `docs/ui/after/` (360, 768, 1280 px).
  - Usability test script written in `docs/ui/usability-script.md` (5 tasks per PRD §7.8).
- **Decisions without asking:**
  - Chose `@fontsource-variable/plus-jakarta-sans` + `lucide-react` as the bundled offline font and icon set.
  - Used a responsive `matchMedia('(min-width: 768px)')` switch between `BottomNav` and `SideNav` for the owner so DOM/ARIA landmarks stay unambiguous and lightweight.
  - Added a temporary `/biosekuriti` worker screen showing `TodayPanel` + placeholder until Phase 3 adds full biosecurity recording.
  - Replaced all `window.confirm` dialogs with accessible `ConfirmSheet`.
- **Test results:**
  - Backend (`uv run pytest`): **157 passed, 0 failed, 0 skipped**
  - Frontend (`npm test`): **81 passed, 0 failed, 0 skipped** (15 test files)
  - E2E (`npm run test:e2e`): **12 passed, 0 failed, 0 skipped** (9 existing + 3 new Phase U tests: 360/768/1280 overflow, axe-core 0 serious/critical violations, offline bundled fonts/icons & text size scaling; worker touch targets >= 48px at 360px).

---

## Phase 1: Multi-farm & Registration (UC1, UC3)
- **Completed:** 2026-12-10 01:13 WITA
- **What was built:**
  - `farms` table (`name`, `address`, `latitude`, `longitude`, `egg_weight_g`, `eggs_per_tray`, `feed_low_days`, `timezone`) and `farm_id` NOT NULL + FK + index on all 14 farm tables via reversible Alembic migration `a1b2c3d4e501` (migrates existing single-farm rows into default farm; converts `chicken_houses.name` and `buyers.name` uniques to per-farm composite uniques; keeps `users.username` globally unique).
  - Strict `farm_id` isolation across every backend router, sync push/pull, stock/report helpers, photo files, and PDFs. Per-farm settings read from `Farm` (with env defaults for new farms).
  - UC1: `GET /api/auth/config`, `POST /api/auth/register` (disabled with Indonesian 403 unless `REGISTRATION_ENABLED=true`, password >= 8, argon2 hash, creates farm + OWNER and logs in), `RegisterPage.tsx`, conditional link on `LoginPage.tsx`.
  - UC3: `GET /api/farm`, `PATCH /api/farm`, `FarmSettingsPage.tsx` ("Atur peternakan"), linked in `MorePage.tsx`, dynamic farm name in `TopBar` and PDFs.
  - Updated `README.md` with registration & `REGISTRATION_ENABLED`.
- **Decisions without asking:**
  - Seeded default farm coordinates (`-8.536, 115.402`, Getakan, Klungkung, Bali) for development only; user can adjust exact coordinates in *Atur peternakan*.
- **Test results:**
  - Alembic migration `a1b2c3d4e501`: upgrade, downgrade, and re-upgrade verified.
  - Backend (`uv run pytest`): **163 passed, 0 failed, 0 skipped** (52.43s)
  - Frontend (`npm test`): **82 passed, 0 failed, 0 skipped** (16 test files, 8.81s)
  - E2E (`npm run test:e2e`): **12 passed, 0 failed, 0 skipped** (31.8s)

---

## Phase 2: Feed Batches (UC14) & Weather on Daily Records (UC4)
- **Completed:** 2026-12-10 01:18 WITA
- **What was built:**
  - `feed_batches` table (feed type, supplier, batch/lot code, received date, quantity kg, optional price & expiry), `daily_weather` table per farm & date, and `feed_batch_id` on `daily_records` and `stock_adjustments` via reversible Alembic migration `b2c3d4e5f602` (migrates existing `feed_purchases` rows into `feed_batches`).
  - FIFO feed stock calculation (`feed_batch_stocks`) in `backend/app/stock.py`: records with `feed_batch_id` draw from that batch; records without one draw FIFO from the oldest batch with remaining stock.
  - Endpoints: `GET /api/stock/feed/batches`, `POST /api/stock/feed/batches`, `POST /api/stock/feed/batches/{id}/count` (per-batch weighing), backwards-compatible `/api/stock/feed/purchases`, and `feed_batches` + `weather` returned in `GET /api/sync/pull` and `GET /api/records`.
  - Weather service `backend/app/weather.py` calling Open-Meteo (no API key) when daily records arrive or on pull, cached once per farm/date, gracefully catching errors so sync is never blocked (mocked in tests with zero network calls).
  - Frontend: `RecordForm` defaults to oldest batch with stock (FIFO) offline and displays the day's weather banner; `FeedSection` lists batches with remaining stock, per-batch weighing, and batch creation form; `RecordsPage` displays daily weather.
- **Decisions without asking:**
  - Kept `/api/stock/feed/purchases` backwards-compatible by inserting into `feed_batches` (`feed_type="Pakan layer"`), preserving all existing Iteration 2 feed tests.
  - Stored pulled `feed_batches` and `weather` in Dexie `meta` (same pattern as `treatments_today`) for zero-friction offline availability.
- **Test results:**
  - Alembic migration `b2c3d4e5f602`: upgrade, downgrade, and re-upgrade verified.
  - Backend (`uv run pytest`): **167 passed, 0 failed, 0 skipped** (54.66s)
  - Frontend (`npm test`): **83 passed, 0 failed, 0 skipped** (16 test files, 9.99s)
  - E2E (`npm run test:e2e`): **12 passed, 0 failed, 0 skipped** (33.6s)


### 2026-12-10 01:28 — Phase 3: Biosecurity activities (UC13) — DONE
- Added `biosecurity_activities` table (`BiosecurityType`: 9 types) and extended `photos` for `PhotoKind.BIOSECURITY` (nullable `house_id`, `biosecurity_id`) via reversible Alembic migration `20261210_03_add_biosecurity_activities.py` (`c3d4e5f6a703`). Verified full upgrade/downgrade cycle.
- Backend endpoints (`backend/app/routers/biosecurity.py`): `POST /api/sync/biosecurity` (idempotent offline push), `GET /api/biosecurity` (unified history merging biosecurity activities + confirmed vaccinations + per-house `days_since_disinfection`), `POST /api/biosecurity`, extended `/api/photos/{id}` and `/api/sync/pull`.
- Frontend offline support: Dexie v5 `biosecurity` store + `saveBiosecurity`, `pushBiosecurity`/`mergeBiosecurity` in sync engine, `BiosecurityPage.tsx` (replaces placeholder; offline form with 9 types, location/whole-farm, product, notes, optional photo, sync status), `OwnerBiosecurityPage.tsx` (per-house disinfection status cards, filters, unified history with vaccinations & photos) linked in `App.tsx` and `MorePage.tsx`.
- Tests:
  - Backend (`uv run pytest`): **170 passed, 0 failed, 0 skipped** (57.69s)
  - Frontend (`npm test`): **84 passed, 0 failed, 0 skipped** (9.61s)
  - E2E (`npm run test:e2e`): **13 passed, 0 failed, 0 skipped** (38.7s)


### 2026-12-10 01:36 — Phase 4: Notebook photo (UC5) & Voice notes (UC6) — DONE
- Installed official `google-genai==3.8.0` SDK in `backend/` (backend-only; `block_real_gemini_calls` autouse fixture in `tests/conftest.py` guarantees zero real API calls during automated tests).
- Built `backend/app/gemini_client.py` with structured Pydantic JSON schemas (`NotebookExtractionResult`, `VoiceExtractionResult`), empty-key 503 (`"Fitur belum diaktifkan"`), transient timeout/quota 503 keeping client queues intact, and symptom code whitelisting against `app.symptoms.SYMPTOMS`.
- Added `notebook_drafts` and `voice_notes` tables via reversible Alembic migration `20261210_04_add_notebook_and_voice_notes.py` (`d4e5f6a7b804`), verified upgrade/downgrade.
- Added routers `backend/app/routers/notebook.py` (`PUT /api/notebook/photos/{id}`, `GET /api/notebook/drafts`, `POST /api/notebook/drafts/{id}/confirm`) and `backend/app/routers/voice.py` (`PUT /api/voice-notes/{id}`, `GET /api/voice-notes`, `POST /api/voice-notes/{id}/apply`). Neither endpoint ever auto-saves into `daily_records` or `health_observations`.
- Added offline Dexie v6 stores (`notebookUploads`, `voiceNotes`) + sync queue uploaders (`uploadNotebookQueue`, `uploadVoiceNotes`) + worker screens `NotebookPhotoPage.tsx` (`/buku`) and `VoiceNotePage.tsx` (`/suara`) with prefill confirmation banner in `RecordForm.tsx` and `HealthForm.tsx`, plus quick action tiles on `WorkerHome.tsx`.
- Added evaluation scripts `backend/ml/eval_notebook.py` and `backend/ml/eval_voice.py` (not run against the live API tonight).
- Tests:
  - Backend (`uv run pytest`): **175 passed, 0 failed, 0 skipped** (64.14s)
  - Frontend (`npm test`): **86 passed, 0 failed, 0 skipped** (10.59s)
  - E2E (`npm run test:e2e`): **13 passed, 0 failed, 0 skipped** (37.7s)


### 2026-12-10 01:47 — Phase 5: Detection model (UC7) & Offline anomaly detection (UC8) — DONE
- Installed `pandas==3.1.2` and `scikit-learn==1.9.1` in `backend/`. No Gemini used in this phase.
- Created `backend/ml/synthetic.py` generating clearly labelled SYNTHETIC multi-house layer farm data with injected HDP drops, feed drops, mortality spikes, combined outbreaks, and Bali heat-wave effects.
- Created `backend/ml/train_anomaly.py` comparing **Robust Z-Score (MAD + rolling baseline + weather heat adj.)** vs **Isolation Forest** and wrote `docs/model-evaluation.md` (with every synthetic metric explicitly labelled `"synthetic, not evidence for the PRD targets"` and real CSV schema + CLI command documented). Exported JSON model size: **849 bytes** (< 100 KB limit).
- Implemented identical deterministic evaluators in Python (`backend/app/anomaly.py`) and TypeScript (`frontend/src/lib/anomaly.ts`) verified by both test suites against shared vectors (`backend/ml/anomaly_vectors.json`), including PRD fallback rules when `< 7` days of history exist.
- Added `anomaly_models` and `alerts` tables (unique `farm_id + record_id` deduplication) via reversible Alembic migration `20261210_05_add_anomaly_models_and_alerts.py` (`e5f6a7b8c905`), endpoints `GET /api/models/anomaly/latest`, `POST /api/models/anomaly/retrain` (owner-only), `GET /api/alerts`, and automatic server evaluation on `POST /api/sync/push` + model/alerts delivery in `GET /api/sync/pull`.
- Added Dexie v7 `alerts` store, immediate offline evaluation in `RecordForm.tsx` after saving a daily record, offline alert display on the confirmation screen and `WorkerHome.tsx` house cards, and Playwright E2E `frontend/e2e/anomaly.spec.ts`.
- Tests:
  - Backend (`uv run pytest`): **179 passed, 0 failed, 0 skipped** (82.24s)
  - Frontend (`npm test`): **93 passed, 0 failed, 0 skipped** (11.22s)
  - E2E (`npm run test:e2e`): **14 passed, 0 failed, 0 skipped** (42.2s)


### 2026-12-10 01:55 — Phase 6: Probable-cause ranking (UC9) & Health alerts & follow-up (UC10) — DONE
- Created `backend/ml/conditions.json` (11 disease + non-disease causes: heat stress, feed/water, lighting, post-vaccination stress, ND, IB, AI, Coryza, CRD, Coccidiosis, EDS) with `status: "DRAFT_NOT_VET_REVIEWED"`, `reviewed_by: ""`, `reviewed_on: ""`, and zero treatment/dosage wording (enforced by automated regex test in `test_disease_ranker_and_alerts.py`).
- Implemented identical offline rankers in Python (`backend/app/disease_ranker.py`) and TypeScript (`frontend/src/lib/diseaseRanker.ts`) verified against shared vectors (`backend/ml/ranker_vectors.json`). Appended synthetic top-3 benchmark section (clearly labelled `"synthetic, not evidence for the PRD targets"`) to `docs/model-evaluation.md` via `backend/ml/eval_ranker.py`.
- Extended `alerts` and created `alert_followups` via reversible Alembic migration `20261210_06_extend_alerts_and_followups.py` (`f6a7b8c9d006`), verified full upgrade/downgrade cycle.
- Added UC10 endpoints (`GET /api/conditions`, `GET /api/alerts/{id}`, `PATCH /api/alerts/{id}`, `POST /api/alerts/{id}/followups`, `POST /api/alerts/{id}/outcome` which stores vet-confirmed labels and triggers UC7 `retrain_farm_model`, `GET /api/alerts/{id}/pdf` with alert metrics, ranked causes, `"Ini bukan diagnosis. Hubungi dokter hewan."`, `"Draf: belum ditinjau dokter hewan"`, and `"Hubungi dokter hewan sekarang"` on high mortality).
- Built unified UC10 owner inbox (`OwnerHealthPage.tsx`), full alert detail & follow-up/outcome workflow (`OwnerAlertDetail.tsx`), and offline UC9 display on `RecordForm.tsx` confirmation screen.
- Tests:
  - Backend (`uv run pytest`): **182 passed, 0 failed, 0 skipped** (79.84s)
  - Frontend (`npm test`): **98 passed, 0 failed, 0 skipped** (10.88s)
  - E2E (`npm run test:e2e`): **14 passed, 0 failed, 0 skipped** (42.3s)


### 2026-12-10 02:01 — Phase 7: Farm assistant (UC11) & Dashboard additions (UC12) — DONE
- Added `assistant_logs` table via reversible Alembic migration `20261210_07_add_assistant_logs.py` (`a7b8c9d0e107`), verified upgrade/downgrade.
- Implemented `backend/app/routers/assistant.py` (`POST /api/assistant/ask`, `GET /api/assistant/history`): owner-only, online-only, strictly farm-scoped retrieval (houses, daily records with IDs, alerts with ranked causes, treatments/withdrawal, feed batches, biosecurity, weather), structured citations, mandatory safety prompt + post-guard ensuring health/dosage questions always include `"Ini bukan diagnosis. Hubungi dokter hewan."`, empty-key 503 (`"Fitur belum diaktifkan"`).
- Added 30-question Indonesian evaluation set (`backend/ml/assistant_eval_questions.json`) and runner script (`backend/ml/eval_assistant.py`, not run against the real API tonight).
- Extended UC12 owner dashboard (`backend/app/routers/reports.py` + `frontend/src/pages/owner/DashboardPage.tsx`) with open anomaly alerts & active withdrawal periods in the attention panel, this week's weather summary card, anomaly model version & last training date card with on-demand retrain button, and quick link to `AssistantPage.tsx` (`/pemilik/asisten`).
- Built `frontend/src/pages/owner/AssistantPage.tsx` (offline notice + disabled input when offline, clickable citation badges, safety disclaimer, quick sample questions) and unit tests (`AssistantPage.test.tsx`, `test_assistant_and_dashboard.py`).
- Tests:
  - Backend (`uv run pytest`): **185 passed, 0 failed, 0 skipped** (80.06s)
  - Frontend (`npm test`): **100 passed, 0 failed, 0 skipped** (11.25s)
  - E2E (`npm run test:e2e`): **14 passed, 0 failed, 0 skipped** (42.6s)


### 2026-12-10 02:05 — Phase 8: Production config, backups, UAT, SUS, manual & reports — DONE
- Created `docker-compose.prod.yml` (PostgreSQL 16 + FastAPI without dev seed + Vite PWA frontend behind Caddy automatic HTTPS) and `Caddyfile`.
- Created `scripts/backup.sh` and `scripts/restore.sh` for daily database + photo/voice volume backups and full restore drills.
- Wrote `docs/deployment.md`, `docs/uat-scripts.md` (UC1–UC14 for owner & worker), `docs/sus-questionnaire-id.md` (Bahasa Indonesia SUS form + scoring guide), `docs/user-manual-id.md` (with 10 newly captured browser screenshots in `docs/manual/`), `docs/final-report.md` (strictly real measured numbers + pending real-data/real-device items), and `docs/overnight-report.md`.
- Additional "Decisions without asking" recorded across Phases 3–8:
  - Phase 3: Stored optional biosecurity photos on existing `photos` table with nullable `house_id` so whole-farm biosecurity activities (`house_id=None`) can also attach evidence photos.
  - Phase 4: Stored UC5 notebook uploads on `notebook_drafts` and UC6 voice recordings on `voice_notes` (under `photo_dir/notebook` and `photo_dir/voice`) rather than overloading `photos` parent check constraints; prefilled drafts route into normal UC4 `RecordForm` / `HealthForm` so validation, FIFO batch, sync, and edit window are 100% identical and nothing saves without confirmation.
  - Phase 5: Selected Robust Z-Score (MAD + rolling baseline + weather heat adjustment) as the exported offline JSON model (< 100 KB, measured 849 bytes) while keeping Isolation Forest side-by-side in `backend/ml/train_anomaly.py` for comparison; synthetic metrics explicitly labelled `"synthetic, not evidence for the PRD targets"`.
  - Phase 6: Bundled `backend/ml/conditions.json` directly into frontend TypeScript (`frontend/src/lib/diseaseRanker.ts`) so UC9 works 100% offline immediately; auto-retrain on vet-confirmed outcomes adjusts `z_warn` gently based on confirmed `FALSE_ALARM` count.
  - Phase 7: Added a regex safety post-guard in `backend/app/routers/assistant.py` so health/dosage questions always append `"Ini bukan diagnosis. Hubungi dokter hewan."` even if the LLM omits it.
  - Phase 8: Configured Caddy as reverse proxy in `docker-compose.prod.yml` for zero-config Let's Encrypt HTTPS with `SEED_DEV_DATA=0`.
- Final test verification (all three suites run after Phase 8):
  - Backend (`uv run pytest`): **185 passed, 0 failed, 0 skipped** (79.06s)
  - Frontend (`npm test`): **100 passed, 0 failed, 0 skipped** (11.14s) + `npm run build` clean
  - E2E (`npm run test:e2e`): **14 passed, 0 failed, 0 skipped** (42.1s; main page ready in 397 ms under 4x CPU slowdown)

# Final System Verification & Evaluation Report

Date: 2026-12-10  
System: Offline-Capable Web-Based Poultry Farm Management Information System (Beneng Bahagia Poultry Farm, Getakan, Klungkung, Bali)

This report evaluates all 14 use cases (`UC1`–`UC14`) and non-functional requirements against the success measures defined in `docs/prd.md` Section 1 and Section 2. **Only real numbers measured from automated test runs are reported below; every item requiring real farm data, real Android devices, veterinarian sign-off, or real user trials is explicitly marked as pending field verification.**

---

## 1. Use-Case Completion Summary (UC1–UC14)

| UC | Feature | Status | Key Verification Evidence |
| --- | --- | --- | --- |
| UC1 | Register Account | Implemented & tested | `POST /api/auth/register` (gated by `REGISTRATION_ENABLED`), `RegisterPage.tsx`, Vitest + pytest farm-isolation tests |
| UC2 | Login | Implemented & tested | JWT access/refresh, token versioning, `test_auth.py`, E2E login flows |
| UC3 | Manage Farm | Implemented & tested | Multi-farm `farms` table, `farm_id` enforced on all 19 farm tables, `FarmSettingsPage.tsx`, `HousesPage.tsx`, `UsersPage.tsx` |
| UC4 | Manage Daily Flock & Symptom Data + Weather | Implemented & tested | Offline IndexedDB + idempotent sync + conflicts + tray photos + Open-Meteo daily weather (`test_sync.py`, `test_feed_batches_and_weather.py`, `offline-sync.spec.ts`) |
| UC5 | Digitise Notebook Photo (Gemini) | Implemented & mocked | `PUT /api/notebook/photos/{id}`, offline queue, highlighted review screen, never auto-saves (`test_notebook_and_voice.py`, `NotebookAndVoice.test.tsx`); live 30-photo accuracy pending real photos + key |
| UC6 | Record Voice Notes (Gemini) | Implemented & mocked | MediaRecorder (<= 2 min) offline queue, `PUT /api/voice-notes/{id}`, transcript + symptom/number extraction, confirmation required (`test_notebook_and_voice.py`, `NotebookAndVoice.test.tsx`); live 30-note accuracy pending real audio + key |
| UC7 | Create Detection Model (Offline AI) | Implemented & tested | `backend/ml/synthetic.py`, `backend/ml/train_anomaly.py` (Robust Z-Score vs Isolation Forest), compact JSON export (**849 bytes**, < 100 KB), owner on-demand + outcome-triggered retraining (`test_anomaly.py`) |
| UC8 | Detect Production Anomaly (Offline AI) | Implemented & tested | Shared Python/TS evaluator parity on `anomaly_vectors.json`, immediate offline alert in `RecordForm.tsx` & `WorkerHome.tsx`, server deduplication by `record_id` (`anomaly.spec.ts`) |
| UC9 | Rank Probable Diseases (Offline AI) | Implemented & tested (DRAFT KB) | `backend/ml/conditions.json` (11 disease + non-disease causes, `DRAFT_NOT_VET_REVIEWED`, zero dosage wording verified by test), shared Python/TS parity on `ranker_vectors.json`, mandatory disclaimers in UI & PDF (`test_disease_ranker_and_alerts.py`) |
| UC10 | Manage Health Alerts & Follow-up | Implemented & tested | Unified owner inbox (`OwnerHealthPage.tsx`), detail + follow-ups + vet outcome -> UC7 retrain (`OwnerAlertDetail.tsx`), veterinary referral PDF with disclaimers (`test_disease_ranker_and_alerts.py`) |
| UC11 | Ask Farm Assistant (Gemini) | Implemented & mocked | Owner-only `POST /api/assistant/ask`, farm-scoped retrieval, clickable citations, mandatory vet referral on health/dosage questions, offline notice (`test_assistant_and_dashboard.py`, `AssistantPage.test.tsx`); 30-question live eval script ready |
| UC12 | View Dashboard | Implemented & tested | Weekly HDP/FCR/mortality charts, CSV/PDF export, open anomaly alerts & withdrawals panel, 7-day weather summary, anomaly model version & retrain button (`test_reports.py`, `DashboardPage.test.tsx`) |
| UC13 | Record Flock Biosecurity Activity | Implemented & tested | Offline worker recording (9 types + optional photo), unified owner history merging confirmed vaccinations + per-house `"Disinfeksi terakhir N hari lalu"` (`test_biosecurity.py`, `BiosecurityPage.test.tsx`, `biosecurity.spec.ts`) |
| UC14 | Manage Feed Stock & Batches | Implemented & tested | Per-batch FIFO tracking (`feed_batches`), batch weighing (opname), offline FIFO default selection in `RecordForm.tsx` (`test_feed_batches_and_weather.py`, `RecordForm.test.tsx`) |

---

## 2. Automated Test Suite Results (Measured)

| Suite | Command | Passed | Failed | Skipped |
| --- | --- | ---: | ---: | ---: |
| Backend (pytest + PostgreSQL 16 + Alembic) | `cd backend && uv run pytest` | **185** | 0 | 0 |
| Frontend unit & component tests (Vitest) | `cd frontend && npm test` | **100** | 0 | 0 |
| End-to-End PWA, Offline & Accessibility (Playwright + axe-core) | `cd frontend && npm run test:e2e` | **14** | 0 | 0 |
| Production build & TypeScript check | `cd frontend && npm run build` | Pass | 0 | — |
| Full Alembic migration reversibility (`downgrade base` -> `upgrade head`) | Executed automatically on every Playwright E2E run across all 14 migrations (`32bbcd7fef16` through `a7b8c9d0e107`) | Pass | 0 | — |

---

## 3. Evaluation Against PRD Section 1 & 2 Success Measures

| PRD Measure | Target | Current Status / Measured Result |
| --- | --- | --- |
| Offline-first daily entry, sync idempotency, zero lost queued records | 0 lost/duplicate records | **Verified in automated tests** (`test_sync.py`, `offline-sync.spec.ts`, `biosecurity.spec.ts`, `anomaly.spec.ts`). Real-phone 2-week field sync test still needed. |
| App open time on slow mobile after first visit | <= 3.0 s | **Measured 432–484 ms** in Playwright Chromium under 4x CPU slowdown & slow network (`offline-sync.spec.ts`). Needs verification on a physical low-cost Android phone. |
| Mobile-first UI (360 px, >= 48 px touch targets, >= 18 px base font, AA contrast, no CDN) | Zero violations / zero horizontal scroll | **Verified in Playwright** across 360 / 768 / 1280 px viewports, 0 serious/critical axe-core violations, 0 external CDN requests offline (`ui-redesign.spec.ts`, `offline-sync.spec.ts`). |
| Exported UC7 anomaly model JSON size | < 100 KB | **Measured 849 bytes** (4 houses) via `backend/ml/train_anomaly.py`. |
| UC7/UC8 Recall & false alarms per flock-month | Recall >= 80%, <= 2.0 false alarms / flock-month | **Pending real farm labelled data.** Synthetic pipeline check (`docs/model-evaluation.md`): Robust Z-Score 100.0% recall / 0.38 FA/flock-month vs Isolation Forest 33.3% / 0.62 — *synthetic, not evidence for the PRD targets*. |
| UC9 Probable-cause top-3 accuracy | >= 75% on past vet-labelled cases | **Pending real vet-labelled cases & veterinarian KB review.** Synthetic 12-case check: 100.0% top-3 — *synthetic, not evidence for the PRD targets*. `backend/ml/conditions.json` is `DRAFT_NOT_VET_REVIEWED`. |
| UC5 Notebook photo extraction accuracy | >= 90% field accuracy on 30 photos | **Pending real 30-photo test set + live Gemini run** (`backend/ml/eval_notebook.py` ready). |
| UC6 Voice note extraction accuracy | Evaluated on 30 real voice notes | **Pending real 30-note audio set + live Gemini run** (`backend/ml/eval_voice.py` ready). |
| UC11 Farm assistant accuracy & safety | Evaluated on 30 questions | **Mocked safety & citation tests pass**; live 30-question run pending (`backend/ml/eval_assistant.py` + `assistant_eval_questions.json` ready). |
| Daily entry completion time & SUS usability score | <= 2 min/house; SUS >= 75 | **Pending real worker & owner UAT** (`docs/uat-scripts.md` and `docs/sus-questionnaire-id.md` ready). |
| Production HTTPS deployment & backup/restore drill | HTTPS live + tested restore | **Config & scripts ready** (`docker-compose.prod.yml`, `Caddyfile`, `scripts/backup.sh`, `scripts/restore.sh`, `docs/deployment.md`). Needs real VPS + domain to deploy and execute restore drill. |

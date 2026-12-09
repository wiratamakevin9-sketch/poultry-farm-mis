# Overnight Run Summary Report

Finished: 2026-12-10 02:06 WITA  
Branch: `main` (every phase committed, tagged `phase-<name>-done`, and pushed to `origin`)  
Rollback safety tag: `before-overnight`

---

## 1. Phase-by-Phase Status

| Phase | Scope | Status | Git Tag |
| --- | --- | --- | --- |
| **Phase 0** | Gap analysis (UC1–UC14 + PRD vs diagram check) | **DONE** | `phase-0-done` |
| **Phase U** | Full UI/UX redesign (PRD §7: 18 px base, >=48 px targets, bottom/side nav, 3-step form, local fonts/icons, axe-core, before/after screenshots) | **DONE** | `phase-U-done` |
| **Phase 1** | Multi-farm (`farms` + `farm_id` on every table & endpoint) & Owner registration (UC1, UC3) | **DONE** | `phase-1-done` |
| **Phase 2** | Feed batches with FIFO consumption & daily Open-Meteo weather (UC14, UC4) | **DONE** | `phase-2-done` |
| **Phase 3** | Offline biosecurity activities & unified owner history with disinfection days (UC13) | **DONE** | `phase-3-done` |
| **Phase 4** | Notebook photo digitization & voice notes with Gemini — mocked in tests, never auto-saves (UC5, UC6) | **DONE** | `phase-4-done` |
| **Phase 5** | Anomaly detection training pipeline (synthetic data, Robust Z-Score vs Isolation Forest), compact JSON export (< 100 KB), offline & server UC8 detection (UC7, UC8) | **DONE** | `phase-5-done` |
| **Phase 6** | Probable-cause ranking (`DRAFT_NOT_VET_REVIEWED`, zero dosage words), unified owner health alerts inbox, follow-ups, PDF with disclaimers, vet outcome -> UC7 retrain (UC9, UC10) | **DONE** | `phase-6-done` |
| **Phase 7** | Owner farm assistant with citations & safety guard (mocked Gemini) + dashboard weather, open alerts/withdrawals, and model info (UC11, UC12) | **DONE** | `phase-7-done` |
| **Phase 8** | Production HTTPS Docker Compose + Caddy, backup/restore scripts, deployment guide, UAT scripts (UC1–UC14), Indonesian SUS form, Indonesian user manual with screenshots, final report | **DONE** | `phase-8-done` |

*(No phases were blocked or skipped; all 10 phases are green.)*

---

## 2. Final Test Counts (Run After Phase 8)

- **Backend (`cd backend && uv run pytest`):** **185 passed, 0 failed, 0 skipped** (79.06s)
- **Frontend (`cd frontend && npm test`):** **100 passed, 0 failed, 0 skipped** (11.14s) + `npm run build` passed cleanly
- **End-to-End (`cd frontend && npm run test:e2e`):** **14 passed, 0 failed, 0 skipped** (42.1s; full `alembic downgrade base` -> `upgrade head` across all 14 migrations passed; main page ready in **397 ms** under 4x CPU slowdown + slow network; 0 serious/critical axe-core accessibility violations; 0 horizontal scroll at 360 / 768 / 1280 px)

> No real Gemini API calls were made during automated testing (blocked by an autouse guard in `backend/tests/conftest.py`). No secrets were printed, logged, or committed.

---

## 3. How to Run Locally & Try Every New Feature

1. Start PostgreSQL and the backend + frontend:
   ```powershell
   docker compose up -d db
   # Terminal 1 (backend):
   cd backend
   uv run alembic upgrade head
   uv run python -m app.seed
   uv run uvicorn app.main:app --reload --port 8000
   # Terminal 2 (frontend):
   cd frontend
   npm run dev
   ```
   Open `http://localhost:5173`. Demo accounts: Owner `pemilik` / `pemilik123`, Worker `pekerja1` / `pekerja123`.

2. Try the new features:
   - **Redesigned UI (Phase U):** Resize browser to 360 px (phone) and 1280 px (desktop), open **Menu** at top right to test **Ukuran teks** (`Normal` / `Besar` / `Sangat besar`), and try the 3-step daily entry form.
   - **Registration & Multi-Farm (Phase 1):** Set `REGISTRATION_ENABLED=true` in `backend/.env`, restart backend, click **Daftar akun peternakan baru** on the login page (`/daftar`), and edit farm details under **Lainnya -> Atur peternakan** (`/pemilik/peternakan`).
   - **Feed Batches & Weather (Phase 2):** As owner, add feed batches under **Stok & Jual -> Pakan** (`/pemilik/stok`). As worker, open daily entry and see the oldest batch selected automatically (FIFO) plus the day's weather banner.
   - **Biosecurity (Phase 3):** As worker, tap **Biosekuriti** (`/biosekuriti`), turn Chrome DevTools to **Offline**, record a disinfection activity, go back online, then check **Lainnya -> Biosekuriti kandang** (`/pemilik/biosekuriti`) as owner to see `"Disinfeksi terakhir ..."` per house.
   - **Notebook Photo & Voice Notes (Phase 4):** As worker, open **Foto buku catatan** (`/buku`) or **Catatan suara** (`/suara`). If `GEMINI_API_KEY` is empty they clearly say the feature is off and keep items safely queued; once a key is set, extracted drafts appear for worker review and confirmation (nothing auto-saves).
   - **Offline Anomaly Detection & Probable Causes (Phases 5–6):** Record 4 normal days for a house, then go **Offline** and enter a big egg drop or >=10 dead birds -> see the alert, probable causes (`"Kemungkinan penyebab untuk dibahas dengan dokter hewan"`), `"Ini bukan diagnosis. Hubungi dokter hewan."`, and `"Draf: belum ditinjau dokter hewan"` immediately without internet. Sync online, then open **Kesehatan** (`/pemilik/kesehatan`) as owner to download the vet PDF, add follow-ups, and record a vet-confirmed outcome (which retrains UC7).
   - **Farm Assistant & Dashboard Additions (Phase 7):** As owner, open **Dashboard** (`/pemilik/dashboard`) to see weather summary, open alerts/withdrawals, and anomaly model version with **Latih ulang model**, then tap **Tanya Asisten** (`/pemilik/asisten`).

---

## 4. Where Screenshots & Documents Are

- **Phase U Before/After UI screenshots (360, 768, 1280 px):**
  - `docs/ui/before/` (12 PNGs)
  - `docs/ui/after/` (12 PNGs)
  - Usability test script: `docs/ui/usability-script.md`
- **Bahasa Indonesia User Manual & Screenshots (10 PNGs):**
  - `docs/user-manual-id.md`
  - `docs/manual/` (`01-login-phone.png` through `10-owner-assistant.png`)
- **AI / ML Model Evaluation & Scripts:**
  - `docs/model-evaluation.md` (all synthetic numbers explicitly labelled `"synthetic, not evidence for the PRD targets"`)
  - `backend/ml/synthetic.py`, `train_anomaly.py`, `eval_ranker.py`, `eval_notebook.py`, `eval_voice.py`, `eval_assistant.py`, `assistant_eval_questions.json`, `conditions.json`
- **Operations, UAT, SUS & Final Report:**
  - `docker-compose.prod.yml`, `Caddyfile`, `scripts/backup.sh`, `scripts/restore.sh`, `docs/deployment.md`
  - `docs/uat-scripts.md`, `docs/sus-questionnaire-id.md`, `docs/final-report.md`, `docs/overnight-log.md`

---

## 5. Summary of the Three Lists (from `docs/overnight-log.md`)

### Decisions Without Asking
1. Installed `uv` 0.13.13 locally (`C:\Users\LENOVO\.local\bin`) and Playwright Chromium so all 3 suites run against Docker PostgreSQL.
2. Kept `photos` table for optional biosecurity photos by making `house_id` nullable (supporting whole-farm biosecurity activities).
3. Stored UC5 notebook uploads and UC6 voice notes in dedicated `notebook_drafts` and `voice_notes` tables, routing worker confirmation into the normal UC4 `RecordForm` / `HealthForm` so validation, sync, and edit windows are identical.
4. Selected Robust Z-Score (MAD + rolling baseline + weather heat adjustment) for the exported offline JSON model (< 100 KB; measured 849 bytes) while comparing against Isolation Forest in `train_anomaly.py`.
5. Bundled `backend/ml/conditions.json` directly into frontend TypeScript so UC9 runs 100% offline on first load, and added a regex safety post-guard in `assistant.py` so health/dosage questions always append `"Ini bukan diagnosis. Hubungi dokter hewan."`.
6. Configured Caddy as reverse proxy in `docker-compose.prod.yml` with `SEED_DEV_DATA=0` for automatic Let's Encrypt HTTPS.

### Needs You (Action Required)
1. **Keys in `backend/.env`:** Set strong production `JWT_SECRET`, `GEMINI_API_KEY`, and `GEMINI_MODEL` (e.g. `gemini-2.5-flash`), and set `REGISTRATION_ENABLED=false` in production (true only for demo registration).
2. **Veterinarian review of `backend/ml/conditions.json` & `backend/app/symptoms.py`:** Right now `conditions.json` has `status: "DRAFT_NOT_VET_REVIEWED"` and `reviewed_by: ""` so every screen and PDF displays `"Draf: belum ditinjau dokter hewan"`. Have the farm's veterinarian review and sign off before field use, then fill in `reviewed_by` and `reviewed_on`.
3. **Inform supervisor about ADR 0004 safeguards** (UC9 probable-cause framing rather than diagnosis).
4. **Real farm data for ML & Gemini evaluations:**
   - Run `cd backend && uv run python -m ml.train_anomaly --csv path/to/real_labelled.csv --out-doc ../docs/model-evaluation.md` on real vet-labelled production history to measure real UC7/UC8 recall & false alarms.
   - Collect 30 real notebook photos -> run `uv run python -m ml.eval_notebook ...`.
   - Collect 30 real voice notes -> run `uv run python -m ml.eval_voice ...`.
   - Run `uv run python -m ml.eval_assistant ...` against a live backend with `GEMINI_API_KEY` set.
5. **Real farm settings:** Enter Beneng Bahagia Poultry Farm's real latitude/longitude under **Lainnya -> Atur peternakan** so Open-Meteo fetches exact local weather.
6. **Usability & UAT with real people & real phones:** Run `docs/ui/usability-script.md`, `docs/uat-scripts.md`, and `docs/sus-questionnaire-id.md` with the owner and workers on actual Android phones.
7. **HTTPS production server:** Provision a Linux VPS + domain, follow `docs/deployment.md` (`docker-compose.prod.yml` + `Caddyfile`), and run one backup + restore drill (`scripts/backup.sh` & `scripts/restore.sh`).

### Not Verified Overnight
- Live Google Gemini API calls (mocked everywhere overnight per safety rules).
- Live Open-Meteo HTTP calls inside automated tests (mocked in tests).
- Physical low-cost Android phone performance, real-world cellular offline sync, and HTTPS PWA / microphone recording.
- Real farm labelled ML accuracy (synthetic data only tonight) and real-user SUS / UAT sessions.
- Live VPS deployment and backup/restore drill on a remote server.

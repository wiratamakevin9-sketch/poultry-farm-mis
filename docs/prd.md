# Product Requirements Document (PRD)
# Offline-Capable Web-Based Poultry Farm MIS

Version 2.0 · 7 December 2026 · BIT304 Final Year Project (two students)
Partner farm: Beneng Bahagia Poultry Farm, Getakan, Klungkung, Bali (about 20,000 laying
hens in 4 chicken houses; weak or no signal at the houses).

This version replaces the earlier scope with the **14 use cases of the interim
presentation** (slide 10). Section 4 maps every use case to what is already built and what
is still missing, so the remaining work can be planned and split between the two members.

---

## 1. Problem and goals

| # | Problem at the farm | Goal | Use cases |
|---|---|---|---|
| P1 | Daily data is written in paper notebooks; signal at the houses is weak, so online forms fail | Record daily flock data on a phone, **offline first**, synced later without loss or duplicates | UC2, UC4, UC14 |
| P2 | Old notebooks and spoken notes never reach the system | Turn a notebook photo or a voice note into a pre-filled record the worker checks | UC5, UC6 |
| P3 | Drops in production or rises in mortality are noticed late | Detect production anomalies automatically, **also offline** | UC7, UC8 |
| P4 | When birds look sick the owner does not know what to check first | Rank probable causes from symptoms and anomalies as **decision support for the veterinarian** (never a diagnosis) | UC9 |
| P5 | Health problems are not followed up or learned from | Manage health alerts, follow-up, vet advice and treatments; feed outcomes back into the model | UC10 |
| P6 | The owner cannot get quick answers from the farm's own data | Ask a farm assistant in plain Indonesian, answered from the farm's records | UC11 |
| P7 | No overview of performance across houses | Dashboard with HDP, FCR, mortality, alerts and withdrawal periods | UC12 |
| P8 | Biosecurity (cleaning, disinfection, visitors, vaccinations) is not recorded | Record biosecurity activities, offline | UC13 |

**Success measures** (to be evaluated in Iteration 4):
- No lost or duplicated records in the sync tests (offline create/edit, interrupted sync,
  two devices, resending the same batch).
- Main pages ready within 3 s on a mid-range Android phone after the first visit.
- UC8 anomaly detection: recall ≥ 80 % and ≤ 2 false alarms per flock-month on a
  veterinarian-labelled test set.
- UC5 digitisation: ≥ 90 % of numeric fields correct on a test set of 30 notebook photos
  (the worker always confirms before saving).
- UC11 assistant: answers cite the records used; 30-question test set rated by the students
  and the owner.
- SUS score ≥ 68 from the owner and workers.

## 2. Users

| Actor | Description | Device |
|---|---|---|
| **Owner** (Pemilik) | Registers the farm, manages farm data, users, schedules, alerts, dashboard, assistant | Phone or laptop, usually online |
| **Farm Worker** (Pekerja) | Daily data, symptoms, notebook photos, voice notes, biosecurity activities | Low-cost Android phone, often **offline** |
| **Veterinarian** | Not a system user. Receives health alerts as a PDF (WhatsApp/email), gives advice, labels past cases for model evaluation | — |
| **External systems** | Weather API (day's weather, when online); Gemini API (UC5, UC6, UC11, internet only) | — |

## 3. Use cases

Member A = data & detection (blue on the slide). Member B = health & follow-up (orange).

| UC | Name | Member | Actor | Online/offline |
|---|---|---|---|---|
| UC1 | Register Account | A | Owner | Online |
| UC2 | Login | B | Owner, Worker | First login online, then offline |
| UC3 | Manage Farm | A | Owner | Online |
| UC4 | Manage Daily Flock & Symptom Data | A | Worker (Owner views) | **Offline** |
| UC5 | Digitise Notebook Photo «extends UC4» | A | Worker, Owner | Photo offline, processing online (Gemini) |
| UC6 | Record Voice Notes «extends UC4» | B | Worker | Recording offline, processing online (Gemini) |
| UC7 | Create Detection Model (AI) | A | System / Owner | Trained on server; model runs offline |
| UC8 | Detect Production Anomaly (AI) | A | System | **Offline** on the phone and on the server |
| UC9 | Rank Probable Diseases (AI) | B | System | **Offline** |
| UC10 | Manage Health Alerts & Follow-up | B | Owner (Worker sees status) | Online for the owner; worker status offline |
| UC11 | Ask Farm Assistant (Gemini) | B | Owner | Online (Gemini) |
| UC12 | View Dashboard | B | Owner | Online (last view cached) |
| UC13 | Record Flock Biosecurity Activity | B | Worker, Owner | **Offline** |
| UC14 | Manage Feed Stock & Batches in a Farm | A | Owner (Worker picks batch) | Online for stock; batch choice offline |

Data flow on the slide: UC3 gives flock details to UC4; UC14 gives the feed batch to UC4;
the Weather API adds the day's weather to UC4 when online; UC4 gives history to UC7 and
each new record to UC8; UC7 gives the model to UC8; UC8 gives alert + symptoms to UC9; UC9
gives ranked causes to UC10; UC10 gives alerts and withdrawal periods to UC12, feeds UC11,
and sends feedback to retrain UC7.

### UC1 Register Account
- An owner signs up with name, username, password and a **farm name**; this creates the
  owner account and the farm (UC3).
- Workers do not self-register: the owner creates their accounts inside the farm (existing
  user management). *Optional:* an invite code instead.
- Registration can be switched off with a setting (`REGISTRATION_ENABLED`) so the deployed
  system is not open to everyone.
- Acceptance: username unique; password ≥ 8 characters; password hashed (argon2);
  duplicate username rejected with an Indonesian message; after registering the owner is
  logged in and lands on "Atur peternakan".

### UC2 Login *(done)*
- Username + password, JWT access and refresh tokens, roles OWNER / WORKER.
- After the first online login the worker can open the app and work offline for 30 days.
- Each request is limited to the user's farm (after UC1/UC3 multi-farm change).

### UC3 Manage Farm
- Farm profile: name, address, **location (latitude, longitude)** for the weather,
  egg weight (default 62 g), eggs per tray (default 30), feed low-stock days.
- Houses and flocks (existing): house name, capacity; flock breed, placement date, initial
  bird count; one active flock per house.
- Users of the farm (existing).
- Acceptance: every table that holds farm data carries `farm_id`; a user can never read or
  write another farm's data (tested).

### UC4 Manage Daily Flock & Symptom Data *(mostly done)*
- Daily record per house per day (existing): eggs good / cracked / dirty / rejected
  (tray helper), feed kg, water, dead, culled, notes; offline; idempotent sync; conflict
  handling; validation on phone and server; live HDP preview.
- **New:** the **feed batch** used that day (from UC14), chosen from the batches in stock.
- **New:** the **day's weather** (max/min temperature, humidity, rain) attached by the
  server from the Weather API when online; shown on the record, used by UC7/UC8/UC11.
- **Symptom data** (existing as health observations): symptom checklist, other symptoms,
  affected birds, notes, 1–3 photos, offline. Each symptom report becomes input for UC9.
- Egg tray photos (built earlier) stay as an optional attachment of the daily record.

### UC5 Digitise Notebook Photo (extends UC4)
- The worker photographs a page of the paper notebook (offline; queued like other photos).
- When online, the server sends the photo to **Gemini** with a structured-output prompt
  and returns proposed values: date, house, eggs per grade, feed, dead, culled, notes.
- The phone shows a **review screen** with each field pre-filled and highlighted; the
  worker corrects and saves → a normal UC4 record (same validation, same sync).
- Nothing is saved without the worker's confirmation. Low-confidence or unreadable fields
  stay empty. The photo is kept with the record.
- A page with several days or houses gives several draft records.
- Acceptance: the Gemini key is used only by the backend; a timeout or quota error keeps
  the photo queued and shows "Belum bisa dibaca, coba lagi saat online".

### UC6 Record Voice Notes (extends UC4)
- The worker records a short voice note (≤ 2 min) in Indonesian or Balinese-accented
  Indonesian, offline (MediaRecorder; audio kept in IndexedDB).
- When online, the server sends the audio to **Gemini**: transcription + extraction of
  any numbers (eggs, feed, dead, culled) and symptoms mentioned.
- The worker sees the transcript and the proposed values, confirms, and they go into the
  UC4 record or a symptom report; the transcript is kept as a note.
- Acceptance: microphone needs HTTPS (or localhost); the app explains this when the
  permission is missing.

### UC7 Create Detection Model (AI)
- Built by the team, **no Gemini**. Trained on the server from the farm's history (UC4)
  and the weather, per house / flock.
- Model: per-flock baseline of expected HDP, feed per bird and mortality (rolling
  statistics adjusted for flock age), plus an anomaly score; compare at least two methods
  (e.g. robust z-score baseline vs Isolation Forest) on a vet-labelled test set.
- Output: a small **model file (JSON parameters)** per flock that the phone downloads on
  sync, so UC8 runs offline without heavy ML libraries in the browser.
- Retrained on a schedule and when UC10 sends confirmed outcomes (feedback loop).
- Acceptance: a reproducible training and evaluation script in `backend/ml/` with metrics
  saved to `docs/`; the model version is shown in the app.

### UC8 Detect Production Anomaly (AI)
- Runs **on the phone after each saved record (offline)** with the downloaded model, and on
  the server after sync (source of truth).
- Signals: HDP drop, feed-per-bird drop, mortality spike, water drop (if recorded),
  compared with the model's expectation for that flock. Fallback rules when no model yet:
  HDP drop ≥ 4 points (critical ≥ 7), feed per bird drop ≥ 7 %, deaths ≥ 2.5 × 7-day
  average and ≥ 5 birds (configurable).
- Creates an **alert** (severity, house, what changed, values) that goes to UC9/UC10.

### UC9 Rank Probable Diseases (AI)
- Built by the team, **offline**, no Gemini: a scoring model over a **knowledge base of
  conditions and their signs** (symptoms, production pattern, mortality, season/weather),
  reviewed by the veterinarian. Includes non-disease causes (heat stress, feed or water
  problem, lighting, stress after vaccination).
- Input: the alert from UC8 + the latest symptom reports of that house.
- Output: top 3–5 **"kemungkinan penyebab untuk dibahas dengan dokter hewan"**, each with
  the matched signs and a relative score.
- **Safeguards (replace the old "no diagnosis" rule, see ADR 0004):** never called a
  diagnosis; always shows "Ini bukan diagnosis. Hubungi dokter hewan."; no treatment or
  dosage advice; urgent patterns (sudden high mortality) always say "hubungi dokter hewan
  sekarang"; the knowledge base lists its source and the vet's approval date.
- Acceptance: the ranking is reproducible from the knowledge-base file; evaluation on past
  vet-labelled cases (top-3 accuracy) reported; the disclaimer is on every screen and PDF.

### UC10 Manage Health Alerts & Follow-up *(partly done)*
- Existing: health observations with status New → Seen → Forwarded → Closed, PDF to the
  vet via WhatsApp/email, vet advice; treatments with withdrawal periods; withheld eggs.
- **New:** alerts from UC8 with the ranked causes from UC9 in the same inbox.
- **New:** follow-up actions (what was done, by whom, when), the **outcome** confirmed by
  the vet (cause / false alarm), which is stored as a label and sent to UC7 for retraining.
- Withdrawal periods and open alerts appear on the dashboard (UC12).

### UC11 Ask Farm Assistant (Gemini)
- The owner asks a question in Indonesian; the server retrieves only the relevant records
  (houses, date range, alerts, treatments, biosecurity, weather, feed batches), builds a
  prompt with the question, the records and safety rules, and calls **Gemini**.
- Answers **cite the records used**; if the question is about flock health, the answer
  recommends contacting the veterinarian and does not diagnose.
- Questions and answers are logged for evaluation (30-question test set).
- Online only; the UI says so when offline.

### UC12 View Dashboard *(mostly done)*
- Existing: weekly HDP, FCR, mortality per house (charts and table), what needs attention,
  CSV/PDF export, stock and feed warnings.
- **New:** open alerts (UC8/UC10) and withdrawal periods panel, weather of the week,
  model version and last training date.

### UC13 Record Flock Biosecurity Activity
- Worker or owner records, offline: activity type (cleaning, disinfection, footbath
  change, rodent/insect control, visitor or vehicle entry, dead bird disposal,
  **vaccination**), house (or whole farm), date/time, product used, notes, optional photo.
- Existing vaccination schedules and worker confirmation move under UC13 (a vaccination
  is a biosecurity activity); scheduled activities can be confirmed the same way.
- Biosecurity history feeds UC9 (e.g. no disinfection for a long time) and UC11.

### UC14 Manage Feed Stock & Batches in a Farm *(partly done)*
- Existing: feed purchases, feed stock from daily use, low-stock warning.
- **New:** a purchase is a **batch**: feed type, supplier, batch/lot number, received date,
  quantity, price, expiry (optional). Stock per batch (first-in first-out by default).
- The worker selects the batch on the daily record (UC4), offline from the last sync;
  feed used is taken from that batch.
- A batch can be linked to problems later (UC9/UC11: "masalah setelah ganti batch pakan").

### Features built earlier that are not on the slide
- **Egg stock and egg sales** (per buyer, kg × price, withheld eggs not sellable). Proposal:
  keep them as part of UC12/UC10 (withdrawal) and the farm's records — see open question Q3.
- **Egg tray photos** (old UC13): kept as an optional attachment of UC4 and training data.

## 4. Current state and gaps

| UC | Status | What exists | What is missing |
|---|---|---|---|
| UC1 | ❌ Not started | Owner creates users | Self-registration of an owner + farm; registration switch |
| UC2 | ✅ Done | JWT, roles, offline session | Farm scoping after multi-farm |
| UC3 | 🟡 Partial | Houses, flocks, settings in env | **Farm entity + `farm_id` on all data**, farm profile with location, settings per farm |
| UC4 | 🟡 Mostly | Daily records, symptoms (health observations), photos, sync, conflicts | Feed batch on the record; weather per day |
| UC5 | ❌ Not started | Photo capture and upload queue | Gemini extraction, review screen |
| UC6 | ❌ Not started | — | Audio recording offline, upload queue, Gemini transcription/extraction |
| UC7 | ❌ Not started | Weekly report numbers | Training pipeline, model file, evaluation |
| UC8 | ❌ Not started | — | Offline detector on phone + server, alerts |
| UC9 | ❌ Not started | Symptom checklist | Knowledge base (vet-reviewed), ranking, safeguards |
| UC10 | 🟡 Partial | Health observation workflow, PDF, vet advice, treatments, withdrawal | Alerts inbox, follow-up actions, outcome labels, retrain trigger |
| UC11 | ❌ Not started | — | Retrieval, Gemini call, citations, logging |
| UC12 | 🟡 Mostly | Dashboard, exports | Alerts/withdrawal panel, weather, model info |
| UC13 | 🟡 Partial | Vaccination schedules + offline confirmation | Other activity types, free entry, offline queue |
| UC14 | 🟡 Partial | Feed purchases and stock | Batches, batch per daily record, FIFO |

## 5. Non-functional requirements
- **Offline first:** UC2 (after first login), UC4, UC8, UC9, UC13 and the capture part of
  UC5/UC6 work with no signal. Every record has a client UUID; sync is idempotent; nothing
  is lost when sync fails.
- **Mobile first:** 360 px wide, touch targets ≥ 44 px, numeric keyboard for numbers.
- **Language:** UI in Bahasa Indonesia; code, comments, commits and docs in English.
- **Security:** passwords hashed; every endpoint checks role **and farm**; Gemini and weather
  keys only on the server (never in the frontend bundle); HTTPS in production (also
  required for camera, microphone and installing the PWA on phones).
- **Privacy:** photos and audio sent to Gemini only for UC5/UC6/UC11 and only when online;
  the owner is told in the app; GPS removed from stored photos.
- **AI safety:** UC9/UC11 never present a diagnosis or treatment dosage; always refer to the
  veterinarian.
- **Performance:** main pages ≤ 3 s on a mid-range phone after the first visit; the offline
  model file stays small (< 100 KB per farm).
- **Testability:** Pytest, Vitest, Playwright (including offline mode) for every use case.

## 6. Technology
Unchanged (see `CLAUDE.md`): React + TypeScript + Vite PWA, Dexie/IndexedDB, FastAPI,
SQLAlchemy + Alembic, PostgreSQL, Docker Compose. Additions:
- **Gemini API** through the official Python SDK `google-genai` (backend only), model
  name from `GEMINI_MODEL`.
- **Weather API:** Open-Meteo (no key needed) by default; provider configurable.
- **ML (UC7):** Python (pandas, scikit-learn) in `backend/ml/`; the phone runs the exported
  JSON model in plain TypeScript.

## 7. Release plan

| Phase | Content | Owner | Exit criteria |
|---|---|---|---|
| 1 | Multi-farm + registration (UC1, UC3) | A | All data scoped by farm, tests for cross-farm access |
| 2 | Feed batches (UC14) + batch and weather on daily records (UC4) | A | Batch chosen offline, weather stored per day |
| 3 | Biosecurity activities (UC13), vaccinations moved under it | B | Offline entry and confirmation |
| 4 | Notebook photo (UC5) and voice notes (UC6) with Gemini | A, B | Review screen, nothing saved without confirmation |
| 5 | Detection model + offline anomaly detection (UC7, UC8) | A | Evaluation script and metrics, offline alerts |
| 6 | Probable-cause ranking + alerts & follow-up + feedback (UC9, UC10) | B | Vet-reviewed knowledge base, safeguards, outcome labels |
| 7 | Farm assistant (UC11) + dashboard additions (UC12) | B | Citations, 30-question evaluation |
| 8 | Deployment (HTTPS), UAT, SUS, user manual, final report | A + B | Real phones at the farm |

## 8. Open questions (defaults used until answered)

| # | Question | Default |
|---|---|---|
| Q1 | Is registration open to anyone, or only with an invite code from you? | Off by default (`REGISTRATION_ENABLED=false`); you enable it for the demo |
| Q2 | Can one owner have several farms? | No: one farm per owner account (simpler); data model allows more later |
| Q3 | Keep egg stock and egg sales (not on the slide)? | Keep, shown under the dashboard; not counted as a use case |
| Q4 | Who approves the UC9 knowledge base? | The farm's veterinarian, with date recorded in the file |
| Q5 | Languages for voice notes | Indonesian (Balinese words passed through as notes) |
| Q6 | Weather provider | Open-Meteo (free, no key); OpenWeatherMap only if required by the supervisor |

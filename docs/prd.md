# PRD: Offline-Capable Web-Based Poultry Farm MIS

Version 2.1 · 9 December 2026 · BIT304 Final Year Project (two students)
Partner farm: Beneng Bahagia Poultry Farm, Getakan, Klungkung, Bali. About 20,000 laying
hens in 4 chicken houses. Signal at the houses is weak or absent.

## 0. How to use this document (read first, AI coding agent)

1. This PRD is self-contained. The use case diagram (14 use cases) is attached as an image;
   section 4 is its text equivalent. If the image and the text disagree, stop and ask.
2. If a repository already exists (FastAPI backend, React PWA frontend), section 10 lists what
   is built. Extend it, do not rewrite it, and keep its tests passing. If the folder is
   empty, build everything described here, in the phases of section 12.
3. Work one phase at a time: give a short plan, wait for approval, build in small steps,
   run the tests after each step, and report what passed, what failed and what is untested.
4. UI text is Bahasa Indonesia. Code, comments, commits and docs are English.
5. Section 7 (UI/UX) applies to every screen, old and new.
6. Do not invent requirements. Ask when something is unclear.

## 1. Product summary

A web app (installable PWA) for a layer farm:
- Workers record daily flock data, symptoms, notebook photos, voice notes and biosecurity
  activities on a low-cost Android phone, **offline first**; data syncs when signal returns
  without loss or duplicates.
- The system detects production anomalies offline (own AI), ranks probable causes as decision
  support for the veterinarian (own AI), and manages alerts and follow-up.
- Gemini is used only for three internet-only features: digitising notebook photos, voice
  notes, and a farm assistant.
- The owner sees a dashboard (HDP, FCR, mortality, alerts, stock, withdrawal periods).

## 2. Problems, goals and success measures

| # | Problem at the farm | Goal | Use cases |
|---|---|---|---|
| P1 | Daily data is on paper; signal at the houses is weak | Record daily data offline, sync later, no loss or duplicates | UC2, UC4, UC14 |
| P2 | Old notebooks and spoken notes never reach the system | Notebook photo or voice note becomes a pre-filled record the worker confirms | UC5, UC6 |
| P3 | Production drops and mortality rises are noticed late | Detect anomalies automatically, also offline | UC7, UC8 |
| P4 | Sick birds: the owner does not know what to check first | Rank probable causes for the veterinarian (never a diagnosis) | UC9 |
| P5 | Health problems are not followed up or learned from | Alerts, follow-up, vet advice; outcomes retrain the model | UC10 |
| P6 | No quick answers from the farm's own data | Farm assistant in plain Indonesian, answers cite records | UC11 |
| P7 | No overview across houses | Dashboard with indicators, alerts, withdrawal periods | UC12 |
| P8 | Biosecurity is not recorded | Record biosecurity activities offline | UC13 |

Success measures (evaluated in the final phase):
- No lost or duplicated records in the sync tests (offline create and edit, interrupted sync,
  two devices, same batch sent twice).
- Main pages ready within 3 s on a mid-range Android phone after the first visit.
- UC8: recall at least 80 % and at most 2 false alarms per flock-month on a
  veterinarian-labelled test set.
- UC5: at least 90 % of numeric fields correct on a test set of 30 notebook photos (the worker
  always confirms before saving).
- UC11: answers cite their records; 30-question test set rated by students and owner.
- Usability: SUS score at least 68; five core tasks done without help by first-time users
  of the target audience (section 7.8).

## 3. Users

| Actor | Description | Device |
|---|---|---|
| Owner (Pemilik) | Registers the farm, manages farm data, users, schedules, alerts, stock, sales, dashboard, assistant | Phone or laptop, usually online |
| Farm Worker (Pekerja) | Daily data, symptoms, notebook photos, voice notes, biosecurity; sees tasks of the day | Low-cost Android phone, often offline |
| Veterinarian | Not a system user. Receives health reports as a PDF (WhatsApp or email), gives advice, reviews the UC9 knowledge base, labels past cases | n/a |
| Weather API | External. Day's weather when online (Open-Meteo, no key) | n/a |
| Gemini API | External. UC5, UC6, UC11 only, from the backend, online only | n/a |

Typical users are adults (about 30 to 65) with little technical experience, plus teenagers
who help on the farm. Section 7 is written for them.

## 4. Use cases (diagram attached as image)

Member A = data and detection. Member B = health and follow-up.

| UC | Name | Member | Actor | Connectivity |
|---|---|---|---|---|
| UC1 | Register Account | A | Owner | Online |
| UC2 | Login | B | Owner, Worker | First login online, then offline |
| UC3 | Manage Farm | A | Owner | Online |
| UC4 | Manage Daily Flock & Symptom Data | A | Worker (owner views) | Offline |
| UC5 | Digitise Notebook Photo (extends UC4) | A | Worker | Photo offline, reading online (Gemini) |
| UC6 | Record Voice Notes (extends UC4) | B | Worker | Recording offline, reading online (Gemini) |
| UC7 | Create Detection Model (AI) | A | System, owner | Trained on server, model runs offline |
| UC8 | Detect Production Anomaly (AI) | A | System | Offline (phone and server) |
| UC9 | Rank Probable Diseases (AI) | B | System | Offline |
| UC10 | Manage Health Alerts & Follow-up | B | Owner (worker sees status) | Online for owner, status offline |
| UC11 | Ask Farm Assistant (Gemini) | B | Owner | Online (Gemini) |
| UC12 | View Dashboard | B | Owner | Online (last view cached) |
| UC13 | Record Flock Biosecurity Activity | B | Worker, owner | Offline |
| UC14 | Manage Feed Stock & Batches in a Farm | A | Owner (worker picks batch) | Online for stock, batch choice offline |

Relationships and data flow in the diagram:
- UC1 then UC2 then UC3. UC3 gives flock details to UC4.
- UC14 gives the feed batch to UC4. The Weather API gives the day's weather to UC4 (dashed).
- UC5 and UC6 extend UC4. UC13 feeds UC4 (flock biosecurity activity).
- UC4 gives history to UC7 and each new record to UC8. UC7 gives the model to UC8.
- UC8 gives alert + symptoms to UC9. UC9 gives ranked causes to UC10.
- UC10 gives alerts and withdrawal to UC12 and feeds UC11; UC10 sends feedback to retrain UC7
  (dashed loop).

## 5. Functional requirements

### UC1 Register Account
- An owner signs up with name, username, password (at least 8 characters) and farm name. This
  creates the owner account and the farm, then logs in and opens "Atur peternakan".
- Workers never self-register; the owner creates them.
- Switch `REGISTRATION_ENABLED` (default false) turns registration on or off.
- Duplicate username is rejected with an Indonesian message. Passwords are hashed (argon2).

### UC2 Login
- Username and password; JWT access and refresh tokens; roles OWNER and WORKER.
- After the first online login the app opens and works offline for 30 days (refresh token is
  renewed on each sync). Deactivating a user or resetting a password logs them out everywhere.
- Every request is limited to the user's farm.

### UC3 Manage Farm
- Farm profile: name, address, latitude and longitude (for the weather), average egg weight
  (default 62 g), eggs per tray (30), feed low-stock days (7).
- Houses (name, capacity) and flocks (breed, placement date, initial bird count; one active
  flock per house); users of the farm (create, deactivate, reset password).
- Every table with farm data has `farm_id`. A user can never read or write another farm's data.

### UC4 Manage Daily Flock & Symptom Data
- One daily record per house per day: eggs good, cracked, dirty, rejected (tray helper: full
  trays x eggs per tray + remainder), feed kg, **feed batch (UC14)**, water (optional), dead,
  culled, notes, **the day's weather (server fills it when online)**.
- Rules, checked on the phone and the server with the same Indonesian messages: counts are
  whole numbers at least 0; total eggs not above live birds; dead + culled not above live
  birds; feed above 0 and at most 0.2 kg per live bird; date not in the future; only today or
  yesterday can be entered or edited (judged by when the worker saved it on the phone).
- Live preview of HDP, feed per bird and total eggs while typing.
- Symptom data: symptom checklist (lesu, nafsu makan turun, minum berkurang, diare/kotoran
  tidak normal, ngorok/sesak napas, jengger/pial pucat atau kebiruan, bengkak kepala/mata,
  produksi turun mendadak, kematian mendadak, other text), estimated affected birds, notes,
  1 to 3 photos; offline; each report is input for UC9 and UC10.
- Optional egg tray photos (remainder, cracked, dirty trays) labelled with the worker's count
  (training data for a later counting model).
- Sync conflicts (same record edited on two phones, or two records for one house and day):
  the server keeps its copy and stores the phone's copy; the worker resolves on their own
  phone (keep server, keep mine, merge); after the edit window only the owner can resolve.
  The losing copy is never deleted.

### UC5 Digitise Notebook Photo (extends UC4)
- The worker photographs a notebook page (offline, queued like other photos).
- Online, the backend sends it to Gemini asking for structured JSON (date, house, eggs per
  grade, feed, dead, culled, notes, confidence per field) and returns draft records.
- A review screen shows each field pre-filled and highlighted; the worker corrects and saves,
  which creates a normal UC4 record. **Nothing is saved without confirmation.** Unreadable
  fields stay empty. The photo is kept with the record.
- Timeouts and quota errors keep the photo queued. Without a Gemini key the feature says it
  is not active.
- Evaluation script over a 30-photo test set.

### UC6 Record Voice Notes (extends UC4)
- Record up to 2 minutes (MediaRecorder), offline, stored in IndexedDB, uploaded when online.
  Microphone needs HTTPS or localhost; explain this when the permission is missing.
- Backend sends the audio to Gemini: Indonesian transcript, numbers (eggs, feed, dead,
  culled) and symptoms (existing symptom codes).
- The worker sees the transcript and proposed values, applies them to the daily record or a
  symptom report, and confirms. The transcript is kept as a note.
- Evaluation script over a 30-note test set.

### UC7 Create Detection Model (AI, built by the team, no Gemini)
- Trained on the server from the farm's history (UC4) and weather, per flock: expected HDP,
  feed per bird and mortality (rolling statistics adjusted for flock age) plus an anomaly
  score. Compare at least two methods (robust z-score baseline vs Isolation Forest) on a
  veterinarian-labelled set.
- Export a small JSON model (under 100 KB) with version and training date; phones download it
  on sync. Retrain nightly, on demand, and when UC10 outcome labels arrive.
- Reproducible script in `backend/ml/` and metrics in `docs/model-evaluation.md`.

### UC8 Detect Production Anomaly (AI)
- Runs on the phone after each saved record (offline) and on the server after sync.
- Signals: HDP drop, feed per bird drop, mortality spike, water drop, versus the model's
  expectation. Fallback rules without a model: HDP drop at least 4 points (critical at least
  7), feed per bird drop at least 7 %, deaths at least 2.5x the 7-day average and at least
  5 birds (configurable per farm).
- Creates an alert (severity, house, what changed, values, model version), deduplicated per
  record, that goes to UC9 and UC10.
- TypeScript (phone) and Python (server) evaluators give identical results on shared test
  vectors.

### UC9 Rank Probable Diseases (AI, offline)
- Scores a knowledge base of conditions and their signs (symptoms, production pattern,
  mortality, weather, biosecurity gaps), including non-disease causes (heat stress, feed or
  water problem, lighting, post-vaccination stress).
- Input: the UC8 alert and the latest symptom reports of that house. Output: the top 3 to 5
  "kemungkinan penyebab untuk dibahas dengan dokter hewan" with matched signs and a relative
  score.
- Safeguards: never called a diagnosis; no treatment or dosage; every screen and PDF shows
  "Ini bukan diagnosis. Hubungi dokter hewan."; sudden high mortality always says "Hubungi
  dokter hewan sekarang". The knowledge base file records its source and the veterinarian's
  name and review date (left empty until reviewed).
- Same logic in Python and TypeScript with shared test vectors. Top-3 accuracy on past
  labelled cases is reported.

### UC10 Manage Health Alerts & Follow-up
- One inbox for the owner: UC8 alerts with ranked causes (UC9) and worker health reports.
  Status New, Seen, Forwarded, Closed. "Baru" badge in the menu.
- Forward to the veterinarian as a PDF (house, time in WITA, reporter, live birds, symptoms,
  notes, photos, alert values, ranked causes, the disclaimer) through the phone's share sheet
  (WhatsApp, email) or download on a computer.
- Follow-up actions (what, who, when), vet advice, and a vet-confirmed outcome (cause from the
  knowledge base, other, or false alarm). Outcomes are stored as labels and trigger UC7
  retraining.
- Treatments: medicine, dose, start and end date, withdrawal days; eggs laid from the first
  treatment day to end date + withdrawal days are withheld and cannot be sold; sellable again
  from end date + withdrawal days + 1. Houses in withdrawal are marked on workers' phones.
- The worker sees the status and the vet's advice for their own reports.

### UC11 Ask Farm Assistant (Gemini)
- The owner asks in Indonesian. The backend selects only the relevant records (houses, date
  range, daily records, weekly indicators, alerts, ranked causes, treatments, biosecurity,
  feed batches, weather), builds a prompt with the question, the records (with ids) and
  safety rules, and calls Gemini.
- Answers cite the records used (ids shown as links). Health questions always recommend the
  veterinarian; it never diagnoses, ranks diseases or gives dosages.
- Question, records used, answer, latency and model are logged. A 30-question test set with
  a script that runs it. Online only; offline the page says so.

### UC12 View Dashboard
- Weekly (Monday to Sunday, WITA) per house and for the farm: HDP (eggs / live birds x 100,
  over hen-days), FCR (kg feed / kg eggs, 62 g per egg), mortality (dead / birds at start of
  the week x 100), feed per bird. Line charts, a table view, period 4 / 12 / 26 weeks,
  CSV and PDF export.
- "Perlu perhatian": low feed stock, withheld eggs, overdue and today's vaccinations or
  biosecurity tasks, new health reports, open anomaly alerts, open sync conflicts.
- This week against last week (eggs per day for fairness). Weather of the week, model version
  and last training date.

### UC13 Record Flock Biosecurity Activity
- Offline entry by worker or owner: type (cleaning, disinfection, footbath change, pest
  control, visitor entry, vehicle entry, dead bird disposal, vaccination, other), house or
  whole farm, date and time, product, notes, optional photo.
- Vaccination schedules (owner plans by date; worker sees "Hari ini" and confirms offline)
  are part of this history. Treatment medicine due today is shown to workers too.
- History per house and "last disinfection N days ago". Feeds UC9 and UC11.

### UC14 Manage Feed Stock & Batches in a Farm
- A purchase is a batch: feed type, supplier, batch or lot number, received date, quantity
  kg, price, optional expiry. Stock per batch, first-in first-out by default.
- The worker chooses the batch on the daily record offline (batches with stock come with the
  sync). Feed used is taken from that batch. Warning when total stock lasts fewer than 7 days
  at the recent rate; weighing correction (stok opname).

### Egg stock and sales (kept, not one of the 14 use cases)
- Egg stock per grade (good, cracked, dirty, withheld) computed from production, sales,
  disposals and physical counts. Rejected eggs never enter stock.
- Sales per buyer in kg and price per kg (number of eggs entered or estimated from weight);
  never more than in stock; withheld eggs cannot be sold. Disposal and physical count.

## 6. Cross-cutting rules

### 6.1 Offline and sync pattern (already implemented, keep it)
- Per-user IndexedDB (Dexie): records, outbox, houses, conflicts, photos, observations,
  vaccinations, meta. One database per user so shared phones never mix data.
- Every record has a client-generated UUID. The phone saves locally, queues an outbox entry,
  and the sync engine pushes (`accepted`, `conflict` or `rejected` per record), then pulls
  changes by a global `change_seq` cursor. Entries leave the queue only after the server
  answered. Photos and audio upload in their own queue after their parent record is on the
  server, so they never delay records.
- Sync triggers: app start, browser online event, every 60 s while online, "Sinkronkan" button.
- Record writes take an advisory lock so the cursor never skips a record.

### 6.2 Multi-farm and security
- `farm_id` on all farm data; role and farm checked on every endpoint; tests for cross-farm
  access (records, photos, PDFs, reports, sync).
- Passwords hashed (argon2). Secrets only in environment variables of the backend. HTTPS in
  production (camera, microphone and PWA install need it on phones). GPS removed from stored
  photos.

### 6.3 AI and Gemini
- Gemini through the `google-genai` Python SDK from the backend only; key in
  `GEMINI_API_KEY`, model in `GEMINI_MODEL`; structured JSON output; timeouts retried later.
  Tests mock Gemini. Never in the frontend.
- UC7 to UC9 are built by the team and run offline.
- Values from Gemini are never saved without the worker's confirmation. Photos and audio leave
  the farm only for UC5, UC6, UC11, only when online, and the app tells the user.

### 6.4 Time and indicators
- Farm time zone Asia/Makassar (WITA). "Today", "no future date" and "today or yesterday" use it.
- HDP = eggs / live birds that day x 100. FCR = kg feed / kg eggs (62 g per egg, configurable).
  Mortality = dead / birds at the start of the period x 100. Live birds = flock initial count
  minus dead and culled before that day.

## 7. UI/UX redesign (applies to all screens)

Goal: a modern, calm and **very simple** interface that adults with little technical
experience (bapak-bapak, ibu-ibu) and teenagers can use outdoors on a cheap phone without
help. Behaviour, offline logic and data rules do not change; only the look, wording,
navigation and layout.

### 7.1 Principles
1. One main thing per screen. Few choices, the next step is obvious.
2. Big and readable: base text 18 px (never below 16 px), headings 24 to 28 px, numbers in
   inputs 28 px, line height 1.5 or more.
3. Big targets: at least 48 px; primary buttons 56 px high and full width on phones; at
   least 12 px between targets (wet or dirty hands, sunlight).
4. Words and icons together. Never an icon alone, never colour alone.
5. Everyday Indonesian, short sentences, no English jargon ("Kirim data", not "Sync").
   Explain farm terms where they appear (for example "Produksi telur (HDP)").
6. High contrast (WCAG 2.2 AA, text at least 4.5:1), readable in sunlight.
7. Always show the state in friendly words: online or offline, saved on this phone, waiting
   to be sent, sent.
8. Forgiving: confirm destructive actions in plain words ("Ya, hapus" / "Batal"), keep what
   the user typed on errors, say how to fix an error.
9. Light on cheap phones: no heavy animation, bundled fonts and icons (no CDN: it must work
   offline), respect `prefers-reduced-motion`.
10. Consistent: the same pattern for the same thing everywhere.

### 7.2 Visual language
- Light theme. Brand green #15803d (primary), warm off-white background, white cards with
  16 px radius and a soft shadow, generous spacing (16 or 24 px).
- One warning colour (amber), one danger colour (red); every status has an icon and a word.
- Typography: one family, self-hosted variable font (for example Inter or Plus Jakarta Sans)
  or the system font; sizes from a small scale defined as tokens.
- Icons: one bundled set (for example Lucide), 24 px, with labels.
- All values are CSS variables (colour, spacing, radius, font sizes) in one file.
- Text size setting in the profile menu: Normal, Besar, Sangat besar (stored locally, scales
  the whole app).

### 7.3 Navigation
- Worker, bottom tab bar (4 tabs, icon + label): Beranda, Catat, Lapor Ayam, Biosekuriti.
  Top bar: farm name, connection chip ("Online", "Tidak ada sinyal"), menu (Ukuran huruf,
  Keluar).
- Owner, phone: bottom tab bar (5 tabs): Beranda (dashboard), Catatan, Kesehatan (with the
  "Baru" badge), Stok & Jual, Lainnya (Jadwal, Peternakan, Pengguna, Konflik, Asisten).
  Owner, 768 px and wider: side navigation with the same entries.
- Never more than two levels. A back button on every inner screen.

### 7.4 Key screens
- **Login and registration:** one big form, show-password toggle, plain error text.
- **Worker home:** greeting, connection and "menunggu dikirim" chip, "Tugas hari ini" cards
  (vaccination, medicine, biosecurity) each with one big button, then large action tiles:
  "Catat telur & pakan", "Foto buku catatan", "Rekam suara", "Lapor ayam sakit", "Catat
  kebersihan"; below, the houses with a status badge (Belum diisi, Menunggu dikirim, Sudah
  terkirim).
- **Daily record:** three steps with a progress indicator: 1 Telur (tray helper), 2 Pakan &
  air (batch), 3 Ayam (mati, afkir); then "Periksa & simpan" with a summary and the live HDP;
  large numeric fields (optional minus and plus buttons); sticky Save button; success screen
  with a big check mark: "Tersimpan di HP. Akan dikirim saat ada sinyal."
- **Health report, notebook photo review, voice note review:** same step pattern, one
  question per step, big camera button, thumbnails with "Hapus foto".
- **Owner home:** "Perlu perhatian" cards first (each a link), four KPI tiles (HDP, FCR,
  Kematian, Telur per hari) with an arrow and "lebih baik / lebih buruk", then simple charts
  with a table view button.
- **Lists and tables:** cards on phones, tables only from 768 px; filters collapse into one
  "Saring" button.
- **Empty and error states:** a friendly sentence and one action.

### 7.5 Components to build once and reuse
Button (primary, secondary, danger; sizes), Card, Field (label, hint, error), NumberInput,
Select, Badge and StatusChip (icon + text), Banner (info, warning, error, success),
BottomNav, SideNav, TopBar, Stepper, EmptyState, ConfirmSheet (bottom sheet on phones),
Toast, Skeleton, PhotoPicker, PageHeader. No page styles its own buttons or inputs.

### 7.6 Accessibility
Visible focus; every input has a label; errors tied to their field and announced
(`aria-live`); layouts work at 200 % zoom and large system font without sideways scrolling;
`lang="id"`; no information by colour alone; reduced-motion respected.

### 7.7 Process
Phase U (section 12): first propose the design system (tokens, components) and redesign three
representative screens (worker home, daily record, owner dashboard); take screenshots at
360, 768 and 1280 px; wait for approval; then roll out screen by screen. Every later phase
uses the same components.

### 7.8 Acceptance
- All existing tests still pass (selectors updated only where the markup changed).
- Automated checks: touch targets at least 48 px on worker screens at 360 px; no horizontal
  scroll at 360, 768 and 1280 px; axe-core (via Playwright) reports no serious or critical
  violation; fonts and icons load offline.
- Before and after screenshots saved in `docs/ui/`.
- Usability script with five tasks (record eggs and feed, report sick chickens, confirm a
  vaccination, find the egg stock, read this week's HDP), tried by at least three people of
  the target audience without help; problems noted in `docs/ui/usability-notes.md`.

## 8. Technology

| Part | Technology |
|---|---|
| Frontend | React + TypeScript + Vite, installable PWA (vite-plugin-pwa, Workbox), React Router, Dexie.js, Recharts (dashboard chunk only) |
| Backend | Python 3.13, FastAPI, SQLAlchemy 2, Alembic, Pydantic v2, JWT, argon2, Pillow (photos), fpdf2 (PDF) |
| Database | PostgreSQL 16; Docker Compose for development |
| AI | `google-genai` (UC5, UC6, UC11); pandas and scikit-learn (UC7, in `backend/ml`) |
| Weather | Open-Meteo (no key) |
| Tests | Pytest, Vitest + React Testing Library, Playwright (including offline mode) |

Repository layout: `backend/` (app, alembic, tests, ml), `frontend/` (src, e2e), `docs/`
(decisions, reports, prd.md), `docker-compose.yml`, `README.md`, `AGENTS.md`, `CLAUDE.md`.
Do not change the stack without asking.

## 9. Data model overview

farms; users (role, token_version, farm_id); chicken_houses; flocks (one active per house);
daily_records (eggs good/cracked/dirty/rejected, feed_kg, feed_batch_id, water, dead, culled,
notes, version, change_seq, soft delete; unique per house and day); sync_conflicts; photos
(tray, health, notebook); health_observations (symptoms, status, vet advice);
vaccination_schedules; biosecurity_activities; treatments; feed_batches; feed_usage (or
derived from daily records); stock_adjustments; egg_disposals; buyers; egg_sales;
daily_weather; anomaly_models (JSON, version); alerts (severity, house, values, model
version); alert_followups and outcomes; assistant_logs; notebook_drafts; voice_notes. All
farm data has `farm_id`.

## 10. Current implementation state (if the repository exists)

| UC | Status | Built | Missing |
|---|---|---|---|
| UC1 | Not started | Owner can create users | Self-registration with farm, registration switch |
| UC2 | Done | JWT, roles, offline session, deactivate and reset | Farm scoping |
| UC3 | Partial | Houses, flocks, users, global settings | Farm entity and `farm_id` everywhere, farm profile with location |
| UC4 | Mostly | Daily records, tray helper, dirty eggs, symptom reports with photos, sync, conflicts | Feed batch on record, weather per day |
| UC5 | Not started | Photo capture and upload queue | Gemini reading, review screen |
| UC6 | Not started | none | Audio recording, queue, Gemini |
| UC7 | Not started | Weekly indicators | Training, JSON model, evaluation |
| UC8 | Not started | none | Offline detector, alerts |
| UC9 | Not started | Symptom checklist | Knowledge base, ranking, safeguards |
| UC10 | Partial | Report workflow, PDF to vet, advice, treatments and withdrawal | Alert inbox, follow-up, outcome labels, retraining |
| UC11 | Not started | none | Retrieval, Gemini, citations, logging |
| UC12 | Mostly | Dashboard, charts, exports, alerts panel | Anomaly alerts, weather, model info |
| UC13 | Partial | Vaccination schedules and offline confirmation | Other activity types, free entry |
| UC14 | Partial | Feed purchases, stock, low-stock warning | Batches, batch per record, FIFO |
| UI | Needs redesign | Working but dense, built for a laptop-sized mental model | Section 7 |

Tests at this point: 157 backend, 81 frontend, 9 end-to-end, all passing. Egg stock, egg
sales, treatments, vaccinations, health PDF, dashboard and exports are built and tested.

## 11. Non-functional requirements
- Offline first (UC2 after first login, UC4, UC8, UC9, UC13, capture for UC5 and UC6).
- Mobile first at 360 px; large targets; numeric keyboard for numbers; UI in Bahasa Indonesia.
- Performance: main pages within 3 s after the first visit; the offline model under 100 KB.
- Backups of the database and the photo volume in production.
- Every use case has Pytest, Vitest and Playwright coverage; AI features have evaluation
  scripts and reports.

## 12. Phases (one at a time, plan then approval)

| Phase | Content | Member |
|---|---|---|
| 0 | Compare this PRD with the code (no changes), list risks | A + B |
| U | UI redesign: design system, navigation, all existing screens (section 7) | B |
| 1 | Multi-farm and registration (UC1, UC3) | A |
| 2 | Feed batches (UC14), batch and weather on daily records (UC4) | A |
| 3 | Biosecurity activities (UC13) | B |
| 4 | Notebook photo and voice notes with Gemini (UC5, UC6) | A, B |
| 5 | Detection model and offline anomaly detection (UC7, UC8) | A |
| 6 | Probable-cause ranking, alerts and follow-up (UC9, UC10) | B |
| 7 | Farm assistant and dashboard additions (UC11, UC12) | B |
| 8 | HTTPS deployment, UAT, SUS, manual, final report | A + B |

Phase U goes before phase 1 so that later phases build on the new components. New screens in
every phase follow section 7.

## 13. Environment variables (backend/.env, never committed)

| Variable | Purpose |
|---|---|
| JWT_SECRET | Long random value (required outside development) |
| REGISTRATION_ENABLED | true only for demos (UC1) |
| GEMINI_API_KEY | UC5, UC6, UC11; empty switches them off |
| GEMINI_MODEL | Exact model name from the Gemini models page |
| GEMINI_TIMEOUT_SECONDS | Default 60 |
| WEATHER_PROVIDER | open-meteo (no key) |
| DATABASE_URL, PHOTO_DIR, FARM_TIMEZONE | Defaults are fine for development |

## 14. Open questions (defaults used until answered)

| # | Question | Default |
|---|---|---|
| Q1 | Registration open to anyone? | Off; turned on for demos |
| Q2 | Several farms per owner? | One farm per owner (model allows more later) |
| Q3 | Keep egg stock and sales? | Yes, under the dashboard, not a use case |
| Q4 | Who approves the UC9 knowledge base? | The farm's veterinarian, date recorded in the file |
| Q5 | Voice note language | Indonesian; Balinese words kept as notes |
| Q6 | Weather provider | Open-Meteo |

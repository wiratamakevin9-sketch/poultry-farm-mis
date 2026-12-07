# Manual setup: what a person has to do (not the coding agent)

These steps need your accounts, your decisions or your farm. A coding agent (Antigravity,
Claude Code) cannot do them for you. Do them in this order; each says when it is needed.

## Checklist

| # | Step | Needed for | When |
|---|---|---|---|
| 1 | Install tools: Git, Docker Desktop, (optional) Node 22 and uv | Everything | Now |
| 2 | Get the latest code (`git pull`) | Everything | Now |
| 3 | Create `backend/.env` from `backend/.env.example` | Everything | Now |
| 4 | Set a long random `JWT_SECRET` | Security | Before anyone else uses it |
| 5 | Gemini API key → `GEMINI_API_KEY`, choose `GEMINI_MODEL` | UC5, UC6, UC11 | Before phase 4 |
| 6 | Farm location (latitude, longitude) in the app | Weather (UC4) | After phase 1 |
| 7 | Decide on registration (`REGISTRATION_ENABLED`) | UC1 | Phase 1 |
| 8 | Veterinarian reviews the symptom list and the UC9 knowledge base | UC9, UC10 | Before phase 6 |
| 9 | Collect real farm records and vet-labelled cases | UC7, UC8, UC9 evaluation | Start now, needed by phase 5 |
| 10 | Collect 30 notebook photos and 30 voice notes (test sets) | UC5, UC6 evaluation | Before phase 4 ends |
| 11 | HTTPS deployment (domain + server) | Camera, microphone and PWA on phones | Before testing at the farm |
| 12 | Install Antigravity and open the project | Building with Antigravity | Now |
| 13 | Tell the supervisor about the UC9 change (ADR 0004) | Approval | Before phase 6 |

## 1. Tools
- **Git**: https://git-scm.com/downloads
- **Docker Desktop**: https://www.docker.com/products/docker-desktop/ (open it and wait for
  *Engine running* before using `docker compose`).
- Optional, for running tests outside Docker: **Node.js 22** and **uv**
  (https://docs.astral.sh/uv/).

## 2. Latest code
```powershell
cd C:\Users\User\poultry-farm-mis
git pull
```

## 3. Create `backend/.env`
```powershell
cd C:\Users\User\poultry-farm-mis
copy backend\.env.example backend\.env
notepad backend\.env
```
`backend/.env` is ignored by git, so your keys stay on your laptop. Docker Compose loads it
into the backend container automatically. **Never** paste keys into code, into a chat, or
into `docker-compose.yml`.

## 4. `JWT_SECRET`
Generate a value and paste it after `JWT_SECRET=`:
```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```
(No Python? Any random string of 60+ letters and digits works.) Changing it later logs
everyone out once.

## 5. Gemini API key (UC5, UC6, UC11)
1. Open https://aistudio.google.com/apikey and sign in with a Google account.
2. **Create API key** → copy it.
3. In `backend/.env`: `GEMINI_API_KEY=` followed by the key.
4. Open https://ai.google.dev/gemini-api/docs/models, pick a current **Flash** model
   (fast and cheap, supports images and audio) and put its exact name in `GEMINI_MODEL=`.
5. Restart: `docker compose up --build`.

Notes:
- Check the free-tier limits and data-use terms on the Gemini API pricing page before the
  farm uses it with real photos and voice notes; the paid tier has different terms. Tell
  the owner that photos and audio are sent to Google for UC5/UC6.
- With an empty key the app keeps working; UC5/UC6/UC11 show that the feature is off.
- If the key leaks (e.g. pushed to GitHub), delete it in AI Studio and create a new one.

## 6. Farm location (weather, UC4)
Weather uses **Open-Meteo**, which needs no key. After phase 1, open **Atur peternakan**
in the app and enter the farm's latitude and longitude: in Google Maps, right-click the
farm → the first line shows the coordinates (for Getakan, Klungkung they start around
-8.5, 115.4).

## 7. Registration (UC1)
- `REGISTRATION_ENABLED=false` (default): nobody can sign up; you create accounts.
- `REGISTRATION_ENABLED=true`: anyone who can open the site can register a new farm. Turn
  it on only for the demo or testing, and off again on the public server.

## 8. Veterinarian review (UC9, UC10)
Ask the farm's veterinarian to review and sign off, with a date:
- the symptom checklist (`backend/app/symptoms.py`, shown in the app);
- the UC9 knowledge base of conditions and signs (created in phase 6, a file in
  `backend/ml/`), including non-disease causes;
- the wording on screens and in the PDF ("Ini bukan diagnosis. Hubungi dokter hewan.").
Record the vet's name and date in the knowledge-base file header and in your report.

## 9. Data for the AI (UC7–UC9)
- Copy the farm's paper notebooks (or an Excel file) for at least the last 3–6 months:
  date, house, eggs, feed, dead, culled. These train and test UC7/UC8.
- Ask the vet to mark past days or weeks that were real problems (and what they were)
  and days that were normal. These labels measure recall and false alarms.
- Anonymise names before sharing data with anyone outside the farm.

## 10. Test sets for Gemini features
- **UC5:** 30 photos of real notebook pages (different handwriting, light, angles) plus
  the correct values typed in a spreadsheet.
- **UC6:** 30 short voice notes from the workers plus what they said.
- **UC11:** 30 questions the owner would really ask, with the expected answers.

## 11. HTTPS deployment
Phones only allow the camera, the microphone and "Add to Home screen" on **HTTPS** (or
`localhost`). To test at the farm you need:
1. A small Linux VPS (e.g. 2 vCPU / 4 GB) and a domain or subdomain.
2. Docker on the VPS; copy the repository and a production `backend/.env`
   (new `JWT_SECRET`, `REGISTRATION_ENABLED=false`, `SEED_DEV_DATA` removed).
3. A reverse proxy with automatic HTTPS (Caddy is the simplest) in front of the frontend
   and `/api`.
4. Daily backups of the database and the `photo-data` volume.
For a quick test without a server, a tunnel (e.g. Cloudflare Tunnel) can give your laptop
a temporary HTTPS address. The deployment itself is planned as phase 8.

## 12. Antigravity
1. Install Google Antigravity and sign in.
2. **Open Folder** → `C:\Users\User\poultry-farm-mis`.
3. Antigravity reads `AGENTS.md` (project rules) automatically; it points to `CLAUDE.md`
   and `docs/prd.md`. Check in *Customizations → Rules* that the workspace rules are there;
   if not, add a workspace rule that says "Follow AGENTS.md and CLAUDE.md".
4. Start Docker Desktop before asking the agent to run tests.
5. Use the prompts in `docs/antigravity-prompts.md`, **one phase at a time**, and review
   each plan before you approve it.
6. Commit after each phase that passes its tests; push to GitHub.

## 13. Supervisor
ADR 0004 changes an earlier project rule: the system now **ranks probable diseases** (UC9),
with safeguards, instead of never naming diseases. Show the supervisor the safeguards
(`docs/prd.md` UC9) and keep their approval in your project notes.

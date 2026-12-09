# Agent instructions (Antigravity, Claude Code and other coding agents)

Read these files before doing anything, in this order:

1. `CLAUDE.md`: project rules. They apply to every agent, not only Claude.
2. `docs/prd.md`: the 14 use cases, what is built, what is missing, release plan.
3. `docs/decisions/`: decisions that must not be undone without asking (ADR 0001-0004).
4. The latest report in `docs/` (iteration reports) for what was tested.

Non-negotiable rules (details in CLAUDE.md):
- Offline first: daily data, symptoms, biosecurity and capture of photos/voice work with
  no signal. Client-generated UUIDs, idempotent sync, never lose a queued record.
- Every table with farm data has `farm_id`; every endpoint checks role AND farm.
- UI text in Bahasa Indonesia; code, comments, commits and docs in English.
- Mobile first: 360 px, touch targets of at least 44 px, numeric keyboard for numbers.
- Gemini only for UC5, UC6, UC11, called from the backend; keys only in environment
  variables (backend/.env), never in the frontend or in git.
- UC9 ranks possible causes for the veterinarian: never a diagnosis, never treatment or
  dosage, always "Ini bukan diagnosis. Hubungi dokter hewan.".
- Gemini-extracted values (UC5, UC6) are never saved without the worker's confirmation.
- Before a large change: show a short plan and wait for approval. After each step: run
  the tests (backend `uv run pytest`, frontend `npm test`, e2e `npm run test:e2e`) and
  report what passed, what failed and what is untested. Do not invent requirements.
- UI (docs/prd.md section 7): modern and very simple, for adults with little technical
  experience and teenagers. Base text 18 px, touch targets of at least 48 px, words and
  icons together, everyday Indonesian, AA contrast, no CDN assets (it must work offline).
  Use the shared components; no page styles its own buttons or inputs.
- Do not change the tech stack without asking.

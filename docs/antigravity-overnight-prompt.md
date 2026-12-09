# Overnight prompt for Google Antigravity (all phases in one run)

Use: start a NEW conversation, attach the use case diagram image, paste the block below.
Before that, do the checklist in the chat message that came with it (Docker running,
backup tag, backend/.env, Antigravity auto-run settings, laptop not sleeping).

```text
OVERNIGHT RUN. Build ALL phases of docs/prd.md section 12 (0, U, 1, 2, 3, 4, 5, 6, 7, 8)
in this one conversation, without waiting for me. I am asleep and cannot answer or approve
anything until morning. The use case diagram is attached as an image.

Read first: AGENTS.md, CLAUDE.md, docs/prd.md, docs/decisions/, docs/iteration-2-report.md,
docs/setup-manual.md and docs/antigravity-prompts.md. The PRD and the diagram win over older
docs. The detailed specification of each phase is its prompt in docs/antigravity-prompts.md
(Phase 0, U, 1-8): follow those exactly, EXCEPT where this message overrides them.

## Safety rules (never break)
- Work on a new branch `overnight/all-phases` created from the current branch. First run
  `git tag before-overnight`. Never touch main, never force-push, never rewrite history.
- Commit after every green step; at the end of each phase run all test suites, commit, and
  `git tag phase-<name>-done`. Push the overnight branch to origin after each phase if git
  credentials allow it; if not, keep committing locally and say so in the log.
- Never print, log, commit or copy secrets. Never read the values in backend/.env; at most
  check whether a variable is empty. Do not make real Gemini calls tonight (mock them).
- Do not delete anything outside this project folder. Do not run `docker compose down -v`.
  Do not change the tech stack. No new paid services. Add only the libraries a phase needs.
- Do not invent requirements. If the PRD does not say, use the PRD default (section 14) or
  the simplest reasonable choice, and record it under "Decisions without asking".

## How to work without me
1. Do not ask me questions and do not wait for approval anywhere. Where a phase prompt says
   "WAIT for my approval", instead decide using the PRD, save the evidence (screenshots in
   docs/ui/, notes in the log) and continue.
2. Keep a running log in docs/overnight-log.md, updated after every step: time, phase, what
   you did, the exact test results (backend / frontend / e2e: passed, failed, skipped), and
   three lists: "Decisions without asking", "Needs me" (keys, vet review, real data, real
   devices, domain and server), "Not verified". If you are restarted or run out of context,
   read this log and continue at the first unfinished step.
3. Before every phase: `docker compose up -d db`. After every phase run
   `cd backend && uv run pytest`, `cd frontend && npm test` and `npm run test:e2e`.
4. Quality gate: a phase is done only when all suites are green. If a test fails, fix it
   (up to 3 attempts per failure). If a phase still cannot be made green, commit its work on
   branch `wip/phase-<name>`, reset the overnight branch to the last green tag, write the
   blocker in the log, and continue with the next phase that does not depend on it
   (dependencies: 1 before 2-8; 5 before 6; 6 before 7; 8 last). Never leave the overnight
   branch with failing tests.
5. Keep every migration reversible (test upgrade and downgrade) and keep existing data.
6. All new and changed screens follow PRD section 7 (Bahasa Indonesia, everyday words, base
   text 18 px, touch targets at least 48 px, words with icons, AA contrast, no CDN assets).

## Order and overrides
Phase 0: gap analysis only; write the result to docs/overnight-log.md, no code changes.
Phase U: redesign everything as in its prompt. Do the three key screens first, then roll out
  to all screens. Save before and after screenshots at 360, 768 and 1280 px in docs/ui/.
  Update existing tests only where markup changed; behaviour must not change.
Phase 1: multi-farm and registration. Existing data becomes the first farm.
Phase 2: feed batches and weather (mock the Open-Meteo HTTP call in tests).
Phase 3: biosecurity activities.
Phase 4: notebook photo and voice notes with Gemini. Mock Gemini everywhere. If
  GEMINI_API_KEY is empty the features must show that they are off. Provide the evaluation
  scripts but do not run them against the real API.
Phase 5: detection model and offline detector. There is no real farm data tonight: write
  backend/ml/synthetic.py that generates clearly labelled SYNTHETIC farm data with injected
  anomalies, and use it to build and test the pipeline. Label every metric computed on it
  "synthetic, not evidence for the PRD targets". Document the CSV format for real data and
  the command I run on real labelled data, in docs/model-evaluation.md.
Phase 6: probable-cause ranking, alerts, follow-up. Draft backend/ml/conditions.json from
  general poultry knowledge with `reviewed_by` left empty and a status DRAFT_NOT_VET_REVIEWED.
  While `reviewed_by` is empty every screen and PDF shows a banner "Draf: belum ditinjau
  dokter hewan" in addition to "Ini bukan diagnosis. Hubungi dokter hewan.". No treatment or
  dosage text anywhere; add a test that fails if the knowledge base contains dosage wording
  (dosis, mg, ml, per liter, gram per).
Phase 7: farm assistant with mocked Gemini, and the dashboard additions.
Phase 8: you cannot deploy tonight. Write docker-compose.prod.yml, the Caddy HTTPS config,
  backup and restore scripts, docs/deployment.md, UAT scripts for UC1-UC14, the SUS
  questionnaire and a user manual in Bahasa Indonesia with screenshots from the browser, and
  docs/final-report.md that uses only real numbers from the test runs and clearly marks the
  success measures that still need real data, real phones or real users.

## When all phases are done (or blocked)
Write docs/overnight-report.md for me, in simple English: per phase DONE / PARTIAL /
BLOCKED, final test counts for the three suites, how to run and try each new feature, where
the screenshots are, the three lists from the log, and the exact steps I must do next
(keys in backend/.env, vet review of conditions.json, real data, HTTPS server). Commit and
push the branch. Then stop.
```

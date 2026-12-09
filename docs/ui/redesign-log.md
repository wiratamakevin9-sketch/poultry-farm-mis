# Redesign V2 Running Log

Started: 2026-12-10 02:46 WITA  
Branch: `main` (baseline tag: `before-redesign-v2`)

## Decisions Without Asking
1. **Branch:** Worked on current branch (`main`) and tagged `before-redesign-v2` before any edit, per brief.
2. **Font:** Kept already self-hosted `@fontsource-variable/plus-jakarta-sans` (no CDN, precached in Workbox SW), applying tight display headings (`clamp(28px, 3vw, 44px)`, tracking `-0.025em`) and base `18px` with `Normal` / `Besar` / `Sangat besar` text-size scaling.
3. **Glass performance & contrast discipline:** Used real `backdrop-filter: blur(20px) saturate(140%)` ONLY on shell surfaces (floating glass sidebar, floating glass top bar, drawers, modals, hero & KPI stat cards), and solid translucent surfaces (`rgba(255,255,255,0.88)` without blur) on repeated rows/table rows/dense lists for smooth rendering on low-cost Android phones. On phones (`< 768px`), glass uses higher opacity (`0.90`) and smaller blur (`10px`) for outdoor sunlight readability. Added `@supports not (backdrop-filter: blur(1px))` and `@media (prefers-reduced-transparency: reduce)` opaque fallbacks.
4. **Master-Detail without breaking deep-link URLs:** For Kesehatan and Catatan harian, clicking an item on desktop opens detail in the split right pane (or navigates cleanly) while preserving all existing URLs (`/pemilik/kesehatan/:id`, `/pemilik/kesehatan/peringatan/:id`) and existing E2E / Vitest selectors.
5. **Responsive Shell:**
   - `>= 1280px`: full floating glass sidebar (264px, inset 16px, radius 28px) + floating glass topbar + full-width fluid content (max 1680px).
   - `1024px–1279px`: compact glass sidebar (84px icons with tooltip/hover & expand toggle button).
   - `768px–1023px`: slide-over glass drawer triggered from floating topbar menu button + 2-column content.
   - `< 768px`: single column + floating glass bottom tab bar (safe-area aware) + sticky action bar above it.
   - Worker shell also gets the full desktop sidebar + topbar on `>= 1024px` (with 2-column RecordForm + live HDP right panel!) while staying phone-first with the 4-tab floating glass bottom bar on `< 768px`.

## Progress Log
- **02:46** — Tagged `before-redesign-v2`, verified PostgreSQL running, created `docs/ui/redesign-checklist.md` (25 routes) and `docs/ui/redesign-log.md`. Capturing `docs/ui/before-v2/` screenshots next.

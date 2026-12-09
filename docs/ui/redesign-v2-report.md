# Redesign V2 Report

**Date:** 2026-12-10  
**Branch:** `main` (baseline tag: `before-redesign-v2`)  
**Scope:** Full visual & responsive layout rebuild of all 25 routes across public, owner, and worker apps without altering backend APIs, offline/sync logic, or business rules.

---

## 1. What Changed

### Design System & AppShell
- **CSS Tokens (`frontend/src/styles/tokens.css`):** Single source of truth for the green-only brand palette (`--green-900 #14532d` through `--green-50 #f0fdf4`), semantic warning/danger/info tones, spacing scale (`4/8/12/16/24/32/48/64 px`), border radii (`20–28 px`), shadows, glass blur strengths, sunlight-safe mobile opacity (`0.90`, `<= 10 px` blur), and opaque fallbacks (`@supports not (backdrop-filter: blur(1px))` and `prefers-reduced-transparency`).
- **Typography & Offline Assets (`frontend/src/main.tsx`, `frontend/src/index.css`):** Self-hosted `@fontsource-variable/plus-jakarta-sans` (all 3 `.woff2` subsets precached in the Workbox service worker, 0 external CDN requests), `18 px` base with `Normal` / `Besar` / `Sangat besar` scaling, tight display headings (`clamp(28px, 3vw, 44px)`), uppercase green-dot eyebrow labels, and bundled `lucide-react` icons paired with everyday Bahasa Indonesia labels.
- **4-Tier Responsive AppShell (`frontend/src/components/Layout.tsx`, `frontend/src/components/ui/Navigation.tsx`):**
  - `>= 1280 px`: Full floating glass sidebar (inset `16 px`, radius `28 px`, brand top, icon+label navigation, online/sync chip + "Keluar" bottom), floating glass top bar, full-width fluid workspace (`max-width: 1680 px`).
  - `1024–1279 px`: Compact floating glass icon sidebar with expand toggle.
  - `768–1023 px`: Slide-over glass drawer (`NavDrawer`) + 2-column content grids.
  - `< 768 px`: Single column + safe-area floating glass bottom tab bar (`BottomNav`) + sticky action bar above it.
- **Glass Performance Discipline:** `backdrop-filter: blur(20px) saturate(140%)` is restricted to shell chrome (sidebar, topbar, drawers, modals, hero & KPI `StatCard`s). Repeated list items, table rows, and dense cards use solid translucent surfaces (`rgba(255,255,255,0.90)`) without blur for smooth scrolling on low-cost Android phones.
- **Shared UI Primitives (`frontend/src/components/ui/`):** Added/upgraded `GlassCard`, `Card`, `StatCard`, `PageHeader` (with eyebrow & actions), `FilterBar`, `DataTable` (sticky-header keyboard-accessible table on `>= 768 px`, cards on `< 768 px`), `MasterDetail`, `StickyPanel`, `Button`, `LinkButton`, `Badge`, `Banner`, `Field`, `Select`, `NumberInput`, `Stepper`, `EmptyState`, `ConfirmSheet`, `Skeleton`, and `Toast`.

### Pages Rebuilt (All 25 Routes — see `docs/ui/redesign-checklist.md`)
- **Auth:** `LoginPage`, `RegisterPage` — split desktop glass hero + glass form card, single `<h1>` per page.
- **Owner Flagship & Core:**
  - `DashboardPage` — glass greeting hero (date, weather chip, "Tanya Asisten"), 4 KPI `StatCard`s in a 4-column desktop row, side-by-side HDP/FCR charts, 2-column house overview cards, expandable sticky-header report table, and sticky right panel ("Perlu perhatian", "Cuaca minggu ini", "Model UC7").
  - `SalesPage` — Reference A Kasir layout: clickable egg-grade stock tiles, sale entry form, `FilterBar`, and 30-day `DataTable` on the left; sticky glass "Keranjang penjualan" live summary, 30-day revenue `StatCard`, and Buyers manager on the right.
  - `RecordsPage` — `FilterBar` + `StickyPanel` with `DataTable` and clickable record detail & tray photos panel.
  - `OwnerHealthPage`, `OwnerHealthDetail`, `OwnerAlertDetail` — `FilterBar` + desktop `MasterDetail` inbox preview; sticky vet PDF/WhatsApp/Email & outcome panels; preserved all UC9 draft & non-diagnosis disclaimers.
  - `StockPage` & `FeedSection` — 4 egg-grade `StatCard`s, side-by-side disposal/opname & FIFO feed batch purchase/weigh forms, sticky 30-day movement history.
  - `SchedulePage` & `TreatmentsSection` — agenda list + sticky glass vaccination form + treatment withdrawal tracker.
  - `AssistantPage` — chat composer + wrapping prompt chips + conversation history on left, sticky glass `"Sumber data"` cited records panel on right.
  - `OwnerBiosecurityPage`, `MorePage`, `FarmSettingsPage`, `HousesPage`, `UsersPage`, `OwnerConflictsPage`.
- **Worker (Phone-First + 2-Column Desktop):**
  - `WorkerHome` & `TodayPanel` — glass greeting hero, phone-first single column, two-column desktop with sticky TodayPanel + quick action tiles.
  - `RecordForm` — 3-step phone-first wizard with tray helper and large numeric fields, wrapped in `StickyPanel` showing live HDP, feed/bird, total eggs, and weather on the right on desktop.
  - `HealthList`, `HealthForm`, `NotebookPhotoPage`, `VoiceNotePage`, `BiosecurityPage`, `ConflictsPage`, and `ConflictCard`.

---

## 2. Verification & Test Results

All three test suites ran against the final code with **zero failures**:

| Suite | Command | Result | Details |
|---|---|---|---|
| Backend unit & API | `cd backend && uv run pytest` | **185 passed, 0 failed** | All multi-farm, sync, auth, stock, sales, UC5–UC14, and safety tests green (68.3 s). |
| Frontend unit & component | `cd frontend && npm test` | **100 passed, 0 failed** | All 21 Vitest test files green, including `DashboardPage`, `SalesPage`, `RecordForm`, `AssistantPage`, `ConflictCard`, `TreatmentsSection`, `BiosecurityPage`, `HealthForm`, `NotebookAndVoice`. |
| Production build & PWA | `cd frontend && npm run build` | **Passed** | Clean `tsc -b && vite build`; Workbox SW precaches 20 entries including all 3 `Plus Jakarta Sans` `.woff2` subsets. |
| End-to-End + Responsive Layout | `cd frontend && npm run test:e2e` | **18 passed, 0 failed** | Includes all existing offline/sync/photo/health/biosecurity/anomaly/farm-modules tests (slow-phone ready in `371 ms`) **plus** the new `frontend/e2e/layout-v2.spec.ts` verifying every route across `320, 360, 390, 412, 768, 1024, 1280, 1440, and 1920 px`: zero horizontal scroll, zero container overflow, zero overlapping sibling interactive controls, touch targets `>= 48 px` on phone / `>= 40 px` on desktop, **0 serious/critical `axe-core` violations**, and offline font loading with 0 CDN requests. |

### Visual Polish Fixes Caught via Screenshot Inspection
Inspecting the captured `after-v2` screenshots caught 3 subtle visual defects that were fixed and re-verified with the full Playwright suite:
1. Search icon overlapping `"Cari..."` placeholder text in `FilterBar` (fixed CSS specificity for `.filter-bar__search input`).
2. Native `<input type="file" class="visually-hidden">` showing below the green camera button in `PhotoPicker` (added `input.visually-hidden` rule with `width: 1px !important; height: 1px !important; min-height: 0 !important;`).
3. 4 KPI `StatCard`s wrapping `3 + 1` and house overview cards stacking `1`-per-row at `1280 px` (tuned `.kpi-grid` min column to `195 px` and `.cards-grid` to `250 px` for a clean 4-across KPI strip and 2×2 house grid).

---

## 3. Screenshots

- **Before V2 (69 PNGs at 390, 1280, 1920 px):** `docs/ui/before-v2/`
- **After V2 (69 PNGs at 390, 1280, 1920 px):** `docs/ui/after-v2/`
- **Checklist & running decision log:** `docs/ui/redesign-checklist.md`, `docs/ui/redesign-log.md`

---

## 4. Not Verified / Needs Real-World Check

- **Dynamic detail routes in static screenshot script:** `docs/ui/after-v2/` captures all 23 static/seeded routes (`69` PNGs). Dynamic detail routes (`/pemilik/kesehatan/:id` and `/pemilik/kesehatan/peringatan/:id`) and populated `/pemilik/konflik` / `/konflik` states were verified programmatically by Playwright E2E tests (`photos-health.spec.ts`, `anomaly.spec.ts`, `layout-v2.spec.ts`) and Vitest (`ConflictCard.test.tsx`), but do not have dedicated pre-populated static PNGs in `after-v2/` when no open conflict exists in the clean seed.
- **Physical Android phones in direct sunlight:** Tested in Chromium headless + 4× CPU / slow-3G throttling (`371 ms` ready time) and with `@axe-core/playwright`; outdoor readability and touch ergonomics on physical low-cost Android devices still need a quick walk-through at the farm.
- **Real Safari / iOS `backdrop-filter` & safe-area insets:** CSS includes `-webkit-backdrop-filter` and `env(safe-area-inset-bottom)`, verified in Chromium; real iOS Safari testing is not possible on this Windows host.

---

## 5. Open Design Questions for You

1. **Topbar search bar:** Currently search lives inside each page's `FilterBar` (Catatan, Kesehatan, Penjualan) so the global top bar stays calm and uncluttered. Would you prefer an additional global quick-jump search input in the floating top bar on desktop (`>= 1280 px`), or keep search contextual per page?
2. **Worker desktop sidebar:** On desktop (`>= 1024 px`), workers now see the same floating glass left sidebar (Beranda, Catat harian, Lapor ayam, Biosekuriti, Foto buku, Catatan suara) as owners, while phones (`< 768 px`) keep the 4-tab bottom bar. Confirm if you want workers to keep that desktop sidebar or stay bottom-nav only.
3. **Owner Dashboard "Ringkasan kandang" placement:** Currently the 4 house overview cards sit below the charts in a 2×2 grid. Would you like them moved above the charts so flock live counts are visible without scrolling on a 1280×720 laptop?
4. **Glass tint intensity:** Right now cards use crisp white-mint glass (`rgba(255,255,255,0.64)` over `#f4faf6` with soft blurred green shapes) to guarantee `>= 4.5:1` contrast for older users. Would you like the ambient green background shapes slightly stronger or subtler?

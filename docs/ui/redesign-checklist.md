# Redesign V2 — Complete Route Checklist

Every route from `frontend/src/App.tsx` and `frontend/src/pages/worker/WorkerApp.tsx`. Each item has been rebuilt with V2 glassmorphism + responsive layouts and verified by `frontend/e2e/layout-v2.spec.ts` across `360, 390, 768, 1024, 1280, 1440, and 1920 px` (plus `320` and `412 px` spot-checks).

## Public
- [x] `/` (`/masuk`) — Login (`LoginPage.tsx`: split glass hero + glass auth card)
- [x] `/daftar` — Registration (`RegisterPage.tsx`: split glass hero + glass registration card)

## Owner (`App.tsx`)
- [x] `/pemilik/dashboard` — Beranda (`DashboardPage.tsx`: glass greeting hero, 4 KPI StatCards, side-by-side HDP/FCR charts, sticky right "Perlu perhatian" + weather + UC7 model panel, house overview cards)
- [x] `/pemilik/catatan` — Catatan harian (`RecordsPage.tsx`: FilterBar + StickyPanel with DataTable & clickable detail/photo panel)
- [x] `/pemilik/kesehatan` — Kesehatan inbox (`OwnerHealthPage.tsx`: FilterBar + desktop MasterDetail preview & unified alerts/observations list)
- [x] `/pemilik/kesehatan/:id` — Kesehatan observation detail (`OwnerHealthDetail.tsx`: StickyPanel with symptoms/photos left + PDF share/vet advice right)
- [x] `/pemilik/kesehatan/peringatan/:id` — Anomaly alert & UC9 detail (`OwnerAlertDetail.tsx`: StickyPanel with StatCards + UC9 ranked causes + follow-ups left, PDF/share/advice/outcome right)
- [x] `/pemilik/stok` — Stok telur & pakan (`StockPage.tsx`, `FeedSection.tsx`: 4 egg-grade StatCards, side-by-side disposal/opname & feed purchase/weigh forms, sticky 30-day movement history)
- [x] `/pemilik/penjualan` — Penjualan telur (`SalesPage.tsx`: Reference A catalog stock tiles + form + 30-day DataTable left, sticky glass sale summary + revenue StatCard + buyers right)
- [x] `/pemilik/jadwal` — Jadwal & Obat (`SchedulePage.tsx`, `TreatmentsSection.tsx`: agenda list & treatments left, sticky glass vaccination form right)
- [x] `/pemilik/biosekuriti` — Biosekuriti kandang (`OwnerBiosecurityPage.tsx`: per-house disinfection StatCards + FilterBar + cards grid)
- [x] `/pemilik/asisten` — Asisten AI (`AssistantPage.tsx`: chat composer + prompt chips + history left, sticky glass "Sumber data" cited records panel right)
- [x] `/pemilik/lainnya` — Lainnya (`MorePage.tsx`: responsive cards grid)
- [x] `/pemilik/peternakan` — Atur peternakan (`FarmSettingsPage.tsx`: two-column form left + sticky farm profile summary right)
- [x] `/pemilik/kandang` — Kandang & flock (`HousesPage.tsx`: houses grid left + sticky "Tambah kandang" glass panel right)
- [x] `/pemilik/pengguna` — Pengguna (`UsersPage.tsx`: users DataTable left + sticky "Tambah pengguna" glass panel right)
- [x] `/pemilik/konflik` — Konflik data (`OwnerConflictsPage.tsx` + V2 `ConflictCard.tsx`)

## Worker (`WorkerApp.tsx`)
- [x] `/` — Beranda + Hari ini tasks (`WorkerHome.tsx`, `TodayPanel.tsx`: glass greeting hero, phone-first single column, two-column desktop with sticky TodayPanel + quick action tiles)
- [x] `/catat/:houseId/:date` — Catat 3 steps + success screen (`RecordForm.tsx`: 3-step phone-first wizard, two-column desktop with sticky live HDP/feed/weather glass summary)
- [x] `/kesehatan` — Lapor ayam list (`HealthList.tsx`: PageHeader + responsive cards grid)
- [x] `/kesehatan/baru` — Lapor ayam form (`HealthForm.tsx`: two-column desktop with sticky photo picker panel + mobile sticky save bar)
- [x] `/buku` — Foto buku catatan (`NotebookPhotoPage.tsx`: queue & extracted drafts left + sticky capture glass panel right)
- [x] `/suara` — Catatan suara (`VoiceNotePage.tsx`: recordings & transcripts left + sticky recorder glass panel right)
- [x] `/biosekuriti` — Biosekuriti & Tugas (`BiosecurityPage.tsx`: TodayPanel + recent list left + sticky capture/form glass panel right)
- [x] `/konflik` — Konflik pekerja (`ConflictsPage.tsx` + V2 `ConflictCard.tsx`)

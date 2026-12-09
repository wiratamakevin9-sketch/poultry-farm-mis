# Redesign V2 — Complete Route Checklist

Every route from `frontend/src/App.tsx` and `frontend/src/pages/worker/WorkerApp.tsx`. Each item is ticked once redesigned with V2 glassmorphism + responsive layout AND verified across 360, 390, 768, 1024, 1280, 1440, and 1920 px.

## Public
- [ ] `/` — Login (`LoginPage.tsx`)
- [ ] `/daftar` — Registration (`RegisterPage.tsx`)

## Owner (`App.tsx`)
- [ ] `/pemilik/dashboard` — Beranda (`DashboardPage.tsx`: glass greeting hero, 4 KPI StatCards, 2 side-by-side charts, sticky right "Perlu perhatian" panel, house overview cards, weather & model cards)
- [ ] `/pemilik/catatan` — Catatan harian (`RecordsPage.tsx`: FilterBar + MasterDetail / DataTable)
- [ ] `/pemilik/kesehatan` — Kesehatan inbox (`OwnerHealthPage.tsx`: FilterBar + MasterDetail inbox)
- [ ] `/pemilik/kesehatan/:id` — Kesehatan observation detail (`OwnerHealthDetail.tsx`)
- [ ] `/pemilik/kesehatan/peringatan/:id` — Anomaly alert & UC9 detail (`OwnerAlertDetail.tsx`)
- [ ] `/pemilik/stok` — Stok telur & pakan (`StockPage.tsx`, `EggsSection.tsx`, `FeedSection.tsx`: stock cards grid + forms & history side by side)
- [ ] `/pemilik/penjualan` — Penjualan telur (`SalesPage.tsx`: Reference A catalog/form/list left + sticky summary right)
- [ ] `/pemilik/jadwal` — Jadwal & Obat (`SchedulePage.tsx`, `VaccinationsSection.tsx`, `TreatmentsSection.tsx`: agenda list + side form panel)
- [ ] `/pemilik/biosekuriti` — Biosekuriti kandang (`OwnerBiosecurityPage.tsx`: disinfection StatCards + FilterBar + history)
- [ ] `/pemilik/asisten` — Asisten AI (`AssistantPage.tsx`: chat left + sticky "Sumber data" right panel)
- [ ] `/pemilik/lainnya` — Lainnya (`MorePage.tsx`: responsive grid of GlassCards)
- [ ] `/pemilik/peternakan` — Atur peternakan (`FarmSettingsPage.tsx`: two-column form + sticky farm summary)
- [ ] `/pemilik/kandang` — Kandang & flock (`HousesPage.tsx`: houses grid + flock panel)
- [ ] `/pemilik/pengguna` — Pengguna (`UsersPage.tsx`: users DataTable + sticky create user panel)
- [ ] `/pemilik/konflik` — Konflik data (`OwnerConflictsPage.tsx`)

## Worker (`WorkerApp.tsx`)
- [ ] `/` — Beranda + Hari ini tasks (`WorkerHome.tsx`, `TodayPanel.tsx`: phone-first, two-column desktop with sticky summary)
- [ ] `/catat/:houseId/:date` — Catat 3 steps + success screen (`RecordForm.tsx`: 3 steps phone-first, two-column desktop with live HDP/feed StickyPanel)
- [ ] `/kesehatan` — Lapor ayam list (`HealthList.tsx`)
- [ ] `/kesehatan/baru` — Lapor ayam form (`HealthForm.tsx`: two-column desktop)
- [ ] `/buku` — Foto buku catatan (`NotebookPhotoPage.tsx`)
- [ ] `/suara` — Catatan suara (`VoiceNotePage.tsx`)
- [ ] `/biosekuriti` — Biosekuriti & Tugas (`BiosecurityPage.tsx`)
- [ ] `/konflik` — Konflik pekerja (`ConflictsPage.tsx`)

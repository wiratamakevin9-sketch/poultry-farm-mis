# Usability Test Script (PRD Section 7.8)

Target audience: adults (30–65 years old) with little technical experience and teenagers helping on the farm. Test with **at least 3 participants** on a phone (360 px width), without guiding them. Record any hesitation, mis-taps, or confusion in `docs/ui/usability-notes.md`.

## Preparation
1. Start the app (production build or HTTPS deployment) on a smartphone or 360 px browser view.
2. Seed test accounts (`pekerja1` / `pekerja123` and `pemilik` / `pemilik123`) and at least one vaccination scheduled for today, plus recent egg/feed records.
3. Read aloud to the participant (in Bahasa Indonesia):
   > "Kita sedang menguji aplikasi ini, bukan menguji Bapak/Ibu. Tidak ada jawaban salah. Silakan pakai aplikasi seperti biasa sambil menyebutkan apa yang sedang dipikirkan. Kalau bingung, katakan saja."

---

## Five Core Tasks

### Task 1 — Record eggs and feed (Worker: `pekerja1`)
- **Scenario (read aloud):** "Anda baru selesai mengambil telur di **Kandang 1** hari ini. Telur bagus 4.000 butir, retak 20, kotor 10, afkir 5. Pakan yang diberikan 550 kg, ayam mati 1 ekor, afkir 0. Tolong catat dan simpan data ini."
- **Success criterion:** Participant opens Kandang 1, steps through Telur → Pakan & air → Ayam, saves the record, and sees the confirmation screen (*"Tersimpan di HP"*).

### Task 2 — Report sick chickens (Worker: `pekerja1`)
- **Scenario (read aloud):** "Di **Kandang 2** ada sekitar 10 ekor ayam yang terlihat lesu dan ngorok. Tolong laporkan ke pemilik lewat aplikasi beserta 1 foto."
- **Success criterion:** Participant opens *Lapor Ayam*, selects Kandang 2, ticks *Lesu* and *Ngorok atau sesak napas*, enters 10, attaches 1 photo, and saves the report.

### Task 3 — Confirm a vaccination (Worker: `pekerja1`)
- **Scenario (read aloud):** "Vaksinasi hari ini di kandang sudah selesai diberikan. Tolong tandai sudah selesai di aplikasi."
- **Success criterion:** Participant finds the *Hari ini* / vaccination task on Beranda (or Biosekuriti), taps *Konfirmasi*, and confirms *Ya, sudah divaksin*.

### Task 4 — Find the egg stock (Owner: `pemilik`)
- **Scenario (read aloud):** "Pembeli menanyakan berapa butir telur bagus yang tersedia di gudang saat ini. Tolong cek stok telur bagus dan stok pakan yang tersisa."
- **Success criterion:** Participant opens *Stok & Jual*, reads the count of *Telur bagus* and remaining *Stok pakan* without help.

### Task 5 — Read this week's HDP (Owner: `pemilik`)
- **Scenario (read aloud):** "Tolong lihat berapa persen produksi telur (HDP) minggu ini untuk seluruh peternakan, dan apakah lebih baik atau lebih buruk dibanding minggu lalu."
- **Success criterion:** Participant locates *Produksi telur (HDP)* on Beranda (Dashboard) and correctly reads the percentage and weekly comparison.

---

## Recording Sheet (copy into `docs/ui/usability-notes.md`)

| Participant | Age / Role | Task 1 | Task 2 | Task 3 | Task 4 | Task 5 | Text size used | Notes / problems observed |
|---|---|---|---|---|---|---|---|---|
| P1 | | Pass / Help / Fail | | | | | Normal / Besar / Sangat besar | |
| P2 | | | | | | | | |
| P3 | | | | | | | | |

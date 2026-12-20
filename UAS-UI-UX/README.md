# UAS UI/UX Design: Aplikasi Peternakan Ayam Petelur

Folder ini khusus untuk tugas UAS mata kuliah **User Experience (UI/UX)**, ITB STIKOM Bali
(dosen: Pak Surya). Isinya dokumen perancangan dan ekspor dari Figma, **bukan kode program**.
Kode Final Year Project (FYP) tetap ada di `frontend/`, `backend/` dan `docs/` dan tidak
diubah oleh pekerjaan UAS ini.

- Bentuk: kelompok 2 orang, tools utama Figma.
- Tema: pencatatan dan pemantauan peternakan ayam petelur (diusulkan sebagai tema lain
  yang relevan, dekat dengan tema Perdagangan dan Kesehatan).
- Dasar: kebutuhan nyata dari mitra FYP, Peternakan Beneng Bahagia, Getakan, Klungkung, Bali
  (sekitar 20.000 ayam petelur di 4 kandang, sinyal di kandang lemah atau tidak ada).

## Konsep singkat (draf awal)

**Masalah.** Pekerja kandang mencatat produksi telur, pakan, kematian ayam dan gejala sakit
di buku tulis. Data terlambat sampai ke pemilik, sering tidak lengkap, dan tanda awal ayam
sakit atau produksi turun baru ketahuan setelah beberapa hari. Di kandang sinyal lemah,
sehingga aplikasi biasa tidak bisa dipakai.

**Target pengguna.**
1. Pekerja kandang: usia remaja sampai 50-an, terbiasa WhatsApp, HP Android murah, sering offline.
2. Pemilik peternakan: memantau semua kandang, mengatur stok dan penjualan, menghubungi dokter hewan.

Dokter hewan bukan pengguna aplikasi; ia menerima laporan kesehatan dalam bentuk PDF.

**Tujuan dan manfaat.** Pencatatan harian cepat dan bisa offline, peringatan dini saat
produksi turun atau ada gejala penyakit, dan ringkasan yang mudah dibaca pemilik.

## Fitur utama (usulan, diambil dari aplikasi FYP)

| No | Fitur | Pengguna | Catatan UX |
|----|-------|----------|------------|
| 1 | Masuk (login), tetap bisa dipakai offline setelah login pertama | Semua | |
| 2 | Catat data harian kandang: telur (bagus, retak, kotor, afkir), pakan, air, ayam mati/afkir | Pekerja | Langkah bertahap, keyboard angka, bisa offline |
| 3 | Status sinkron (tersimpan di HP / sudah terkirim) | Pekerja | Penting agar pekerja percaya data tidak hilang |
| 4 | Lapor ayam sakit: pilih gejala, jumlah ayam, foto | Pekerja | |
| 5 | Kemungkinan penyakit (peringkat), selalu dengan teks "Ini bukan diagnosis. Hubungi dokter hewan." | Pekerja, Pemilik | Bukan diagnosis, tanpa obat atau dosis |
| 6 | Foto buku catatan dan catatan suara, dibaca AI lalu dikonfirmasi pekerja | Pekerja | Opsional untuk UAS |
| 7 | Biosekuriti dan jadwal vaksin (konfirmasi sudah dikerjakan) | Pekerja, Pemilik | |
| 8 | Dashboard: HDP, FCR, kematian, peringatan produksi turun | Pemilik | |
| 9 | Peringatan kesehatan dan tindak lanjut, kirim PDF ke dokter hewan (WhatsApp/email) | Pemilik | |
| 10 | Stok pakan dan penjualan telur | Pemilik | Opsional untuk UAS |
| 11 | Asisten AI tanya jawab peternakan | Pemilik | Opsional untuk UAS |

Brief meminta ruang lingkup yang realistis, jadi untuk UAS disarankan fokus pada fitur 1 sampai 5,
7, 8 dan 9.

## Usulan 10 screen

Satu alur utama yang bisa dicoba dari awal sampai selesai: **pekerja mencatat data dan melapor
ayam sakit secara offline, lalu pemilik melihat peringatan dan mengirim laporan ke dokter hewan.**

| Kode | Screen | Pengguna | Referensi tampilan FYP |
|------|--------|----------|------------------------|
| S01 | Masuk | Semua | `docs/ui/after-v2/login-390.png` |
| S02 | Beranda pekerja (tugas hari ini, pilih kandang, status sinkron) | Pekerja | `worker-home` |
| S03 | Catat harian, langkah Telur | Pekerja | `worker-record` |
| S04 | Catat harian, langkah Pakan, air dan Ayam | Pekerja | `worker-record` |
| S05 | Konfirmasi "Tersimpan di HP" (offline) | Pekerja | |
| S06 | Lapor ayam sakit (gejala, jumlah, foto) | Pekerja | `worker-health-new` |
| S07 | Hasil kemungkinan penyakit + peringatan "bukan diagnosis" | Pekerja | `worker-health` |
| S08 | Biosekuriti: konfirmasi vaksin hari ini | Pekerja | `worker-biosecurity` |
| S09 | Dashboard pemilik (HDP, FCR, kematian, peringatan) | Pemilik | `owner-dashboard` |
| S10 | Detail peringatan kesehatan + kirim PDF ke dokter hewan | Pemilik | `owner-health` |

Cadangan jika perlu lebih dari 10: Stok & Jual (`owner-stock`), Asisten AI (`owner-assistant`).
Desain UAS boleh berangkat dari tampilan FYP, tetapi tetap melalui proses riset, wireframe dan
pengujian sesuai brief.

## Usulan user flow

1. **Catat data harian (offline):** S01 Masuk, S02 Beranda, pilih Kandang 1, S03 Telur,
   S04 Pakan & Ayam, simpan, S05 Tersimpan di HP.
2. **Lapor ayam sakit:** S02 Beranda, S06 Lapor ayam sakit, S07 Kemungkinan penyakit.
3. **Konfirmasi vaksin:** S02 Beranda, S08 Biosekuriti, konfirmasi.
4. **Tindak lanjut pemilik:** S01 Masuk, S09 Dashboard, S10 Detail peringatan, kirim PDF.

## Struktur folder (sesuai luaran di brief)

| Folder | Luaran | Penanggung jawab utama |
|--------|--------|------------------------|
| `01-konsep/` | Dokumen konsep: nama, latar belakang, tujuan, manfaat | Bersama |
| `02-riset-persona/` | Hasil riset sederhana dan user persona | Anggota 1 (Riset & UX) |
| `03-sitemap-userflow/` | Information architecture / sitemap dan user flow | Anggota 1 |
| `04-wireframe/` | Wireframe halaman inti | Anggota 1 |
| `05-design-system/` | Warna, tipografi, ikon, komponen | Anggota 2 (UI & prototype) |
| `06-ui-screens/` | Desain UI minimal 8 sampai 10 screen | Anggota 2 |
| `07-prototype/` | Tautan prototype interaktif Figma | Anggota 2 |
| `08-pengujian/` | Hasil uji ke minimal 3 pengguna dan perbaikan desain | Bersama |
| `09-presentasi/` | Slide presentasi akhir | Bersama |

## Penamaan di Figma

Agar mudah dinilai, susun halaman Figma dengan urutan yang sama:
`01 Konsep`, `02 Riset & Persona`, `03 Sitemap & User Flow`, `04 Wireframe`,
`05 Design System`, `06 UI Screens`, `07 Prototype`. Beri nama frame sesuai kode screen
(`W01 Masuk` untuk wireframe, `S01 Masuk` untuk desain final).

## Kriteria penilaian (dari brief)

| Aspek | Bobot |
|-------|-------|
| Ide dan perumusan masalah | 15% |
| Riset dan pemahaman pengguna | 15% |
| Perancangan UX (struktur informasi, user flow, wireframe) | 15% |
| Kualitas UI (konsistensi, keterbacaan, hierarki visual, kerapian) | 25% |
| Prototype dan pengujian | 20% |
| Dokumentasi dan presentasi | 10% |

Cantumkan sumber aset pihak lain (contoh: ikon Lucide, font Plus Jakarta Sans) di presentasi.

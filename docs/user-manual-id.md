# Panduan Pengguna Sistem Manajemen Peternakan Ayam Petelur (Bahasa Indonesia)

Panduan ringkas ini ditujukan untuk **pekerja kandang** (menggunakan HP Android, tetap bisa dipakai tanpa sinyal internet) dan **pemilik peternakan** (HP atau laptop/komputer).

---

## 1. Masuk ke Aplikasi & Memasang di Layar Utama HP

1. Buka alamat aplikasi melalui Chrome di HP Android (saat ada sinyal internet pertama kali).
2. Ketuk menu Chrome (titik tiga di pojok kanan atas) lalu pilih **Tambahkan ke layar utama / Instal aplikasi** agar ikon aplikasi muncul seperti aplikasi biasa.
3. Masukkan **Username** dan **Password** yang diberikan pemilik peternakan, lalu ketuk **Masuk**.
4. Jika ukuran huruf terasa kurang besar, ketuk tombol **Menu** di pojok kanan atas dan pilih ukuran teks **Besar** atau **Sangat besar**.

![Halaman masuk di HP](manual/01-login-phone.png)

---

## 2. Panduan Pekerja Kandang (Bisa Tanpa Sinyal / Offline)

Setelah masuk satu kali saat ada sinyal, aplikasi akan mengunduh daftar kandang dan model peringatan ke HP. Setelah itu, semua pencatatan harian, laporan ayam sakit, biosekuriti, foto buku, dan catatan suara dapat dilakukan **tanpa sinyal internet**.

### 2.1 Beranda Pekerja

Di halaman Beranda, pekerja dapat melihat:
- Status sinyal & jumlah data yang menunggu dikirim (tombol **Kirim data** di bagian atas).
- Jadwal vaksinasi dan pengobatan hari ini (jika ada).
- Menu cepat: **Catat telur & pakan**, **Lapor ayam sakit**, **Catat kebersihan**, **Foto buku catatan**, dan **Catatan suara**.
- Daftar kandang untuk **Hari ini** atau **Kemarin** beserta status pengiriman data dan peringatan produksi jika ada.

![Beranda pekerja di HP](manual/02-worker-home.png)

### 2.2 Mencatat Data Harian (Telur, Pakan, Ayam Mati/Afkir)

1. Ketuk nama kandang (misalnya **Kandang 1**).
2. Pengisian dibagi menjadi **3 langkah sederhana**:
   - **Langkah 1 — Telur:** Isi jumlah tray penuh dan sisa butir (atau langsung jumlah telur bagus), telur retak, telur kotor, dan telur afkir. Dapat melampirkan foto tray bila diperlukan.
   - **Langkah 2 — Pakan & air:** Batch pakan paling lama yang masih ada stok terpilih otomatis (FIFO). Masukkan pakan dalam kg dan air (opsional).
   - **Langkah 3 — Ayam:** Masukkan jumlah ayam mati, ayam afkir, dan catatan singkat.
3. Ketuk **Simpan**. Data langsung tersimpan aman di HP dan dikirim otomatis saat HP mendapat sinyal.
4. **Peringatan otomatis tanpa sinyal:** Jika produksi telur turun tajam, pakan turun drastis, atau kematian melonjak dibanding kebiasaan 7 hari terakhir, aplikasi langsung menampilkan **Peringatan produksi** dan daftar **kemungkinan penyebab untuk dibahas dengan dokter hewan** (bukan diagnosis).

![Formulir pencatatan harian](manual/03-worker-daily-record.png)

### 2.3 Mencatat Kegiatan Biosekuriti

1. Ketuk tab **Biosekuriti** di bilah bawah.
2. Konfirmasi vaksinasi hari ini (bila ada) di bagian atas.
3. Ketuk **Catat biosekuriti**, pilih jenis kegiatan (Disinfeksi, Bersih-bersih, Ganti air celup kaki, Pengendalian hama, Tamu/Kendaraan masuk, Penanganan ayam mati, Vaksinasi, Lainnya), pilih kandang atau **Seluruh peternakan**, tulis bahan/produk dan catatan, tambahkan foto bukti (opsional), lalu ketuk **Simpan kegiatan**.

![Halaman biosekuriti pekerja](manual/04-worker-biosecurity.png)

### 2.4 Foto Buku Catatan (Opsional — Membutuhkan Internet saat Pembacaan)

1. Ketuk **Foto buku catatan** dari Beranda.
2. Ambil foto halaman buku catatan (bisa dilakukan tanpa sinyal — foto masuk antrean HP).
3. Saat sinyal kembali, server membaca angka dari foto dan menampilkan draf yang **perlu diperiksa**. Angka yang kurang jelas diberi warna kuning (**perlu dicek** / **Tidak terbaca**).
4. Ketuk **Periksa & Simpan ke Catatan Harian**, perbaiki angka yang perlu dibetulkan, lalu ketuk **Simpan**. Tidak ada angka yang tersimpan otomatis tanpa persetujuan pekerja.

![Halaman foto buku catatan](manual/05-worker-notebook.png)

### 2.5 Catatan Suara (Opsional — Maksimal 2 Menit)

1. Ketuk **Catatan suara** dari Beranda.
2. Ketuk **Mulai rekam suara** (membutuhkan izin mikrofon dan koneksi HTTPS/localhost), ucapkan nama kandang, angka telur/pakan/mati, atau gejala ayam dalam Bahasa Indonesia, lalu ketuk **Selesai merekam**.
3. Saat sinyal kembali, aplikasi menampilkan transkrip dan usulan angka/gejala. Pilih **Gunakan ke catatan harian** atau **Gunakan ke laporan ayam**, periksa kembali, lalu ketuk **Simpan**.

![Halaman catatan suara](manual/06-worker-voice.png)

---

## 3. Panduan Pemilik Peternakan

### 3.1 Dashboard Pemilik

Halaman **Dashboard** menampilkan:
- Panel **Perlu perhatian**: stok pakan menipis, vaksinasi terlewat, laporan kesehatan baru, peringatan produksi terbuka, masa henti obat aktif, dan konflik data.
- Ringkasan minggu ini vs minggu lalu: **HDP (%)**, **FCR**, **Kematian (%)**, dan **Telur per hari**.
- Ringkasan **Cuaca 7 hari terakhir** dan informasi **Model deteksi anomali (UC7)** beserta tombol **Latih ulang model**.
- Grafik tren 4 / 12 / 26 minggu per kandang serta tombol **Ekspor CSV** dan **Ekspor PDF**.

![Dashboard pemilik](manual/07-owner-dashboard.png)

### 3.2 Kesehatan & Peringatan Produksi (Untuk Dokter Hewan)

Buka menu **Kesehatan** untuk melihat seluruh peringatan produksi otomatis dan laporan gejala dari pekerja dalam satu kotak masuk.

> **Penting:** Peringatan dan peringkat kemungkinan penyebab **bukan diagnosis** dan tidak pernah memberikan dosis obat. Selalu hubungi dokter hewan.

1. Ketuk peringatan untuk melihat rincian HDP, pakan, kematian, dan daftar **kemungkinan penyebab untuk dibahas dengan dokter hewan**.
2. Gunakan **Bagikan PDF / Unduh PDF / WhatsApp / Email** untuk meneruskan laporan ke dokter hewan.
3. Catat **Saran dokter hewan** (agar pekerja juga dapat melihatnya) dan **Catatan tindak lanjut**.
4. Setelah dokter hewan memastikan penyebabnya (atau menyatakan alarm palsu), isi bagian **Konfirmasi hasil dokter hewan** lalu ketuk **Simpan hasil & tutup peringatan**. Tindakan ini sekaligus melatih ulang model deteksi agar makin akurat.

![Kotak masuk kesehatan dan peringatan pemilik](manual/08-owner-health-alerts.png)

### 3.3 Biosekuriti, Stok Batch Pakan, Penjualan & Pengaturan Peternakan

- **Biosekuriti kandang** (`/pemilik/biosekuriti`): menampilkan kartu **Disinfeksi terakhir N hari lalu** per kandang serta riwayat gabungan kegiatan biosekuriti pekerja dan vaksinasi yang dikonfirmasi.
- **Stok & Jual**: kelola batch pakan (FIFO), timbang ulang stok (opname), pembuangan telur, daftar pembeli, dan penjualan telur. Telur pada masa henti obat otomatis dipisahkan dan tidak bisa dijual.
- **Lainnya -> Atur peternakan**: ubah nama peternakan, alamat, titik lokasi (lintang/bujur untuk data cuaca otomatis), berat telur rata-rata, dan batas peringatan stok pakan.

![Riwayat biosekuriti pemilik](manual/09-owner-biosecurity.png)

### 3.4 Asisten Peternakan (AI — Khusus Pemilik, Membutuhkan Internet)

1. Buka **Asisten AI** (dari menu samping desktop, tombol **Tanya Asisten** di Dashboard, atau menu **Lainnya** di HP).
2. Ketik pertanyaan mengenai produksi telur, pakan, cuaca, biosekuriti, atau peringatan di peternakan Anda (atau pilih contoh pertanyaan cepat).
3. Asisten menjawab berdasarkan data peternakan Anda saja dan menampilkan tautan **Data rujukan** yang dapat diklik. Untuk pertanyaan kesehatan/obat, asisten selalu mengarahkan ke dokter hewan.

![Halaman asisten peternakan](manual/10-owner-assistant.png)

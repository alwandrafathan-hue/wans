# Panduan Website Dashboard Keuangan Agroman

Website ini membaca dan menulis **langsung ke Google Sheet** "Salinan dari Monitoring Agroman 2024". Tidak ada salinan data: apa yang diisi di website langsung masuk ke sheet, dan perubahan di sheet langsung tampil di website setelah klik **⟳ Muat ulang**.

Susunannya sama seperti situs contoh: mesinnya adalah **Aplikasi web Apps Script** (menempel di sheet), lalu boleh dibungkus situs kecil di **Netlify** supaya punya alamat sendiri dan bisa dipasang di HP seperti aplikasi.

## Isi website
| Halaman | Isi |
|---|---|
| 🏠 Beranda | Saldo terakhir, uang masuk/keluar per tahun, pencairan terakhir, arus kas per bulan, pengeluaran per kategori & wilayah, status periode berjalan, transaksi terakhir |
| 💰 Transaksi Kas | Semua isi Monitoring Saldo: cari, filter tahun/bulan/kategori/wilayah, masuk/keluar, unduh CSV, **tambah transaksi** |
| 📦 Pengiriman Berkas | Per periode: diterima / dalam pengiriman / belum dikirim, lama kirim, no. resi, tren 12 periode, **ubah isian** |
| 🧾 Pengajuan | Per periode: pengajuan, koreksi, ACC, sisa sebelumnya, "akan cair" = MAX(0; ACC − Sisa), peringatan ACC > pengajuan |
| 💸 Pencairan | Per periode: ditransfer vs seharusnya (ACC − sisa), tanda cocok / selisih / belum transfer |
| 👤 Per Agroman | Riwayat satu orang: pengajuan, ACC, dicairkan, status berkas per periode, dan transfernya di Monitoring Saldo |

Tombol **＋ Input data** (di HP: tombol bulat ＋) membuka form Pengiriman Berkas, Pengajuan, Pencairan, atau Transaksi Kas. Tombol **＋ Periode baru** menambah kolom periode berikutnya di ketiga tab sekaligus.

Aturan aman tetap sama: sel berumus tidak pernah ditimpa (ditandai "otomatis"), susunan tab tidak diubah, hanya kolom yang diubah di form yang ditulis.

## Langkah 1. Pasang kode di Apps Script (±5 menit)
1. Buka Google Sheet → **Ekstensi → Apps Script** (project "Agroman Input & Dashboard").
2. File **Kode.gs**: ganti seluruh isinya dengan `apps-script/Code.gs` yang baru. (Perubahannya kecil: fungsi `doGet` lama dipindah ke Web.gs, menu dapat 2 item baru, data dashboard membawa nomor baris.)
3. Klik **＋ → Skrip**, beri nama `Web`, tempel isi `apps-script/Web.gs`.
4. Klik **＋ → HTML**, beri nama `App`, tempel isi `apps-script/App.html`.
5. Klik 💾 Simpan.

## Langkah 2. Terbitkan sebagai Aplikasi web
1. Di editor: **Terapkan → Penerapan baru**.
2. ⚙️ Pilih jenis: **Aplikasi web**.
3. Deskripsi: `Website dashboard`. **Jalankan sebagai: Saya**. **Yang memiliki akses: Siapa saja**.
4. **Terapkan** → izinkan akses kalau diminta (Lanjutan → Buka … (tidak aman) → Izinkan; ini normal untuk script sendiri).
5. Salin **URL aplikasi web** (berakhiran `/exec`). Link ini sudah bisa langsung dibuka di browser.

> Kalau nanti kode diubah lagi: **Terapkan → Kelola penerapan → ✏️ Edit → Versi: Versi baru → Terapkan**. Link tetap sama.

## Langkah 3. Pasang PIN (wajib)
"Siapa saja" berarti siapa pun yang tahu link bisa membuka halaman. Karena itu website **terkunci sampai PIN diatur** (tidak menampilkan data sama sekali):
1. Muat ulang Google Sheet → menu **🌈 Agroman → 🔐 Atur PIN website** → tulis PIN (min. 4 karakter).
2. Website akan meminta PIN. Centang "Ingat saya" supaya 30 hari tidak ditanya lagi di perangkat itu.
3. Mengganti PIN membuat semua perangkat harus masuk ulang. Mengosongkan PIN = website terkunci lagi.

## Langkah 4 (opsional). Alamat sendiri + bisa dipasang di HP, lewat Netlify
1. Buka file `situs/config.js`, ganti `TEMPEL_URL_APLIKASI_WEB_DI_SINI` dengan URL `/exec` dari langkah 2.
2. Buka https://app.netlify.com/drop, masuk/daftar gratis, lalu seret **folder `situs`** ke halaman itu.
3. Netlify memberi alamat seperti `nama-acak.netlify.app`. Ganti namanya di **Site configuration → Change site name** (mis. `agroman-keuangan`).
4. Buka alamat itu di HP → muncul ajakan **Pasang aplikasi** (Android/Chrome). Di iPhone: Bagikan → **Tambahkan ke Layar Utama**.

Tanpa Netlify pun website tetap jalan: buka link `/exec` dan simpan sebagai bookmark / "Tambahkan ke layar utama".

## Menu sheet baru
- **🌐 Buka website dashboard**: menampilkan link website.
- **🔐 Atur PIN website**: atur, ganti, atau hapus PIN.

Menu lama (Input cepat, Dashboard, Tambah periode, Warnai judul) tetap ada.

# Panduan Form Pengajuan Anggaran & LPJ Agroman

Form ini menempel di website Monitoring Keuangan Agroman (project Apps Script yang sama, Google Sheet yang sama). Isinya mengikuti dua file Excel yang selama ini dipakai:

| Excel lama | Di form |
|---|---|
| `P - <periode>.xls` (Rencana Kegiatan Kerja) | **🧾 Pengajuan**: rencana kegiatan per tanggal (Pagi/Siang: deskripsi, kabupaten, lokasi, distributor, mitra, menginap) + rencana pengeluaran A–F (BBM, Penginapan, Kirim Berkas, Sewa Kendaraan, Service, Sosialisasi) + kolom ACC |
| `PJ - <periode>.xls` (Realisasi + Bukti PJ) | **📑 LPJ**: realisasi kegiatan (+ centang "ter-upload di SiMakmur"), bukti pengeluaran dengan **foto**, no. resi, dan hitungan Sisa = ACC − bukti |

Aturan di Excel dicek otomatis: BBM maks. Rp 50.000 per struk, penginapan maks. Rp 250.000 per malam, sewa kendaraan otomatis Rp 20.000 × hari, service & sosialisasi wajib konfirmasi PIC, pengajuan setelah tanggal 1 / 16 ditandai **Terlambat**, LPJ setelah akhir periode ditandai **Terlambat**.

## Siapa bisa apa
| Peran | Bisa |
|---|---|
| **Agroman** (petugas lapang) | Mengisi & mengirim pengajuan dan LPJ miliknya sendiri. Bisa mengubah selama masih Draf atau diminta Revisi. |
| **Manager Area** | Melihat agroman di wilayahnya, **menyetujui** (mengisi ACC per item / nilai diakui per bukti), **minta revisi**, atau **menolak** (alasan wajib). |
| **Manajer Operasional** | Melihat semua wilayah, monitoring, unduh CSV, ikut bisa memutuskan, kirim ulang ke Monitoring Pengajuan. |
| **Admin** | Semua akses + boleh mengisi form atas nama agroman. |

Alur status: **Draf → Menunggu persetujuan → Disetujui / Perlu revisi / Ditolak**. Semua aksi tercatat di tab *Form Riwayat*.

## Hubungan dengan monitoring & akuntan
- Saat **pengajuan disetujui**, angka *Pengajuan* dan *Koreksi* (= pengajuan − ACC) otomatis ditulis ke tab **Monitoring Pengajuan** di baris agroman & kolom periode yang sama. Sel berumus (mis. ACC = Pengajuan − Koreksi) tidak ditimpa, jadi rumus Pencairan = MAX(0; ACC − Sisa) tetap jalan.
  Kalau kolom periodenya belum ada, tambahkan periode (menu ➕ / tombol ＋ Periode baru di website), lalu buka pengajuannya dan tekan **↻ Kirim ulang ke Monitoring Pengajuan**.
- Saat **LPJ dikirim** dengan no. resi, *Tgl kirim* dan *No. resi* ditulis ke tab **Pengiriman Berkas** (hanya kalau selnya masih kosong).
- Script akuntan (Jurnal Kas, Rekap, Rekonsiliasi) membaca Monitoring Pengajuan, jadi angka dari form ikut terbaca di sana tanpa perubahan.

## Langkah 1. Tambah file ke Apps Script
Di Google Sheet → **Ekstensi → Apps Script** (project yang sama dengan website dashboard):
1. **Kode.gs**: ganti dengan `apps-script/Code.gs` (hanya menambah 2 item menu).
2. **Web.gs**: ganti dengan `apps-script/Web.gs` (doGet sekarang juga melayani `?page=form`).
3. **＋ → Skrip**, beri nama `Form`, tempel isi `apps-script/Form.gs`.
4. **＋ → HTML**, beri nama `Form`, tempel isi `apps-script/Form.html`.
5. 💾 Simpan.

## Langkah 2. Siapkan tab & pengguna
1. Muat ulang Google Sheet → menu **🌈 Agroman → 📋 Siapkan Form Pengajuan & LPJ** (izinkan akses Drive bila diminta; dipakai untuk menyimpan foto bukti di folder *Bukti LPJ Agroman*).
2. Buka tab **Form Pengguna**. Sudah terisi 10 agroman aktif, 1 Manager Area per wilayah (jatim, jateng, jabar, bali), Manajer Operasional, dan Admin.
   - Ganti nama Manager Area / Manajer Operasional / Admin dengan nama asli.
   - **Wilayah** Manager Area boleh awalan (`jatim` = jatim1–jatim4) atau beberapa dipisah koma (`jatim1,jatim2`). `SEMUA` = semua wilayah.
   - Isi kolom **PIN** (min. 4 karakter) untuk tiap orang. Setelah login pertama, PIN otomatis disandikan (tidak terbaca lagi). Lupa PIN? Tulis PIN baru di sel itu.
   - **Aktif** = `Tidak` untuk menonaktifkan; orang itu langsung keluar dari form.

## Langkah 3. Terapkan versi baru & bagikan link
1. **Terapkan → Kelola penerapan → ✏️ Edit → Versi: Versi baru → Terapkan**. Link /exec tetap sama.
2. Menu **🌈 Agroman → 📋 Link form petugas** menampilkan link form (`…/exec?page=form`). Bagikan ke agroman & manager area; di HP pilih *Tambahkan ke layar utama*.

Website dashboard keuangan (tanpa `?page=form`) tetap memakai PIN website seperti sebelumnya.

## Tips di lapangan
- Isian otomatis dicadangkan di HP. Kalau sinyal putus sebelum tersimpan, saat form dibuka lagi muncul tombol **Pulihkan**.
- Foto bukti dikecilkan otomatis sebelum diunggah (hemat kuota).
- Di LPJ, tombol **📋 Salin dari rencana** mengisi realisasi dari rencana kegiatan pengajuan, tinggal disesuaikan.

## Uji otomatis (untuk pengembang)
`node uji/form.test.js` menjalankan alur lengkap (pengajuan → revisi → setuju → LPJ → setuju) di atas tiruan Google Sheet, termasuk cek hak akses dan penulisan ke Monitoring Pengajuan / Pengiriman Berkas.

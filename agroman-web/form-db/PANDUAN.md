# Form Pengajuan & LPJ Agroman (tersambung ke Agroman Database)

Form ini membaca dan menulis **Agroman Database** (Google Sheet yang juga diisi oleh *Sinkron Drive* dari folder
"Pengajuan UM Agroman 2024"). Jadi:

- Pengajuan & LPJ yang berasal dari file Excel di Drive **ikut tampil** di form (ditandai 📁 *Drive: nama file*).
- Pengajuan & LPJ yang diisi lewat form masuk ke tab yang sama (ditandai 📱 *Form*).
- Login memakai **username & password yang sama** dengan Dashboard Uang Muka & LPJ (tab `Pengguna`).

## Peran

| Tab Pengguna | Di form |
|---|---|
| peran `Petugas` | Agroman: isi pengajuan & LPJ miliknya sendiri |
| peran `Manager` + petugas_id tertentu | Manager Area: lihat & setujui agroman di wilayahnya |
| peran `Manager` + petugas_id `SEMUA` | Manajer Operasional: lihat & setujui semua, monitoring |
| peran `Admin` | Admin: semua, termasuk mengisi atas nama agroman |

Pengguna dengan `aktif` = `Tidak` tidak bisa masuk.

**Aturan revisi:**
- Petugas bisa merevisi pengajuan dan LPJ kapan saja, termasuk yang sudah diajukan atau disetujui (tombol **✏️ Revisi** → **Kirim revisi**).
- Revisi setelah dikirim langsung masuk lagi ke Manager Area sebagai *Diajukan*. ACC lama (atau nilai bukti yang sudah diakui) dibatalkan dan tercatat di Log_Verifikasi, sampai disetujui ulang.
- Manajer tidak mengubah isian petugas. Manajer memonitor, **Minta revisi** dengan catatan, mengisi ACC, lalu **Setujui** atau **Tolak**. Petugas hanya melihat ACC setelah disetujui.

## Tab yang ditulis

| Tab | Isi dari form |
|---|---|
| `Periode` | pengajuan, acc, realisasi, sisa, resi, `file_pengajuan`/`file_lpj` = `Form`, `status_aju`, `status_lpj`, catatan, verifikator, waktu_verif |
| `Pengajuan_Item` | satu baris per item (BBM, Penginapan, Kirim Berkas, Sewa Kendaraan, Service, Sosialisasi, item lain) dengan acc per item |
| `Kegiatan` | `Rencana` (pengajuan) dan `Realisasi` (LPJ), per tanggal & sesi Pagi/Siang |
| `Bukti` | bukti LPJ + foto (`foto_id`). Form menambah kolom `pihak3`, `klaim`, `nilai_diakui` di kanan |
| `Log_Verifikasi` | setiap kirim, setuju, kembalikan, tolak |

Batas biaya dibaca dari tab `Aturan`. Melebihi batas hanya **peringatan**; Manager Area yang menentukan ACC.
Foto bukti disimpan di folder Drive "Foto Bukti LPJ (Form)/<petugas_id>".

## Memasang (sekali saja, ±5 menit)

1. Buka <https://script.new> dengan akun pemilik Agroman Database. Beri nama project "Form Pengajuan & LPJ".
2. Ganti isi `Code.gs` dengan isi **Kode.gs**.
3. Klik ＋ → HTML, beri nama `Form`, tempel isi **Form.html**.
4. Simpan, lalu **Deploy → New deployment → Web app**: *Execute as* = **Me**, *Who has access* = **Anyone**. Izinkan akses Sheets & Drive.
5. Bagikan URL `/exec` ke agroman dan manager.

Kalau ID spreadsheet berubah, isi Script Property `DB_ID` dengan ID baru.

## Catatan

- Form tidak membuat file Excel "P - …xlsx" di folder Drive; datanya langsung masuk ke database.
- Baris dengan `file_pengajuan`/`file_lpj` = `Form` sebaiknya tidak ditimpa oleh Sinkron Drive. Periksa script
  Sinkron Drive bila periode yang sama juga punya file Excel.
- Uji: `node agroman-web/uji/form-db.test.js` (memakai tiruan database).

## Aplikasi di HP Android (PWA): satu untuk petugas, satu untuk manajer

| Folder | Aplikasi | Siapa | Alamat |
|---|---|---|---|
| `agroman-web/situs-form` | **Form Agroman** (hijau) | Petugas (dan Admin) | form-agroman.netlify.app |
| `agroman-web/situs-manajer` | **Agroman Manajer** (ungu) | Manager Area, Manajer Operasional (dan Admin) | agroman-manajer.netlify.app |

Keduanya membuka form yang sama dengan `?app=petugas` / `?app=manajer` (diatur `APP_MODE` di `config.js`).
Petugas yang masuk ke aplikasi manajer, atau manajer yang masuk ke aplikasi petugas, ditolak dengan pesan arah aplikasi yang benar.

1. Isi `URL_FORM` di `config.js` kedua folder dengan URL `/exec` form (langkah 4 di atas).
2. Buka <https://app.netlify.com/drop>, lalu seret folder `situs-form`; ulangi untuk `situs-manajer` sebagai situs terpisah.
3. Ganti nama situs di **Site configuration → Change site name** (`form-agroman`, `agroman-manajer`) dan pastikan aksesnya publik.
4. Bagikan alamat yang sesuai. Di Chrome Android tekan **Pasang aplikasi** (atau menu ⋮ → *Instal aplikasi*).

Data tetap tersimpan di Agroman Database. Kalau form di-deploy ulang dengan URL `/exec` baru, ubah `config.js` lalu unggah ulang folder.
Catatan: Google tetap menampilkan baris kecil "This application was created by a Google Apps Script user" di atas form.

## Buka Dashboard keuangan tanpa login ulang

Di aplikasi manajer (Beranda, Monitoring, dan rincian kartu) ada tombol **💸 Buka Dashboard keuangan**.
Tombol ini meminta tiket sekali pakai (berlaku 2 menit) ke form, lalu membuka Dashboard Uang Muka & LPJ dengan `?sso=<tiket>`.
Dashboard (project Apps Script "Dashboard Agroman") menukar tiket itu ke form lewat `UrlFetchApp` (`?cekTiket=`), lalu membuat sesi 6 jam
untuk username yang sama di tab Pengguna. Kode di dashboard: `masukDariForm_`, `sisipSesi_`, `izinkanSso`, dan `doGet` yang membaca `sso`.
Kalau URL form `/exec` berubah, ubah `FORM_URL` di dashboard; kalau URL dashboard berubah, ubah `DASHBOARD_URL` di `Kode.gs` form.
Dashboard di-deploy dengan akses "Siapa saja yang memiliki Akun Google", jadi HP manajer perlu masuk ke akun Google.

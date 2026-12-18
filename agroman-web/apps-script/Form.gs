/**
 * Agroman – Form Pengajuan Anggaran & LPJ (Pertanggungjawaban)
 * File baru di project Apps Script yang sama (Ekstensi > Apps Script > + > Skrip, beri nama "Form").
 *
 * Alur:
 *   Agroman (petugas lapang)  : isi Pengajuan (rencana kegiatan + rencana pengeluaran) dan LPJ (realisasi + bukti).
 *   Manager Area              : menyetujui / minta revisi / menolak untuk agroman di wilayahnya, mengisi ACC per item.
 *   Manajer Operasional, Admin: melihat semua, monitoring, dan boleh memutuskan juga.
 *
 * Data disimpan di tab baru (dibuat otomatis oleh menu 🌈 Agroman > 📋 Siapkan Form Pengajuan & LPJ):
 *   Form Pengguna, Form Pengajuan, Form LPJ, Form Kegiatan, Form Bukti LPJ, Form Riwayat.
 * Tab lama tidak diubah susunannya. Saat Pengajuan disetujui, angka Pengajuan/Koreksi/ACC ditulis ke
 * Monitoring Pengajuan (sel berumus dilewati, sama seperti form lama). Saat LPJ dikirim dengan no. resi,
 * Tgl kirim & No. resi ditulis ke Pengiriman Berkas bila selnya masih kosong.
 */

var FORM_JUDUL = 'Form Pengajuan & LPJ Agroman';

var FORM_TAB = {
  pengguna: 'Form Pengguna', pengajuan: 'Form Pengajuan', lpj: 'Form LPJ',
  kegiatan: 'Form Kegiatan', bukti: 'Form Bukti LPJ', riwayat: 'Form Riwayat'
};

/** Rencana pengeluaran, sama dengan bagian bawah file "P - <periode>.xls". */
var FORM_ITEM = [
  { k: 'A', nama: 'BBM', satuan: 'Paket', ket: 'Maksimal per struk Rp 50.000', maksStruk: 50000 },
  { k: 'B', nama: 'Penginapan', satuan: 'Malam', ket: 'Maksimal Rp 250.000 per malam', maksSatuan: 250000 },
  { k: 'C', nama: 'Kirim Berkas', satuan: 'Paket', ket: '' },
  { k: 'D', nama: 'Sewa Kendaraan', satuan: 'Hari', ket: 'Rp 20.000 per hari', tarif: 20000 },
  { k: 'E', nama: 'Service Kendaraan', satuan: 'Paket', ket: 'Konfirmasikan PIC terlebih dahulu', pic: true },
  { k: 'F', nama: 'Sosialisasi', satuan: 'Titik', ket: 'Konfirmasikan PIC terlebih dahulu', pic: true }
];

var FORM_PERAN = { agroman: 'Agroman', ma: 'Manager Area', ops: 'Manajer Operasional', admin: 'Admin' };

var FORM_KOLOM = {
  pengguna: ['Nama', 'Peran', 'Wilayah', 'PIN', 'Aktif', 'Catatan'],
  pengajuan: ['ID', 'Periode', 'Agroman', 'Wilayah', 'Status', 'Dibuat', 'Diajukan', 'Terlambat']
    .concat(FORM_ITEM.reduce(function (a, it) { return a.concat([it.k + ' Jumlah', it.k + ' Biaya', it.k + ' ACC']); }, []))
    .concat(['Konfirmasi PIC', 'Total Pengajuan', 'Total ACC', 'Catatan Agroman', 'Diputuskan Oleh', 'Tgl Keputusan', 'Catatan Approval', 'Ke Monitoring']),
  lpj: ['ID', 'Periode', 'Agroman', 'Wilayah', 'Status', 'Dibuat', 'Diajukan', 'Terlambat', 'ID Pengajuan', 'ACC Pengajuan',
    'Total Bukti', 'Total Diakui', 'Sisa', 'No Resi', 'Tgl Kirim Berkas', 'Catatan Agroman', 'Diputuskan Oleh', 'Tgl Keputusan', 'Catatan Approval', 'Ke Monitoring'],
  kegiatan: ['ID Form', 'Jenis', 'Tanggal', 'Sesi', 'Deskripsi Kegiatan', 'Kabupaten', 'Lokasi', 'Distributor', 'Mitra', 'Menginap', 'Upload SiMakmur'],
  bukti: ['ID Form', 'No', 'Tanggal', 'Kategori', 'Keterangan Pengeluaran', 'Nilai', 'Lokasi', 'Keterangan', 'Foto', 'Data Pihak 3 Lengkap', 'Klaim', 'Nilai Diakui'],
  riwayat: ['Waktu', 'Pengguna', 'Peran', 'Aksi', 'ID', 'Detail']
};

var KATEGORI_BUKTI = ['BBM', 'Penginapan', 'Kirim Berkas', 'Sewa Kendaraan', 'Service Kendaraan', 'Sosialisasi', 'Lainnya'];

/* ======================= Menu sheet ======================= */

/** Menu: buat tab-tab form (aman dijalankan ulang) dan isi pengguna awal dari daftar agroman aktif. */
function siapkanForm() {
  var log = [];
  Object.keys(FORM_TAB).forEach(function (k) { if (pastikanTab_(k)) log.push('Tab dibuat: ' + FORM_TAB[k]); });
  var t = tabel_('pengguna');
  if (!t.rows.length) {
    var baru = [['Admin', FORM_PERAN.admin, 'SEMUA', '', 'Ya', 'Ganti nama & PIN. PIN otomatis disandikan setelah login pertama.'],
      ['Manajer Operasional', FORM_PERAN.ops, 'SEMUA', '', 'Ya', 'Ganti nama & PIN']];
    var wil = {};
    (typeof AGROMAN_AKTIF !== 'undefined' ? AGROMAN_AKTIF : []).forEach(function (a) {
      baru.push([a.nama, FORM_PERAN.agroman, a.area, '', 'Ya', '']);
      wil[a.area.replace(/\d+$/, '')] = 1;
    });
    Object.keys(wil).forEach(function (w) {
      baru.push(['Manager Area ' + w.toUpperCase(), FORM_PERAN.ma, w, '', 'Ya', 'Ganti nama. Wilayah boleh awalan (jatim = jatim1..4) atau dipisah koma.']);
    });
    t.sh.getRange(2, 1, baru.length, baru[0].length).setValues(baru);
    log.push('Pengguna awal ditulis: ' + baru.length + ' baris. Isi kolom PIN untuk setiap pengguna.');
  }
  try {
    var rule = SpreadsheetApp.newDataValidation().requireValueInList(objVals_(FORM_PERAN), true).build();
    t.sh.getRange(2, 2, Math.max(1, t.sh.getMaxRows() - 1), 1).setDataValidation(rule);
  } catch (e) { /* validasi opsional */ }
  var msg = log.length ? log.join('\n') : 'Semua tab form sudah ada. Tidak ada yang diubah.';
  try {
    SpreadsheetApp.getUi().alert('📋 Form Pengajuan & LPJ', msg + '\n\nLangkah berikutnya: isi PIN tiap pengguna di tab "' + FORM_TAB.pengguna +
      '", lalu bagikan link dari menu 🌈 Agroman > 📋 Link form petugas.', SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) { Logger.log(msg); }
  return log;
}

/** Menu: tampilkan link form untuk petugas. */
function bukaForm() {
  var url = ScriptApp.getService().getUrl();
  var ui = SpreadsheetApp.getUi();
  if (!url) { ui.alert('Aplikasi web belum diterapkan. Lihat PANDUAN-FORM.md langkah 2.'); return; }
  url += '?page=form';
  ui.showModalDialog(HtmlService.createHtmlOutput(
    '<div style="font-family:Arial;padding:6px 4px;font-size:14px"><p>Link Form Pengajuan & LPJ (bagikan ke agroman dan manager area):</p>' +
    '<p><a href="' + url + '" target="_blank" style="color:#2e7dff;font-weight:bold;word-break:break-all">' + url + '</a></p>' +
    '<p style="color:#667085;font-size:12px">Masuk memakai Nama + PIN dari tab "' + FORM_TAB.pengguna + '".</p></div>'
  ).setWidth(480).setHeight(200), '📋 Form Pengajuan & LPJ');
}

/* ======================= Tabel sederhana ======================= */

function objVals_(o) { return Object.keys(o).map(function (k) { return o[k]; }); }

/** Buat tab bila belum ada; tambahkan kolom judul yang kurang di kanan. Mengembalikan true bila tab baru dibuat. */
function pastikanTab_(key) {
  var ss = SpreadsheetApp.getActive(), nama = FORM_TAB[key], sh = ss.getSheetByName(nama), baru = false;
  if (!sh) {
    sh = ss.insertSheet(nama);
    sh.getRange(1, 1, 1, FORM_KOLOM[key].length).setValues([FORM_KOLOM[key]]);
    try {
      sh.getRange(1, 1, 1, FORM_KOLOM[key].length).setFontWeight('bold').setBackground('#1F3A5F').setFontColor('#ffffff');
      sh.setFrozenRows(1);
      sh.setTabColor('#2e7dff');
    } catch (e) { /* tampilan saja */ }
    baru = true;
  } else {
    var lastCol = Math.max(1, sh.getLastColumn());
    var head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
    var kurang = FORM_KOLOM[key].filter(function (h) { return head.indexOf(h) < 0; });
    if (kurang.length) sh.getRange(1, head.filter(String).length + 1, 1, kurang.length).setValues([kurang]);
  }
  return baru;
}

function tabel_(key) {
  var sh = SpreadsheetApp.getActive().getSheetByName(FORM_TAB[key]);
  if (!sh) throw new Error('Tab "' + FORM_TAB[key] + '" belum ada. Pemilik sheet: menu 🌈 Agroman → 📋 Siapkan Form Pengajuan & LPJ.');
  var all = sh.getDataRange().getValues();
  var head = (all[0] || []).map(String);
  var rows = [];
  for (var i = 1; i < all.length; i++) {
    if (all[i].every(function (x) { return x === '' || x === null; })) continue;
    var o = { _row: i + 1 };
    head.forEach(function (h, j) { if (h) o[h] = all[i][j]; });
    rows.push(o);
  }
  return { sh: sh, head: head, rows: rows };
}

function barisDari_(t, o) { return t.head.map(function (h) { return o[h] === undefined || o[h] === null ? '' : o[h]; }); }

function tambahBaris_(t, o) { t.sh.appendRow(barisDari_(t, o)); }

function ubahBaris_(t, o) { t.sh.getRange(o._row, 1, 1, t.head.length).setValues([barisDari_(t, o)]); }

/** Ganti semua baris anak (kegiatan / bukti) milik satu form. */
function gantiAnak_(key, idForm, jenis, list) {
  var t = tabel_(key);
  var hapus = t.rows.filter(function (r) { return r['ID Form'] === idForm && (!jenis || r.Jenis === jenis); })
    .map(function (r) { return r._row; }).sort(function (a, b) { return b - a; });
  hapus.forEach(function (r) { t.sh.deleteRow(r); });
  if (!list.length) return;
  var data = list.map(function (o) { o['ID Form'] = idForm; if (jenis) o.Jenis = jenis; return barisDari_(t, o); });
  var start = Math.max(1, t.sh.getLastRow()) + 1;
  t.sh.getRange(start, 1, data.length, t.head.length).setValues(data);
}

function riwayat_(u, aksi, id, detail) {
  try {
    tambahBaris_(tabel_('riwayat'), { 'Waktu': new Date(), 'Pengguna': u.nama, 'Peran': u.peran, 'Aksi': aksi, 'ID': id, 'Detail': detail || '' });
  } catch (e) { Logger.log('riwayat: ' + e); }
}

/* ======================= Periode & tanggal ======================= */

function tz_() { return Session.getScriptTimeZone(); }
function fmt_(d, p) { return d instanceof Date ? Utilities.formatDate(d, tz_(), p || 'yyyy-MM-dd') : (d === undefined || d === null ? '' : String(d)); }
function tglDari_(s) {
  if (s instanceof Date) return s;
  var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : '';
}
function angka_(v) { var n = Number(String(v === undefined || v === null ? '' : v).replace(/[^\d-]/g, '')); return isFinite(n) ? n : 0; }

function parsePeriode_(label) {
  var m = String(label || '').trim().match(/^(\S+)\s+(I|II)\s+(\d{4})$/i);
  if (!m) throw new Error('Periode tidak dikenal: ' + label);
  var bl = NAMA_BULAN.map(function (b) { return b.toLowerCase(); }).indexOf(m[1].toLowerCase());
  if (bl < 0) throw new Error('Bulan tidak dikenal: ' + m[1]);
  return { y: Number(m[3]), m: bl, h: m[2].toUpperCase() === 'I' ? 1 : 2 };
}

/** Tanggal awal & akhir periode: I = 1–15, II = 16–akhir bulan. */
function batasPeriode_(label) {
  var p = parsePeriode_(label);
  var awal = new Date(p.y, p.m, p.h === 1 ? 1 : 16);
  var akhir = p.h === 1 ? new Date(p.y, p.m, 15) : new Date(p.y, p.m + 1, 0);
  return { awal: awal, akhir: akhir };
}

function daftarPeriodeForm_() {
  var d = new Date(), p = { y: d.getFullYear(), m: d.getMonth(), h: d.getDate() <= 15 ? 1 : 2 };
  for (var i = 0; i < 6; i++) p = p.h === 2 ? { y: p.y, m: p.m, h: 1 } : (p.m === 0 ? { y: p.y - 1, m: 11, h: 2 } : { y: p.y, m: p.m - 1, h: 2 });
  var out = [];
  for (i = 0; i < 9; i++) { out.push(labelPeriode_(p)); p = berikut_(p); }
  return out.reverse();
}

/* ======================= Pengguna & sesi ======================= */

function formRahasia_() {
  var pr = PropertiesService.getScriptProperties(), s = pr.getProperty('FORM_RAHASIA');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); pr.setProperty('FORM_RAHASIA', s); }
  return s;
}
function formTanda_(teks) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(String(teks), formRahasia_())).replace(/=+$/, '');
}
function hashPin_(pin) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, formRahasia_() + '|' + String(pin).trim());
  return 'h:' + Utilities.base64Encode(b);
}

function kodePeran_(teks) {
  var s = String(teks || '').toLowerCase();
  if (/admin/.test(s)) return 'admin';
  if (/operasional|ops/.test(s)) return 'ops';
  if (/manager|manajer/.test(s) && /area/.test(s)) return 'ma';
  if (/agroman|petugas/.test(s)) return 'agroman';
  return '';
}

function penggunaAktif_() {
  return tabel_('pengguna').rows.filter(function (r) {
    return String(r.Nama).trim() && !/^(tidak|no|n|0|false)$/i.test(String(r.Aktif).trim()) && kodePeran_(r.Peran);
  });
}

function infoPengguna_(r) {
  var w = String(r.Wilayah || '').toLowerCase().split(/[,;]/).map(function (x) { return x.replace(/\s+/g, ''); }).filter(String);
  return { nama: String(r.Nama).trim(), peran: kodePeran_(r.Peran), peranLabel: FORM_PERAN[kodePeran_(r.Peran)], wilayah: w };
}

function cariPengguna_(nama) {
  var n = String(nama || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return penggunaAktif_().filter(function (r) { return String(r.Nama).trim().toLowerCase().replace(/\s+/g, ' ') === n; })[0];
}

function sesi_(token) {
  var a = String(token || '').split('.');
  if (a.length !== 3 || !(Number(a[0]) > Date.now())) throw new Error('SESI_HABIS');
  var nama = Utilities.newBlob(Utilities.base64DecodeWebSafe(a[1])).getDataAsString();
  if (formTanda_(a[0] + '|' + nama) !== a[2]) throw new Error('SESI_HABIS');
  var r = cariPengguna_(nama);
  if (!r) throw new Error('SESI_HABIS');   // dinonaktifkan / dihapus = langsung keluar
  return infoPengguna_(r);
}

function wilayahCocok_(u, wil) {
  if (u.peran === 'admin' || u.peran === 'ops') return true;
  var w = String(wil || '').toLowerCase().replace(/\s+/g, '');
  if (u.peran === 'agroman') return false;
  return u.wilayah.some(function (x) { return x === 'semua' || (x && w.indexOf(x) === 0); });
}
function bolehLihat_(u, rec) { return u.peran === 'agroman' ? String(rec.Agroman).trim().toLowerCase() === u.nama.toLowerCase() : wilayahCocok_(u, rec.Wilayah); }
function bolehUbah_(u, rec) {
  if (rec.Status !== 'Draft' && rec.Status !== 'Revisi') return false;
  return u.peran === 'admin' || (u.peran === 'agroman' && bolehLihat_(u, rec));
}
function bolehPutus_(u, rec) {
  return rec.Status === 'Diajukan' && (u.peran === 'admin' || u.peran === 'ops' || (u.peran === 'ma' && wilayahCocok_(u, rec.Wilayah)));
}

/* ======================= API: masuk & data ======================= */

function formInfo() {
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { url = ''; }
  return { judul: FORM_JUDUL, item: FORM_ITEM, kategori: KATEGORI_BUKTI, periode: daftarPeriodeForm_(), sekarang: periodeSekarang_(), dashboardUrl: url };
}

function formMasuk(nama, pin, ingat) {
  var t = tabel_('pengguna');
  var r = cariPengguna_(nama);
  var p = String(pin || '').trim();
  var simpan = r ? String(r.PIN || '').trim() : '';
  var cocok = r && simpan && p.length >= 4 && (simpan.indexOf('h:') === 0 ? simpan === hashPin_(p) : simpan === p);
  if (!cocok) { Utilities.sleep(1000); throw new Error(r && !simpan ? 'PIN belum diatur untuk nama ini. Hubungi admin.' : 'Nama atau PIN salah.'); }
  if (simpan.indexOf('h:') !== 0) { r.PIN = hashPin_(p); ubahBaris_(t, r); }   // sandikan PIN polos
  var u = infoPengguna_(r);
  var exp = Date.now() + (ingat ? 30 : 1) * 24 * 3600 * 1000;
  var namaEnc = Utilities.base64EncodeWebSafe(u.nama);
  return { token: exp + '.' + namaEnc + '.' + formTanda_(exp + '|' + u.nama), exp: exp, user: u };
}

function ringkasPengajuan_(r) {
  return { id: r.ID, jenis: 'pengajuan', periode: r.Periode, agroman: r.Agroman, wilayah: r.Wilayah, status: r.Status,
    diajukan: fmt_(r.Diajukan, 'yyyy-MM-dd HH:mm'), terlambat: r.Terlambat === 'Ya',
    total: angka_(r['Total Pengajuan']), acc: angka_(r['Total ACC']), oleh: r['Diputuskan Oleh'] || '',
    tglPutus: fmt_(r['Tgl Keputusan'], 'yyyy-MM-dd HH:mm'), catatan: r['Catatan Approval'] || '', monitoring: r['Ke Monitoring'] || '' };
}
function ringkasLpj_(r) {
  return { id: r.ID, jenis: 'lpj', periode: r.Periode, agroman: r.Agroman, wilayah: r.Wilayah, status: r.Status,
    diajukan: fmt_(r.Diajukan, 'yyyy-MM-dd HH:mm'), terlambat: r.Terlambat === 'Ya', idPengajuan: r['ID Pengajuan'] || '',
    accPengajuan: angka_(r['ACC Pengajuan']), total: angka_(r['Total Bukti']), diakui: angka_(r['Total Diakui']), sisa: angka_(r.Sisa),
    resi: r['No Resi'] || '', oleh: r['Diputuskan Oleh'] || '', tglPutus: fmt_(r['Tgl Keputusan'], 'yyyy-MM-dd HH:mm'),
    catatan: r['Catatan Approval'] || '', monitoring: r['Ke Monitoring'] || '' };
}

/** Semua yang boleh dilihat pengguna ini. */
function formData(token) {
  var u = sesi_(token);
  var agroman = penggunaAktif_().filter(function (r) { return kodePeran_(r.Peran) === 'agroman'; })
    .map(function (r) { return { nama: String(r.Nama).trim(), wilayah: String(r.Wilayah || '').trim() }; })
    .filter(function (a) { return bolehLihat_(u, { Agroman: a.nama, Wilayah: a.wilayah }); });
  return {
    user: u,
    agroman: agroman,
    pengajuan: tabel_('pengajuan').rows.filter(function (r) { return bolehLihat_(u, r); }).map(ringkasPengajuan_),
    lpj: tabel_('lpj').rows.filter(function (r) { return bolehLihat_(u, r); }).map(ringkasLpj_),
    periode: daftarPeriodeForm_(), sekarang: periodeSekarang_(),
    diperbarui: fmt_(new Date(), 'd MMM yyyy HH:mm')
  };
}

function cariForm_(key, id) {
  var t = tabel_(key);
  var r = t.rows.filter(function (x) { return x.ID === id; })[0];
  if (!r) throw new Error('Form tidak ditemukan (mungkin sudah dihapus).');
  return { t: t, r: r };
}

function anak_(key, id, jenis) {
  return tabel_(key).rows.filter(function (r) { return r['ID Form'] === id && (!jenis || r.Jenis === jenis); });
}

function kegiatanKeKlien_(list) {
  return list.map(function (k) {
    return { tanggal: fmt_(k.Tanggal), sesi: k.Sesi, deskripsi: k['Deskripsi Kegiatan'], kabupaten: k.Kabupaten, lokasi: k.Lokasi,
      distributor: k.Distributor, mitra: k.Mitra, menginap: k.Menginap, simakmur: k['Upload SiMakmur'] };
  });
}

/** Isi lengkap satu form (untuk dibuka / diperiksa). */
function formAmbil(token, jenis, id) {
  var u = sesi_(token);
  var key = jenis === 'lpj' ? 'lpj' : 'pengajuan';
  var f = cariForm_(key, id), r = f.r;
  if (!bolehLihat_(u, r)) throw new Error('Tidak punya akses ke form ini.');
  var out = key === 'lpj' ? ringkasLpj_(r) : ringkasPengajuan_(r);
  out.catatanAgroman = r['Catatan Agroman'] || '';
  out.bolehUbah = bolehUbah_(u, r);
  out.bolehPutus = bolehPutus_(u, r);
  if (key === 'pengajuan') {
    out.item = FORM_ITEM.map(function (it) {
      return { k: it.k, jumlah: angka_(r[it.k + ' Jumlah']), biaya: angka_(r[it.k + ' Biaya']), acc: r[it.k + ' ACC'] === '' ? null : angka_(r[it.k + ' ACC']) };
    });
    out.konfirmasiPic = r['Konfirmasi PIC'] === 'Ya';
    out.kegiatan = kegiatanKeKlien_(anak_('kegiatan', id, 'Rencana'));
  } else {
    out.noResi = r['No Resi'] || '';
    out.tglKirim = fmt_(r['Tgl Kirim Berkas']);
    out.kegiatan = kegiatanKeKlien_(anak_('kegiatan', id, 'Realisasi'));
    out.bukti = anak_('bukti', id).sort(function (a, b) { return angka_(a.No) - angka_(b.No); }).map(function (b) {
      return { no: angka_(b.No), tanggal: fmt_(b.Tanggal), kategori: b.Kategori, uraian: b['Keterangan Pengeluaran'], nilai: angka_(b.Nilai),
        lokasi: b.Lokasi, keterangan: b.Keterangan, foto: b.Foto, pihak3: b['Data Pihak 3 Lengkap'] === 'Ya',
        klaim: b.Klaim || '', diakui: b['Nilai Diakui'] === '' ? null : angka_(b['Nilai Diakui']) };
    });
  }
  return out;
}

/** Rencana kegiatan dari Pengajuan, untuk mengisi awal LPJ. */
function formRencanaUntukLpj(token, agroman, periode) {
  var u = sesi_(token);
  var p = tabel_('pengajuan').rows.filter(function (r) { return r.Periode === periode && String(r.Agroman).trim() === String(agroman).trim(); })[0];
  if (!p || !bolehLihat_(u, p)) return null;
  return { id: p.ID, status: p.Status, acc: angka_(p['Total ACC']), total: angka_(p['Total Pengajuan']), kegiatan: kegiatanKeKlien_(anak_('kegiatan', p.ID, 'Rencana')) };
}

/* ======================= API: simpan ======================= */

function idBaru_(awal) { return awal + '-' + Utilities.formatDate(new Date(), tz_(), 'yyMMddHHmmss') + '-' + Math.floor(Math.random() * 900 + 100); }

/** Siapkan / temukan baris form untuk (jenis, agroman, periode). Satu agroman = satu form per periode. */
function siapkanBaris_(u, key, d) {
  var t = tabel_(key), r;
  if (d.id) {
    r = t.rows.filter(function (x) { return x.ID === d.id; })[0];
    if (!r) throw new Error('Form tidak ditemukan.');
    if (!bolehUbah_(u, r)) throw new Error('Form ini sudah ' + String(r.Status).toLowerCase() + ' dan tidak bisa diubah lagi.');
    return { t: t, r: r, baru: false };
  }
  var nama = u.peran === 'agroman' ? u.nama : String(d.agroman || '').trim();
  if (u.peran !== 'agroman' && u.peran !== 'admin') throw new Error('Hanya agroman (atau admin) yang mengisi form.');
  var ag = cariPengguna_(nama);
  if (!ag || kodePeran_(ag.Peran) !== 'agroman') throw new Error('Pilih nama agroman.');
  parsePeriode_(d.periode);
  var ada = t.rows.filter(function (x) { return x.Periode === d.periode && String(x.Agroman).trim().toLowerCase() === nama.toLowerCase(); })[0];
  if (ada) throw new Error((key === 'lpj' ? 'LPJ' : 'Pengajuan') + ' ' + nama + ' untuk ' + d.periode + ' sudah ada. Buka dari daftar.');
  r = { ID: idBaru_(key === 'lpj' ? 'LPJ' : 'PGJ'), Periode: d.periode, Agroman: nama, Wilayah: String(ag.Wilayah || '').trim(), Status: 'Draft', Dibuat: new Date() };
  return { t: t, r: r, baru: true };
}

function kegiatanDariKlien_(list, periode, realisasi) {
  var b = batasPeriode_(periode);
  return (list || []).filter(function (k) {
    return String(k.deskripsi || k.kabupaten || k.lokasi || k.distributor || k.mitra || '').trim();
  }).map(function (k) {
    var tg = tglDari_(k.tanggal);
    if (!tg || tg < b.awal || tg > b.akhir) throw new Error('Tanggal kegiatan ' + (k.tanggal || '(kosong)') + ' di luar periode ' + periode + '.');
    return { 'Tanggal': tg, 'Sesi': k.sesi === 'Siang' ? 'Siang' : 'Pagi', 'Deskripsi Kegiatan': String(k.deskripsi || '').trim(),
      'Kabupaten': String(k.kabupaten || '').trim(), 'Lokasi': String(k.lokasi || '').trim(), 'Distributor': String(k.distributor || '').trim(),
      'Mitra': String(k.mitra || '').trim(), 'Menginap': k.menginap ? 'Ya' : 'Tidak', 'Upload SiMakmur': realisasi ? (k.simakmur ? 'Ya' : 'Belum') : '' };
  });
}

/** Cek aturan di file Excel. Mengembalikan daftar masalah (kosong = lolos). */
function cekPengajuan_(item, konfirmasiPic) {
  var e = [];
  FORM_ITEM.forEach(function (it, i) {
    var x = item[i];
    if (x.biaya < 0 || x.jumlah < 0) e.push(it.nama + ': angka tidak boleh minus.');
    if (x.biaya > 0 && !x.jumlah) e.push(it.nama + ': isi jumlah ' + it.satuan.toLowerCase() + '.');
    if (it.maksSatuan && x.biaya > x.jumlah * it.maksSatuan) e.push(it.nama + ': maksimal Rp ' + it.maksSatuan.toLocaleString('id-ID') + ' per ' + it.satuan.toLowerCase() + '.');
    if (it.tarif && x.biaya !== x.jumlah * it.tarif) e.push(it.nama + ': biaya harus ' + x.jumlah + ' × Rp ' + it.tarif.toLocaleString('id-ID') + '.');
    if (it.pic && x.biaya > 0 && !konfirmasiPic) e.push(it.nama + ': centang "Sudah konfirmasi PIC".');
  });
  return e;
}

/**
 * Simpan Pengajuan. d = { id?, agroman?, periode, item:[{jumlah,biaya}], konfirmasiPic, kegiatan:[...], catatan }.
 * kirim = true untuk mengajukan ke Manager Area.
 */
function formSimpanPengajuan(token, d, kirim) {
  var u = sesi_(token);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var s = siapkanBaris_(u, 'pengajuan', d || {}), r = s.r;
    var item = FORM_ITEM.map(function (it, i) {
      var x = (d.item || [])[i] || {};
      var jumlah = angka_(x.jumlah), biaya = it.tarif ? jumlah * it.tarif : angka_(x.biaya);
      return { jumlah: jumlah, biaya: biaya };
    });
    var keg = kegiatanDariKlien_(d.kegiatan, r.Periode, false);
    if (kirim) {
      var e = cekPengajuan_(item, !!d.konfirmasiPic);
      if (!keg.length) e.push('Isi minimal satu rencana kegiatan.');
      if (!item.some(function (x) { return x.biaya > 0; })) e.push('Isi minimal satu rencana pengeluaran.');
      if (e.length) throw new Error(e.join('\n'));
    }
    var total = 0;
    FORM_ITEM.forEach(function (it, i) { r[it.k + ' Jumlah'] = item[i].jumlah; r[it.k + ' Biaya'] = item[i].biaya; r[it.k + ' ACC'] = ''; total += item[i].biaya; });
    r['Total Pengajuan'] = total; r['Total ACC'] = '';
    r['Konfirmasi PIC'] = d.konfirmasiPic ? 'Ya' : '';
    r['Catatan Agroman'] = String(d.catatan || '').trim();
    if (kirim) {
      r.Status = 'Diajukan'; r.Diajukan = new Date();
      r.Terlambat = r.Diajukan > new Date(batasPeriode_(r.Periode).awal.getTime() + 24 * 3600 * 1000) ? 'Ya' : 'Tidak';
    }
    if (s.baru) tambahBaris_(s.t, r); else ubahBaris_(s.t, r);
    gantiAnak_('kegiatan', r.ID, 'Rencana', keg);
    riwayat_(u, kirim ? 'Ajukan pengajuan' : 'Simpan draf pengajuan', r.ID, r.Agroman + ' / ' + r.Periode + ' / Rp ' + total.toLocaleString('id-ID'));
    return { id: r.ID, status: r.Status };
  } finally { lock.releaseLock(); }
}

/**
 * Simpan LPJ. d = { id?, agroman?, periode, kegiatan:[...], bukti:[{tanggal,kategori,uraian,nilai,lokasi,keterangan,foto,pihak3}], noResi, tglKirim, catatan }.
 */
function formSimpanLpj(token, d, kirim) {
  var u = sesi_(token);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var s = siapkanBaris_(u, 'lpj', d || {}), r = s.r;
    var b = batasPeriode_(r.Periode);
    var bukti = (d.bukti || []).filter(function (x) { return angka_(x.nilai) || String(x.uraian || '').trim(); }).map(function (x, i) {
      var tg = tglDari_(x.tanggal);
      return { 'No': i + 1, 'Tanggal': tg, 'Kategori': KATEGORI_BUKTI.indexOf(x.kategori) >= 0 ? x.kategori : 'Lainnya',
        'Keterangan Pengeluaran': String(x.uraian || '').trim(), 'Nilai': angka_(x.nilai), 'Lokasi': String(x.lokasi || '').trim(),
        'Keterangan': String(x.keterangan || '').trim(), 'Foto': String(x.foto || '').trim(), 'Data Pihak 3 Lengkap': x.pihak3 ? 'Ya' : '', 'Klaim': '', 'Nilai Diakui': '' };
    });
    var keg = kegiatanDariKlien_(d.kegiatan, r.Periode, true);
    if (kirim) {
      var e = [];
      if (!keg.length) e.push('Isi minimal satu realisasi kegiatan.');
      bukti.forEach(function (x) {
        var n = 'Bukti no. ' + x.No;
        if (!x.Tanggal) e.push(n + ': isi tanggal.');
        else if (x.Tanggal < b.awal || x.Tanggal > b.akhir) e.push(n + ': tanggal di luar periode ' + r.Periode + '.');
        if (!(x.Nilai > 0)) e.push(n + ': isi nilai (Rp).');
        if (!x['Keterangan Pengeluaran']) e.push(n + ': isi keterangan pengeluaran.');
        if (!x.Foto) e.push(n + ': unggah foto bukti.');
      });
      if (e.length) throw new Error(e.join('\n'));
    }
    var p = tabel_('pengajuan').rows.filter(function (x) { return x.Periode === r.Periode && String(x.Agroman).trim() === String(r.Agroman).trim(); })[0];
    var acc = p && p.Status === 'Disetujui' ? angka_(p['Total ACC']) : 0;
    var total = bukti.reduce(function (a, x) { return a + x.Nilai; }, 0);
    r['ID Pengajuan'] = p ? p.ID : '';
    r['ACC Pengajuan'] = acc;
    r['Total Bukti'] = total; r['Total Diakui'] = ''; r.Sisa = acc - total;
    r['No Resi'] = String(d.noResi || '').trim();
    r['Tgl Kirim Berkas'] = tglDari_(d.tglKirim);
    r['Catatan Agroman'] = String(d.catatan || '').trim();
    if (kirim) {
      r.Status = 'Diajukan'; r.Diajukan = new Date();
      r.Terlambat = r.Diajukan > new Date(b.akhir.getTime() + 24 * 3600 * 1000) ? 'Ya' : 'Tidak';
    }
    var ket = '';
    if (kirim && r['No Resi']) { ket = keBerkas_(r); r['Ke Monitoring'] = ket; }
    if (s.baru) tambahBaris_(s.t, r); else ubahBaris_(s.t, r);
    gantiAnak_('kegiatan', r.ID, 'Realisasi', keg);
    gantiAnak_('bukti', r.ID, null, bukti);
    riwayat_(u, kirim ? 'Kirim LPJ' : 'Simpan draf LPJ', r.ID, r.Agroman + ' / ' + r.Periode + ' / bukti Rp ' + total.toLocaleString('id-ID') + (ket ? ' / ' + ket : ''));
    return { id: r.ID, status: r.Status, berkas: ket };
  } finally { lock.releaseLock(); }
}

/** Unggah satu foto bukti (dataURL JPEG/PNG) ke folder Drive "Bukti LPJ Agroman". */
function formUnggahFoto(token, namaFile, dataUrl) {
  var u = sesi_(token);
  var m = String(dataUrl || '').match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) throw new Error('File harus berupa foto (JPG/PNG).');
  var bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 8 * 1024 * 1024) throw new Error('Foto terlalu besar (maks 8 MB).');
  var pr = PropertiesService.getScriptProperties(), fid = pr.getProperty('FORM_FOLDER'), folder = null;
  if (fid) { try { folder = DriveApp.getFolderById(fid); } catch (e) { folder = null; } }
  if (!folder) { folder = DriveApp.createFolder('Bukti LPJ Agroman'); pr.setProperty('FORM_FOLDER', folder.getId()); }
  var nama = String(namaFile || 'bukti').replace(/[^\w .()-]/g, '_').slice(0, 80);
  var file = folder.createFile(Utilities.newBlob(bytes, m[1], u.nama + ' - ' + nama));
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* kebijakan domain bisa melarang */ }
  return { url: 'https://drive.google.com/file/d/' + file.getId() + '/view', id: file.getId() };
}

/* ======================= API: persetujuan ======================= */

/**
 * Keputusan Manager Area (atau Manajer Operasional / Admin).
 * keputusan: 'setuju' | 'revisi' | 'tolak'.
 * Pengajuan: acc = [nilai ACC per item A..F]. LPJ: klaim = [{diterima:bool, nilai}] per bukti.
 */
function formPutuskan(token, jenis, id, keputusan, catatan, acc, klaim) {
  var u = sesi_(token);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var key = jenis === 'lpj' ? 'lpj' : 'pengajuan';
    var f = cariForm_(key, id), r = f.r;
    if (!bolehPutus_(u, r)) throw new Error(r.Status !== 'Diajukan' ? 'Form ini berstatus ' + r.Status + ', bukan menunggu persetujuan.' : 'Anda tidak berwenang menyetujui form ini.');
    catatan = String(catatan || '').trim();
    if (keputusan !== 'setuju' && !catatan) throw new Error('Tulis alasan / catatan untuk agroman.');
    r.Status = keputusan === 'setuju' ? 'Disetujui' : keputusan === 'tolak' ? 'Ditolak' : 'Revisi';
    r['Diputuskan Oleh'] = u.nama + ' (' + u.peranLabel + ')';
    r['Tgl Keputusan'] = new Date();
    r['Catatan Approval'] = catatan;
    var ket = '';
    if (key === 'pengajuan') {
      var tot = 0;
      FORM_ITEM.forEach(function (it, i) {
        var b = angka_(r[it.k + ' Biaya']);
        var a = keputusan === 'setuju' ? (acc && acc[i] !== null && acc[i] !== undefined && acc[i] !== '' ? angka_(acc[i]) : b) : '';
        if (a !== '' && (a < 0 || a > b)) throw new Error(it.nama + ': ACC harus antara 0 dan Rp ' + b.toLocaleString('id-ID') + '.');
        r[it.k + ' ACC'] = a; tot += a || 0;
      });
      r['Total ACC'] = keputusan === 'setuju' ? tot : '';
      ubahBaris_(f.t, r);
      if (keputusan === 'setuju') { ket = keMonitoring_(r); r['Ke Monitoring'] = ket; ubahBaris_(f.t, r); }
    } else {
      var bt = tabel_('bukti'), list = bt.rows.filter(function (x) { return x['ID Form'] === id; }).sort(function (a, b) { return angka_(a.No) - angka_(b.No); });
      var diakui = 0;
      list.forEach(function (x, i) {
        var k = (klaim || [])[i] || {};
        if (keputusan === 'setuju') {
          var ok = k.diterima !== false;
          var n = ok ? (k.nilai === undefined || k.nilai === null || k.nilai === '' ? angka_(x.Nilai) : angka_(k.nilai)) : 0;
          if (n < 0 || n > angka_(x.Nilai)) throw new Error('Bukti no. ' + x.No + ': nilai diakui harus antara 0 dan nilai bukti.');
          x.Klaim = ok ? 'Diterima' : 'Ditolak'; x['Nilai Diakui'] = n; diakui += n;
        } else { x.Klaim = ''; x['Nilai Diakui'] = ''; }
        ubahBaris_(bt, x);
      });
      // ACC terbaru dari pengajuan (bisa saja disetujui setelah LPJ dibuat)
      var p = tabel_('pengajuan').rows.filter(function (x) { return x.Periode === r.Periode && String(x.Agroman).trim() === String(r.Agroman).trim(); })[0];
      if (p && p.Status === 'Disetujui') { r['ID Pengajuan'] = p.ID; r['ACC Pengajuan'] = angka_(p['Total ACC']); }
      r['Total Diakui'] = keputusan === 'setuju' ? diakui : '';
      r.Sisa = angka_(r['ACC Pengajuan']) - (keputusan === 'setuju' ? diakui : angka_(r['Total Bukti']));
      ubahBaris_(f.t, r);
    }
    riwayat_(u, (keputusan === 'setuju' ? 'Setujui ' : keputusan === 'tolak' ? 'Tolak ' : 'Minta revisi ') + (key === 'lpj' ? 'LPJ' : 'pengajuan'), id,
      r.Agroman + ' / ' + r.Periode + (catatan ? ' / ' + catatan : '') + (ket ? ' / ' + ket : ''));
    return { id: id, status: r.Status, monitoring: ket };
  } finally { lock.releaseLock(); }
}

/** Admin / Manajer Operasional: kirim ulang angka pengajuan yang disetujui ke Monitoring Pengajuan. */
function formKirimUlang(token, id) {
  var u = sesi_(token);
  if (u.peran !== 'admin' && u.peran !== 'ops') throw new Error('Hanya admin / manajer operasional.');
  var f = cariForm_('pengajuan', id);
  if (f.r.Status !== 'Disetujui') throw new Error('Pengajuan belum disetujui.');
  var ket = keMonitoring_(f.r); f.r['Ke Monitoring'] = ket; ubahBaris_(f.t, f.r);
  riwayat_(u, 'Kirim ulang ke Monitoring', id, ket);
  return ket;
}

/* ======================= Ke tab monitoring lama ======================= */

function cariSlot_(key, nama, periode) {
  var l = layout_(key);
  var n = String(nama).trim().toLowerCase();
  var row = l.names.filter(function (x) { return x.name.trim().toLowerCase() === n && !x.hidden; })[0];
  var p = l.periods.filter(function (x) { return x.label.trim().toLowerCase() === String(periode).trim().toLowerCase(); })[0];
  return { row: row, p: p, tab: l.tab };
}

/** Tulis Pengajuan, Koreksi, ACC ke tab Monitoring Pengajuan. Sel berumus dilewati oleh saveEntry. */
function keMonitoring_(r) {
  try {
    var s = cariSlot_('pengajuan', r.Agroman, r.Periode);
    if (!s.row) return 'Belum tertulis: nama ' + r.Agroman + ' tidak ada di ' + s.tab;
    if (!s.p) return 'Belum tertulis: periode ' + r.Periode + ' belum ada di ' + s.tab + ' (tambah periode, lalu Kirim ulang)';
    var v = {}, tot = angka_(r['Total Pengajuan']), acc = angka_(r['Total ACC']);
    var cP = fieldCol_(s.p, 'pengajuan'), cK = fieldCol_(s.p, 'koreksi'), cA = fieldCol_(s.p, 'acc');
    if (cP) v[cP] = tot;
    if (cK) v[cK] = tot - acc;
    if (cA) v[cA] = acc;
    var hasil = saveEntry('pengajuan', s.row.row, v);
    return 'Tertulis ke ' + s.tab + ' (' + hasil.written + ' sel' + (hasil.skipped.length ? ', rumus dilewati: ' + hasil.skipped.join(', ') : '') + ') ' + fmt_(new Date(), 'd/M HH:mm');
  } catch (e) { return 'Gagal menulis ke Monitoring: ' + e.message; }
}

/** Tulis Tgl kirim & No. resi ke Pengiriman Berkas bila masih kosong. */
function keBerkas_(r) {
  try {
    var s = cariSlot_('pengiriman', r.Agroman, r.Periode);
    if (!s.row || !s.p) return 'Pengiriman Berkas: ' + (!s.row ? 'nama' : 'periode') + ' belum ada';
    var sh = sheet_(s.tab), v = {};
    s.p.fields.forEach(function (f) {
      var isi = sh.getRange(s.row.row, f.col).getValue();
      if (isi !== '' && isi !== null) return;
      if (/resi/i.test(f.name)) v[f.col] = r['No Resi'];
      else if (/^tgl\.? ?kirim|tanggal kirim/i.test(f.name) && r['Tgl Kirim Berkas']) v[f.col] = fmt_(r['Tgl Kirim Berkas']);
    });
    if (!Object.keys(v).length) return 'Pengiriman Berkas sudah terisi, tidak diubah';
    var h = saveEntry('pengiriman', s.row.row, v);
    return 'Resi tertulis ke Pengiriman Berkas (' + h.written + ' sel)';
  } catch (e) { return 'Gagal menulis ke Pengiriman Berkas: ' + e.message; }
}

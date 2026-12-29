/**
 * Form Pengajuan Anggaran & LPJ Agroman — tersambung ke "Agroman Database".
 *
 * Membaca & menulis tab yang sudah ada di Agroman Database (yang juga diisi oleh Sinkron Drive):
 *   Pengguna (login), Petugas, Aturan (batas biaya), Periode, Pengajuan_Item, Kegiatan, Bukti, Log_Verifikasi.
 * Jadi pengajuan/LPJ dari file Excel di folder Drive dan dari form ini ada di satu tempat yang sama.
 *
 * Dipasang sebagai project Apps Script tersendiri (script.new), tidak mengubah script dashboard yang sudah ada.
 * Lihat PANDUAN.md.
 */

var JUDUL = 'Form Pengajuan & LPJ Agroman';
var DB_ID_BAWAAN = '1RIszH6kiacM7hbIwHsmMKnFTKltycm1aT-EpoTTLnp4';   // Agroman Database
var NAMA_BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

/** Item rencana pengeluaran baku (urutan file "P - <periode>.xls"). Batas diambil dari tab Aturan bila ada. */
var ITEM_BAKU = [
  { item: 'BBM', satuan: 'Paket', ket: 'Maksimal per struk Rp 50.000' },
  { item: 'Penginapan', satuan: 'Malam', ket: 'Maksimal Rp 250.000 per malam' },
  { item: 'Kirim Berkas', satuan: 'Paket', ket: '' },
  { item: 'Sewa Kendaraan', satuan: 'Hari', ket: 'Rp 20.000 per hari' },
  { item: 'Service Kendaraan', satuan: 'Paket', ket: 'Konfirmasikan PIC terlebih dahulu', pic: true },
  { item: 'Sosialisasi', satuan: 'Titik', ket: 'Konfirmasikan PIC terlebih dahulu', pic: true }
];
var KATEGORI_BUKTI = ['BBM', 'Penginapan', 'Kirim Berkas', 'Sewa Kendaraan', 'Service Kendaraan', 'Sosialisasi', 'Lainnya'];

/** Dashboard Uang Muka & LPJ (project "Dashboard Agroman"). Tombol di form membukanya tanpa login ulang. */
var DASHBOARD_URL = 'https://script.google.com/macros/s/AKfycbw5Vc6hXbBrt8apM1DM7LEgawxxCnybKhLrV_HNlhoDRryP_P8KC4sW08hDhUvTEk5u/exec';

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.cekTiket) return cekTiket_(p.cekTiket);
  return HtmlService.createHtmlOutputFromFile('Form')
    .setTitle(JUDUL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ======================= Akses database ======================= */

var _db = null, _cache = {};
function db_() {
  if (!_db) _db = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('DB_ID') || DB_ID_BAWAAN);
  return _db;
}
function lembar_(nama) {
  var sh = db_().getSheetByName(nama);
  if (!sh) throw new Error('Tab "' + nama + '" tidak ada di Agroman Database.');
  return sh;
}
/** Baca satu tab: judul baris 1 (huruf kecil), baris jadi objek dengan _row. */
function tabel_(nama, segar) {
  if (_cache[nama] && !segar) return _cache[nama];
  var sh = lembar_(nama), v = sh.getDataRange().getValues();
  var head = (v[0] || []).map(function (h) { return String(h).trim().toLowerCase(); });
  var rows = [];
  for (var i = 1; i < v.length; i++) {
    if (v[i].every(function (x) { return x === '' || x === null; })) continue;
    var o = { _row: i + 1 };
    head.forEach(function (h, j) { if (h) o[h] = v[i][j]; });
    rows.push(o);
  }
  return (_cache[nama] = { sh: sh, head: head, rows: rows });
}
function lupa_(nama) { delete _cache[nama]; }
/** Pastikan kolom ada (ditambah di kanan, tidak menggeser kolom lama). */
function pastikanKolom_(nama, kolom) {
  var t = tabel_(nama), kurang = kolom.filter(function (k) { return t.head.indexOf(k) < 0; });
  if (!kurang.length) return t;
  var akhir = t.head.length;
  while (akhir > 0 && !t.head[akhir - 1]) akhir--;
  t.sh.getRange(1, akhir + 1, 1, kurang.length).setValues([kurang]);
  lupa_(nama);
  return tabel_(nama);
}
function baris_(t, o) { return t.head.map(function (h) { return !h || o[h] === undefined || o[h] === null ? '' : o[h]; }); }
function ubah_(t, o) { t.sh.getRange(o._row, 1, 1, t.head.length).setValues([baris_(t, o)]); }
function tambah_(t, o) { t.sh.appendRow(baris_(t, o)); }
/** Ganti semua baris yang cocok dengan list baru (hapus per blok berurutan, lalu tambah di bawah). */
function ganti_(nama, cocok, list) {
  var t = tabel_(nama, true);
  var rs = t.rows.filter(cocok).map(function (r) { return r._row; }).sort(function (a, b) { return b - a; });
  var i = 0;
  while (i < rs.length) {
    var akhir = rs[i], n = 1;
    while (i + n < rs.length && rs[i + n] === akhir - n) n++;
    t.sh.deleteRows(akhir - n + 1, n);
    i += n;
  }
  if (list.length) {
    var data = list.map(function (o) { return baris_(t, o); });
    t.sh.getRange(Math.max(1, t.sh.getLastRow()) + 1, 1, data.length, t.head.length).setValues(data);
  }
  lupa_(nama);
}

/* ======================= Periode ======================= */

function tz_() { return Session.getScriptTimeZone(); }
function fmt_(d, p) { return d instanceof Date ? Utilities.formatDate(d, tz_(), p || 'yyyy-MM-dd') : (d === undefined || d === null ? '' : String(d)); }
function angka_(v) { if (typeof v === 'number') return v; var n = Number(String(v === undefined || v === null ? '' : v).replace(/[^\d-]/g, '')); return isFinite(n) ? n : 0; }
function tglTeks_(v) {
  if (v instanceof Date) return fmt_(v);
  var m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[0] : '';
}
/** "2026-12-II" <-> "Desember II 2026" */
function labelDariKunci_(k) {
  var m = String(k || '').match(/^(\d{4})-(\d{1,2})-(I|II)$/);
  return m ? NAMA_BULAN[Number(m[2]) - 1] + ' ' + m[3] + ' ' + m[1] : String(k || '');
}
function kunciDariLabel_(label) {
  var m = String(label || '').trim().match(/^(\S+)\s+(I|II)\s+(\d{4})$/i);
  if (!m) { if (/^\d{4}-\d{1,2}-(I|II)$/.test(label)) return label; throw new Error('Periode tidak dikenal: ' + label); }
  var b = NAMA_BULAN.map(function (x) { return x.toLowerCase(); }).indexOf(m[1].toLowerCase());
  if (b < 0) throw new Error('Bulan tidak dikenal: ' + m[1]);
  return m[3] + '-' + ('0' + (b + 1)).slice(-2) + '-' + m[2].toUpperCase();
}
function urai_(k) { var m = k.match(/^(\d{4})-(\d{2})-(I|II)$/); return { y: +m[1], m: +m[2] - 1, h: m[3] === 'I' ? 1 : 2 }; }
function kunci_(p) { return p.y + '-' + ('0' + (p.m + 1)).slice(-2) + '-' + (p.h === 1 ? 'I' : 'II'); }
function batas_(k) {
  var p = urai_(k);
  return { awal: new Date(p.y, p.m, p.h === 1 ? 1 : 16), akhir: p.h === 1 ? new Date(p.y, p.m, 15) : new Date(p.y, p.m + 1, 0) };
}
function kunciSekarang_() { var d = new Date(); return kunci_({ y: d.getFullYear(), m: d.getMonth(), h: d.getDate() <= 15 ? 1 : 2 }); }
function geser_(k, n) {
  var p = urai_(k), i = p.y * 24 + p.m * 2 + (p.h - 1) + n;
  return kunci_({ y: Math.floor(i / 24), m: Math.floor((i % 24) / 2), h: (i % 2) + 1 });
}
/** 2 periode ke depan sampai 6 periode ke belakang, terbaru dulu. */
function daftarPeriode_() { var k = kunciSekarang_(), out = []; for (var i = 2; i >= -6; i--) out.push(labelDariKunci_(geser_(k, i))); return out; }

/* ======================= Aturan ======================= */

function aturan_() {
  var a = {};
  try { tabel_('Aturan').rows.forEach(function (r) { a[String(r.item).trim()] = { batas: angka_(r.batas), satuan: String(r.satuan || ''), catatan: String(r.catatan || '') }; }); } catch (e) {}
  return a;
}
function itemBaku_() {
  var a = aturan_();
  return ITEM_BAKU.map(function (it) {
    var x = a[it.item] || {}, s = String(x.satuan || '').toLowerCase();
    var jenis = /periode|bulan/.test(s) ? 'total' : (x.batas ? 'satuan' : '');
    return { item: it.item, satuan: it.satuan, ket: [x.batas ? 'Batas Rp ' + x.batas.toLocaleString('id-ID') + ' ' + x.satuan : '', x.catatan || it.ket].filter(String).join(' · '),
      batas: x.batas || 0, jenisBatas: jenis, tarif: it.item === 'Sewa Kendaraan' ? (x.batas || 20000) : 0, pic: !!it.pic };
  });
}

/* ======================= Pengguna & sesi ======================= */

function rahasia_() {
  var pr = PropertiesService.getScriptProperties(), s = pr.getProperty('FORM_RAHASIA');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); pr.setProperty('FORM_RAHASIA', s); }
  return s;
}
function tanda_(t) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(String(t), rahasia_())).replace(/=+$/, ''); }

function peran_(r) {
  var p = String(r.peran || '').toLowerCase(), ids = String(r.petugas_id || '').toUpperCase();
  if (/admin/.test(p)) return 'admin';
  if (/manager|manajer/.test(p)) return /SEMUA/.test(ids) ? 'ops' : 'ma';
  if (/petugas|agroman/.test(p)) return 'agroman';
  return '';
}
var LABEL_PERAN = { agroman: 'Agroman', ma: 'Manager Area', ops: 'Manajer Operasional', admin: 'Admin' };

function pengguna_(username) {
  var u = String(username || '').trim().toLowerCase();
  return tabel_('Pengguna').rows.filter(function (r) {
    return String(r.username || '').trim().toLowerCase() === u && !/^(tidak|no|n|0|false)$/i.test(String(r.aktif).trim()) && peran_(r);
  })[0];
}
function info_(r) {
  var p = peran_(r);
  return { nama: String(r.nama).trim(), username: String(r.username).trim(), peran: p, peranLabel: LABEL_PERAN[p],
    ids: String(r.petugas_id || '').toUpperCase().split(/[,;\s]+/).filter(String) };
}
function sesi_(token) {
  var a = String(token || '').split('.');
  if (a.length !== 3 || !(Number(a[0]) > Date.now())) throw new Error('SESI_HABIS');
  var user = Utilities.newBlob(Utilities.base64DecodeWebSafe(a[1])).getDataAsString();
  if (tanda_(a[0] + '|' + user) !== a[2]) throw new Error('SESI_HABIS');
  var r = pengguna_(user);
  if (!r) throw new Error('SESI_HABIS');
  return info_(r);
}
function bolehLihat_(u, pid) {
  pid = String(pid || '').toUpperCase();
  return u.peran === 'admin' || u.peran === 'ops' || u.ids.indexOf('SEMUA') >= 0 || u.ids.indexOf(pid) >= 0;
}

/* ======================= API: masuk & data ======================= */

function formInfo() {
  return { judul: JUDUL, item: itemBaku_(), kategori: KATEGORI_BUKTI, periode: daftarPeriode_(), sekarang: labelDariKunci_(kunciSekarang_()), dashboardUrl: DASHBOARD_URL };
}

/** app: 'petugas' (aplikasi Form Agroman) | 'manajer' (aplikasi Agroman Manajer) | '' (semua peran). */
function formMasuk(username, password, ingat, app) {
  var r = pengguna_(username);
  var ok = r && String(r.password || '') !== '' && String(r.password) === String(password || '');
  if (!ok) { Utilities.sleep(800); throw new Error('Username atau password salah.'); }
  var u = info_(r);
  if (app === 'petugas' && u.peran !== 'agroman' && u.peran !== 'admin') throw new Error('Aplikasi ini khusus petugas. Manajer silakan pakai aplikasi Agroman Manajer.');
  if (app === 'manajer' && u.peran === 'agroman') throw new Error('Aplikasi ini khusus manajer. Petugas silakan pakai aplikasi Form Agroman.');
  var exp = Date.now() + (ingat ? 30 : 1) * 864e5;
  return { token: exp + '.' + Utilities.base64EncodeWebSafe(u.username) + '.' + tanda_(exp + '|' + u.username), exp: exp, user: u };
}

function petugas_() {
  var nama = {};
  try { tabel_('Petugas').rows.forEach(function (r) { nama[String(r.id).trim().toUpperCase()] = { nama: String(r.nama).trim(), wilayah: String(r.wilayah || '').trim() }; }); } catch (e) {}
  return nama;
}

/** Waktu pengajuan / LPJ terakhir dikirim, dari Log_Verifikasi (keputusan "Diajukan"). */
function waktuKirim_() {
  var w = {};
  try {
    tabel_('Log_Verifikasi').rows.forEach(function (r) {
      if (String(r.keputusan) !== 'Diajukan') return;
      var k = String(r.petugas_id).toUpperCase() + '|' + r.periode + '|' + (/lpj/i.test(r.jenis) ? 'lpj' : 'pengajuan');
      w[k] = fmt_(r.waktu, 'yyyy-MM-dd HH:mm');
    });
  } catch (e) {}
  return w;
}

function statusAju_(r) { return String(r.status_aju || '').trim() || (angka_(r.pengajuan) > 0 ? 'Disetujui' : ''); }
function statusLpj_(r) { return String(r.status_lpj || '').trim() || (angka_(r.realisasi) > 0 || String(r.file_lpj || '').trim() ? 'Disetujui' : ''); }
function terlambat_(jenis, per, waktu) {
  if (!waktu) return false;
  var b = batas_(per), t = new Date(waktu.replace(' ', 'T'));
  return jenis === 'lpj' ? t > new Date(b.akhir.getTime() + 864e5) : t > new Date(b.awal.getTime() + 864e5);
}
function sumber_(f) { f = String(f || ''); return !f ? '' : f === 'Form' ? 'Form' : 'Drive: ' + f.split('/').pop(); }

function ringkas_(r, pt, wk) {
  var pid = String(r.petugas_id).toUpperCase(), per = String(r.periode), p = pt[pid] || {};
  var base = { pid: pid, agroman: p.nama || pid, wilayah: pid, periode: labelDariKunci_(per), oleh: r.verifikator || '', tglPutus: fmt_(r.waktu_verif, 'yyyy-MM-dd HH:mm'), catatan: r.catatan || '' };
  var wa = wk[pid + '|' + per + '|pengajuan'] || '', wl = wk[pid + '|' + per + '|lpj'] || '';
  var aju = Object.assign({}, base, { id: pid + '|' + per, jenis: 'pengajuan', status: statusAju_(r), total: angka_(r.pengajuan), acc: angka_(r.acc),
    diajukan: wa, terlambat: terlambat_('pengajuan', per, wa), sumber: sumber_(r.file_pengajuan) });
  var lpj = Object.assign({}, base, { id: pid + '|' + per, jenis: 'lpj', status: statusLpj_(r), total: angka_(r.realisasi), diakui: angka_(r.realisasi),
    accPengajuan: angka_(r.acc), sisa: r.sisa === '' || r.sisa === null ? angka_(r.acc) - angka_(r.realisasi) : angka_(r.sisa), resi: r.resi || '',
    diajukan: wl, terlambat: terlambat_('lpj', per, wl), sumber: sumber_(r.file_lpj) });
  return { aju: aju, lpj: lpj };
}

/** Semua yang boleh dilihat pengguna ini (12 bulan terakhir). */
function formData(token) {
  var u = sesi_(token), pt = petugas_(), wk = waktuKirim_(), batasLama = geser_(kunciSekarang_(), -24);
  var pengajuan = [], lpj = [];
  tabel_('Periode').rows.forEach(function (r) {
    var pid = String(r.petugas_id).toUpperCase(), per = String(r.periode);
    if (!/^\d{4}-\d{2}-(I|II)$/.test(per) || per < batasLama || !bolehLihat_(u, pid)) return;
    var s = ringkas_(r, pt, wk);
    if (s.aju.status) pengajuan.push(s.aju);
    if (s.lpj.status) lpj.push(s.lpj);
  });
  var agroman = Object.keys(pt).filter(function (id) { return bolehLihat_(u, id); }).map(function (id) { return { pid: id, nama: pt[id].nama, wilayah: id }; });
  return { user: u, agroman: agroman, pengajuan: pengajuan, lpj: lpj, periode: daftarPeriode_(), sekarang: labelDariKunci_(kunciSekarang_()),
    diperbarui: fmt_(new Date(), 'd MMM yyyy HH:mm') };
}

function cariPeriode_(pid, per) {
  return tabel_('Periode').rows.filter(function (r) { return String(r.petugas_id).toUpperCase() === pid && String(r.periode) === per; })[0];
}
function pecahId_(id) { var a = String(id || '').split('|'); return { pid: (a[0] || '').toUpperCase(), per: a[1] || '' }; }

function kegKeKlien_(rows) {
  return rows.map(function (k) {
    return { tanggal: tglTeks_(k.tanggal), sesi: k.sesi === 'Siang' ? 'Siang' : 'Pagi', deskripsi: k.deskripsi || '', kabupaten: k.kabupaten || '', lokasi: k.kecamatan || '',
      distributor: k.distributor || '', mitra: k.mitra || '', menginap: /√|ya|v/i.test(String(k.keterangan || '')), simakmur: /√|ya|v|true/i.test(String(k.simakmur || '')) };
  });
}

/** Petugas pemilik (dan admin) boleh merevisi kapan saja; revisi setelah dikirim membatalkan ACC dan perlu persetujuan ulang. */
function sudahDikirim_(status) { return !!status && status !== 'Draf' && status !== 'Dikembalikan'; }
function bisaUbah_(u, pid, status) {
  return u.peran === 'admin' || (u.peran === 'agroman' && u.ids.indexOf(pid) >= 0);
}
function bisaPutus_(u, pid, status) { return status === 'Diajukan' && u.peran !== 'agroman' && bolehLihat_(u, pid); }

/** Isi lengkap satu pengajuan / LPJ. */
function formAmbil(token, jenis, id) {
  var u = sesi_(token), k = pecahId_(id);
  if (!bolehLihat_(u, k.pid) && !(u.peran === 'agroman' && u.ids.indexOf(k.pid) >= 0)) throw new Error('Tidak punya akses ke data ini.');
  var r = cariPeriode_(k.pid, k.per);
  if (!r) throw new Error('Data tidak ditemukan.');
  var s = ringkas_(r, petugas_(), waktuKirim_()), out = jenis === 'lpj' ? s.lpj : s.aju;
  out.bolehUbah = bisaUbah_(u, k.pid, out.status);
  out.bolehPutus = bisaPutus_(u, k.pid, out.status);
  out.catatanAgroman = out.status === 'Draf' || out.status === 'Diajukan' ? String(r.catatan || '').replace(/^Sudah konfirmasi PIC( · )?/, '') : '';
  var keg = tabel_('Kegiatan').rows.filter(function (x) { return String(x.petugas_id).toUpperCase() === k.pid && String(x.periode) === k.per; });
  if (jenis === 'lpj') {
    out.kegiatan = kegKeKlien_(keg.filter(function (x) { return x.jenis === 'Realisasi'; }));
    out.noResi = r.resi || ''; out.tglKirim = '';
    out.bukti = tabel_('Bukti').rows.filter(function (b) { return String(b.petugas_id).toUpperCase() === k.pid && String(b.periode) === k.per; })
      .sort(function (a, b) { return angka_(a.no) - angka_(b.no); })
      .map(function (b) {
        return { no: angka_(b.no), tanggal: tglTeks_(b.tanggal), kategori: KATEGORI_BUKTI.indexOf(String(b.item)) >= 0 ? String(b.item) : 'Lainnya', uraian: b.item_asli || b.item || '',
          nilai: angka_(b.nilai), lokasi: b.lokasi || '', keterangan: b.keterangan || '', foto: b.foto_id ? 'https://drive.google.com/file/d/' + b.foto_id + '/view' : '',
          pihak3: /ya/i.test(String(b.pihak3 || '')), klaim: b.klaim || '', diakui: b.nilai_diakui === '' || b.nilai_diakui === undefined ? null : angka_(b.nilai_diakui) };
      });
  } else {
    out.kegiatan = kegKeKlien_(keg.filter(function (x) { return x.jenis === 'Rencana'; }));
    out.item = itemDb_(k.pid, k.per);
    out.konfirmasiPic = /PIC/.test(String(r.catatan || '')) || out.status === 'Disetujui';
  }
  return out;
}

/** Baris Pengajuan_Item → daftar item form (baku dulu, lalu item lain). */
function itemDb_(pid, per) {
  var rows = tabel_('Pengajuan_Item').rows.filter(function (x) { return String(x.petugas_id).toUpperCase() === pid && String(x.periode) === per; });
  var baku = itemBaku_(), dipakai = {};
  var out = baku.map(function (it) {
    var x = null;
    for (var i = 0; i < rows.length && !x; i++) if (!dipakai[i] && String(rows[i].item).trim().toLowerCase() === it.item.toLowerCase()) { dipakai[i] = true; x = rows[i]; }
    return { item: it.item, uraian: x ? String(x.uraian || it.item) : it.item, satuan: x && x.satuan ? String(x.satuan) : it.satuan,
      jumlah: x ? angka_(x.jumlah) : 0, biaya: x ? angka_(x.biaya) : 0, acc: x && x.acc !== '' ? angka_(x.acc) : null, baku: true };
  });
  rows.forEach(function (x, i) {
    if (dipakai[i]) return;
    out.push({ item: String(x.item || 'Lainnya'), uraian: String(x.uraian || x.item || ''), satuan: String(x.satuan || ''), jumlah: angka_(x.jumlah), biaya: angka_(x.biaya),
      acc: x.acc !== '' ? angka_(x.acc) : null, baku: false });
  });
  return out;
}

/** Rencana kegiatan & ACC pengajuan, untuk mengisi awal LPJ. */
function formRencanaUntukLpj(token, pid, periode) {
  var u = sesi_(token), id = String(pid || (u.ids[0] || '')).toUpperCase(), per = kunciDariLabel_(periode);
  if (!bolehLihat_(u, id) && u.ids.indexOf(id) < 0) return null;
  var r = cariPeriode_(id, per);
  if (!r || !statusAju_(r)) return null;
  return { id: id + '|' + per, status: statusAju_(r), acc: angka_(r.acc), total: angka_(r.pengajuan),
    kegiatan: kegKeKlien_(tabel_('Kegiatan').rows.filter(function (x) { return String(x.petugas_id).toUpperCase() === id && String(x.periode) === per && x.jenis === 'Rencana'; })) };
}

/* ======================= API: simpan ======================= */

function log_(pid, per, jenis, keputusan, oleh, catatan) {
  tambah_(tabel_('Log_Verifikasi', true), { waktu: fmt_(new Date(), 'yyyy-MM-dd HH:mm'), petugas_id: pid, periode: per, jenis: jenis, keputusan: keputusan, oleh: oleh, catatan: catatan || '' });
  lupa_('Log_Verifikasi');
}
function oleh_(u) { return u.nama + ' (' + u.peranLabel + ')'; }

/** Baris Periode untuk (pid, per): ada → kembalikan; belum ada → buat. */
function barisPeriode_(pid, per) {
  var t = tabel_('Periode', true), r = cariPeriode_(pid, per);
  if (r) return { t: t, r: r };
  var p = urai_(per);
  tambah_(t, { petugas_id: pid, periode: per, tahun: p.y, bulan: p.m + 1, ke: p.h, pengajuan: 0, acc: 0, realisasi: 0, pengajuan_lpj: 0, status: 'Belum ada data' });
  lupa_('Periode');
  return { t: tabel_('Periode'), r: cariPeriode_(pid, per) };
}

function siapkan_(u, d, jenis) {
  var pid = u.peran === 'agroman' ? (u.ids[0] || '') : String(d.agroman || d.pid || '').toUpperCase();
  if (d.id) pid = pecahId_(d.id).pid;
  if (!pid) throw new Error('Pilih agroman.');
  if (u.peran !== 'admin' && !(u.peran === 'agroman' && u.ids.indexOf(pid) >= 0)) throw new Error('Hanya agroman pemilik (atau admin) yang mengisi form.');
  var per = d.id ? pecahId_(d.id).per : kunciDariLabel_(d.periode);
  var x = barisPeriode_(pid, per);
  var st = jenis === 'lpj' ? statusLpj_(x.r) : statusAju_(x.r);
  if (!bisaUbah_(u, pid, st)) throw new Error('Anda tidak berwenang mengubah ' + (jenis === 'lpj' ? 'LPJ' : 'pengajuan') + ' ini.');
  return { pid: pid, per: per, t: x.t, r: x.r, sebelum: st, accLama: angka_(x.r.acc) };
}

function kegDariKlien_(list, pid, per, jenis) {
  var b = batas_(per);
  return (list || []).filter(function (k) { return String(k.deskripsi || k.kabupaten || k.lokasi || k.distributor || k.mitra || '').trim(); }).map(function (k) {
    var t = tglTeks_(k.tanggal), d = t ? new Date(t + 'T00:00:00') : null;
    if (!d || d < b.awal || d > b.akhir) throw new Error('Tanggal kegiatan ' + (t || '(kosong)') + ' di luar periode ' + labelDariKunci_(per) + '.');
    return { petugas_id: pid, periode: per, jenis: jenis, deskripsi: String(k.deskripsi || '').trim(), kabupaten: String(k.kabupaten || '').trim(), kecamatan: String(k.lokasi || '').trim(),
      distributor: String(k.distributor || '').trim(), mitra: String(k.mitra || '').trim(), keterangan: jenis === 'Rencana' ? (k.menginap ? '√' : '') : (k.simakmur ? '√' : ''),
      tanggal: t, sesi: k.sesi === 'Siang' ? 'Siang' : 'Pagi', simakmur: jenis === 'Realisasi' && k.simakmur ? '√' : '' };
  });
}

/** Peringatan batas biaya dari tab Aturan (tidak memblokir; Manager Area yang memutuskan ACC). */
function peringatanItem_(items, pic) {
  var w = [], baku = itemBaku_();
  items.forEach(function (x) {
    var it = baku.filter(function (b) { return b.item === x.item; })[0]; if (!it) return;
    if (it.jenisBatas === 'total' && it.batas && x.biaya > it.batas) w.push(it.item + ' melebihi batas Rp ' + it.batas.toLocaleString('id-ID'));
    if (it.jenisBatas === 'satuan' && it.batas && x.biaya > x.jumlah * it.batas) w.push(it.item + ' melebihi Rp ' + it.batas.toLocaleString('id-ID') + ' per ' + it.satuan.toLowerCase());
    if (it.pic && x.biaya > 0 && !pic) w.push(it.item + ' belum dikonfirmasi PIC');
  });
  return w;
}

/**
 * Simpan pengajuan. d = { id?, agroman?(petugas_id), periode, item:[{item,uraian,satuan,jumlah,biaya}], konfirmasiPic, kegiatan, catatan }.
 */
function formSimpanPengajuan(token, d, kirim) {
  var u = sesi_(token);
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    d = d || {};
    var s = siapkan_(u, d, 'pengajuan');
    if (sudahDikirim_(s.sebelum) && !kirim) throw new Error('Pengajuan ini sudah dikirim. Simpan perubahan lewat tombol "Kirim revisi".');
    var baku = itemBaku_();
    var items = (d.item || []).map(function (x) {
      var it = baku.filter(function (b) { return b.item === x.item; })[0];
      var jumlah = angka_(x.jumlah), biaya = it && it.tarif ? jumlah * it.tarif : angka_(x.biaya);
      if (jumlah < 0 || biaya < 0) throw new Error((x.uraian || x.item) + ': angka tidak boleh minus.');
      return { item: it ? it.item : 'Lainnya', uraian: String(x.uraian || x.item || '').trim() || (it ? it.item : 'Lainnya'), satuan: String(x.satuan || (it ? it.satuan : '')).trim(), jumlah: jumlah, biaya: biaya };
    }).filter(function (x) { return x.item !== 'Lainnya' || x.biaya > 0 || x.uraian !== 'Lainnya'; });
    var keg = kegDariKlien_(d.kegiatan, s.pid, s.per, 'Rencana');
    var total = items.reduce(function (a, x) { return a + x.biaya; }, 0);
    if (kirim) {
      var e = [];
      if (!keg.length) e.push('Isi minimal satu rencana kegiatan.');
      if (!(total > 0)) e.push('Isi minimal satu rencana pengeluaran.');
      items.forEach(function (x) { if (x.biaya > 0 && !x.jumlah) e.push(x.uraian + ': isi jumlah.'); });
      if (e.length) throw new Error(e.join('\n'));
    }
    ganti_('Pengajuan_Item', function (r) { return String(r.petugas_id).toUpperCase() === s.pid && String(r.periode) === s.per; },
      items.map(function (x) { return { petugas_id: s.pid, periode: s.per, item: x.item, uraian: x.uraian, satuan: x.satuan, jumlah: x.jumlah, biaya: x.biaya, acc: '' }; }));
    ganti_('Kegiatan', function (r) { return String(r.petugas_id).toUpperCase() === s.pid && String(r.periode) === s.per && r.jenis === 'Rencana'; }, keg);
    var w = peringatanItem_(items, !!d.konfirmasiPic);
    var x = barisPeriode_(s.pid, s.per), r = x.r;
    r.pengajuan = total; r.acc = 0;
    r.file_pengajuan = 'Form';
    r.status_aju = kirim ? 'Diajukan' : 'Draf';
    r.catatan = [d.konfirmasiPic ? 'Sudah konfirmasi PIC' : '', String(d.catatan || '').trim()].filter(String).join(' · ');
    ubah_(x.t, r);
    var rev = sudahDikirim_(s.sebelum) ? 'Revisi oleh petugas (sebelumnya ' + s.sebelum + (s.sebelum === 'Disetujui' ? ', ACC Rp ' + s.accLama.toLocaleString('id-ID') + ' dibatalkan' : '') + ') · ' : '';
    if (kirim) log_(s.pid, s.per, 'Pengajuan', 'Diajukan', oleh_(u), rev + 'Form · Rp ' + total.toLocaleString('id-ID') + (w.length ? ' · ' + w.join('; ') : ''));
    return { id: s.pid + '|' + s.per, status: r.status_aju, peringatan: w, revisi: !!rev };
  } finally { lock.releaseLock(); }
}

/**
 * Simpan LPJ. d = { id?, agroman?, periode, kegiatan, bukti:[{tanggal,kategori,uraian,nilai,lokasi,keterangan,foto,pihak3}], noResi, catatan }.
 */
function formSimpanLpj(token, d, kirim) {
  var u = sesi_(token);
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    d = d || {};
    var s = siapkan_(u, d, 'lpj'), b = batas_(s.per);
    if (sudahDikirim_(s.sebelum) && !kirim) throw new Error('LPJ ini sudah dikirim. Simpan perubahan lewat tombol "Kirim revisi".');
    pastikanKolom_('Bukti', ['pihak3', 'klaim', 'nilai_diakui']);
    var bukti = (d.bukti || []).filter(function (x) { return angka_(x.nilai) || String(x.uraian || '').trim(); }).map(function (x, i) {
      var fid = (String(x.foto || '').match(/\/d\/([\w-]+)/) || [])[1] || '';
      var no = i + 1;
      return { petugas_id: s.pid, periode: s.per, foto: fid ? s.pid + '/' + s.per + '_' + ('0' + no).slice(-2) + '.jpg' : '', no: no, tanggal: tglTeks_(x.tanggal),
        item: KATEGORI_BUKTI.indexOf(x.kategori) >= 0 ? x.kategori : 'Lainnya', item_asli: String(x.uraian || '').trim(), nilai: angka_(x.nilai),
        lokasi: String(x.lokasi || '').trim(), keterangan: String(x.keterangan || '').trim(), foto_id: fid, pihak3: x.pihak3 ? 'Ya' : '', klaim: '', nilai_diakui: '' };
    });
    var keg = kegDariKlien_(d.kegiatan, s.pid, s.per, 'Realisasi');
    if (kirim) {
      var e = [];
      if (!keg.length) e.push('Isi minimal satu realisasi kegiatan.');
      bukti.forEach(function (x) {
        var n = 'Bukti no. ' + x.no, t = x.tanggal ? new Date(x.tanggal + 'T00:00:00') : null;
        if (!t) e.push(n + ': isi tanggal.'); else if (t < b.awal || t > b.akhir) e.push(n + ': tanggal di luar periode ' + labelDariKunci_(s.per) + '.');
        if (!(x.nilai > 0)) e.push(n + ': isi nilai (Rp).');
        if (!x.item_asli) e.push(n + ': isi keterangan pengeluaran.');
        if (!x.foto_id) e.push(n + ': unggah foto bukti.');
      });
      if (e.length) throw new Error(e.join('\n'));
    }
    ganti_('Bukti', function (r) { return String(r.petugas_id).toUpperCase() === s.pid && String(r.periode) === s.per; }, bukti);
    ganti_('Kegiatan', function (r) { return String(r.petugas_id).toUpperCase() === s.pid && String(r.periode) === s.per && r.jenis === 'Realisasi'; }, keg);
    var total = bukti.reduce(function (a, x) { return a + x.nilai; }, 0);
    var x = barisPeriode_(s.pid, s.per), r = x.r, acc = statusAju_(r) === 'Disetujui' ? angka_(r.acc) : 0;
    r.realisasi = total; r.pengajuan_lpj = acc; r.sisa = acc - total;
    r.resi = String(d.noResi || '').trim();
    r.file_lpj = 'Form';
    r.status_lpj = kirim ? 'Diajukan' : 'Draf';
    ubah_(x.t, r);
    if (kirim) log_(s.pid, s.per, 'LPJ', 'Diajukan', oleh_(u), (sudahDikirim_(s.sebelum) ? 'Revisi oleh petugas (sebelumnya ' + s.sebelum + ') · ' : '') + 'Form · bukti Rp ' + total.toLocaleString('id-ID') + (r.resi ? ' · resi ' + r.resi : ''));
    return { id: s.pid + '|' + s.per, status: r.status_lpj };
  } finally { lock.releaseLock(); }
}

/** Unggah foto bukti ke Drive (folder "Foto Bukti LPJ (Form)/<petugas_id>"). */
function formUnggahFoto(token, namaFile, dataUrl) {
  var u = sesi_(token);
  var m = String(dataUrl || '').match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) throw new Error('File harus berupa foto (JPG/PNG).');
  var bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 8 * 1024 * 1024) throw new Error('Foto terlalu besar (maks 8 MB).');
  var pr = PropertiesService.getScriptProperties(), fid = pr.getProperty('FOTO_FOLDER'), root = null;
  if (fid) { try { root = DriveApp.getFolderById(fid); } catch (e) { root = null; } }
  if (!root) { root = DriveApp.createFolder('Foto Bukti LPJ (Form)'); pr.setProperty('FOTO_FOLDER', root.getId()); }
  var sub = u.ids[0] || 'LAIN', it = root.getFoldersByName(sub), folder = it.hasNext() ? it.next() : root.createFolder(sub);
  var file = folder.createFile(Utilities.newBlob(bytes, m[1], String(namaFile || 'bukti').replace(/[^\w .()-]/g, '_').slice(0, 80)));
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return { url: 'https://drive.google.com/file/d/' + file.getId() + '/view', id: file.getId() };
}

/* ======================= API: keputusan ======================= */

/**
 * keputusan: 'setuju' | 'revisi' | 'tolak'. Pengajuan: acc = [ACC per item, urutan seperti formAmbil]. LPJ: klaim = [{diterima, nilai}] per bukti.
 */
function formPutuskan(token, jenis, id, keputusan, catatan, acc, klaim) {
  var u = sesi_(token);
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var k = pecahId_(id), x = barisPeriode_(k.pid, k.per), r = x.r;
    var st = jenis === 'lpj' ? statusLpj_(r) : statusAju_(r);
    if (!bisaPutus_(u, k.pid, st)) throw new Error(st !== 'Diajukan' ? 'Data ini berstatus ' + (st || 'kosong') + ', bukan menunggu persetujuan.' : 'Anda tidak berwenang memutuskan data ini.');
    catatan = String(catatan || '').trim();
    if (keputusan !== 'setuju' && !catatan) throw new Error('Tulis alasan / catatan untuk agroman.');
    var hasil = keputusan === 'setuju' ? 'Disetujui' : keputusan === 'tolak' ? 'Ditolak' : 'Dikembalikan';
    if (jenis === 'lpj') {
      var bt = tabel_('Bukti', true), list = bt.rows.filter(function (b) { return String(b.petugas_id).toUpperCase() === k.pid && String(b.periode) === k.per; })
        .sort(function (a, b) { return angka_(a.no) - angka_(b.no); });
      var diakui = 0;
      list.forEach(function (b, i) {
        var c = (klaim || [])[i] || {};
        if (keputusan === 'setuju') {
          var ok = c.diterima !== false, n = ok ? (c.nilai === null || c.nilai === undefined || c.nilai === '' ? angka_(b.nilai) : angka_(c.nilai)) : 0;
          if (n < 0 || n > angka_(b.nilai)) throw new Error('Bukti no. ' + b.no + ': nilai diakui harus antara 0 dan nilai bukti.');
          b.klaim = ok ? 'Diterima' : 'Ditolak'; b.nilai_diakui = n; diakui += n;
        } else { b.klaim = ''; b.nilai_diakui = ''; }
        if (bt.head.indexOf('klaim') >= 0) ubah_(bt, b);
      });
      r.status_lpj = hasil;
      if (keputusan === 'setuju') { r.realisasi = diakui; r.sisa = angka_(r.acc) - diakui; r.pengajuan_lpj = angka_(r.acc); r.status = 'Selesai'; }
    } else {
      var it = tabel_('Pengajuan_Item', true), rows = it.rows.filter(function (y) { return String(y.petugas_id).toUpperCase() === k.pid && String(y.periode) === k.per; });
      var urut = itemDb_(k.pid, k.per), tot = 0;
      // cocokkan urutan formAmbil ke baris sheet (item + uraian)
      var pakai = {};
      urut.forEach(function (fi, i) {
        var row = null;
        for (var j = 0; j < rows.length && !row; j++) if (!pakai[j] && String(rows[j].item).trim().toLowerCase() === fi.item.toLowerCase() && String(rows[j].uraian || rows[j].item) === fi.uraian) { pakai[j] = true; row = rows[j]; }
        if (!row) return;
        var a = keputusan === 'setuju' ? (acc && acc[i] !== null && acc[i] !== undefined && acc[i] !== '' ? angka_(acc[i]) : angka_(row.biaya)) : '';
        if (a !== '' && (a < 0 || a > angka_(row.biaya))) throw new Error(fi.uraian + ': ACC harus antara 0 dan Rp ' + angka_(row.biaya).toLocaleString('id-ID') + '.');
        row.acc = a; tot += a || 0; ubah_(it, row);
      });
      r.status_aju = hasil;
      if (keputusan === 'setuju') { r.acc = tot; if (String(r.status || '') !== 'Selesai') r.status = 'Menunggu LPJ'; }
    }
    r.catatan = catatan; r.verifikator = oleh_(u); r.waktu_verif = fmt_(new Date(), 'yyyy-MM-dd HH:mm');
    ubah_(x.t, r);
    log_(k.pid, k.per, jenis === 'lpj' ? 'LPJ' : 'Pengajuan', hasil, oleh_(u), catatan);
    return { id: id, status: hasil };
  } finally { lock.releaseLock(); }
}

/* ======================= Masuk ke dashboard tanpa login ulang ======================= */
/** Tiket sekali pakai (2 menit) untuk pengguna yang sedang masuk di form. */
function formTiketDashboard(token) {
  var u = sesi_(token);
  var id = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  CacheService.getScriptCache().put('tiket_' + id, u.username, 120);
  return DASHBOARD_URL + '?sso=' + id;
}
/** Dipanggil server Dashboard Agroman (UrlFetch) untuk menukar tiket dengan username. */
function cekTiket_(id) {
  id = String(id || '');
  var c = CacheService.getScriptCache(), user = /^[0-9a-f]{64}$/.test(id) ? c.get('tiket_' + id) : null;
  if (user) c.remove('tiket_' + id);
  return ContentService.createTextOutput(JSON.stringify({ ok: !!user, username: user || '' })).setMimeType(ContentService.MimeType.JSON);
}

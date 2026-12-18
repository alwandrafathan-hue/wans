/**
 * Agroman – Input Cepat & Dashboard
 * Tempel di: Ekstensi > Apps Script (file Code.gs)
 *
 * Aman untuk data lama:
 *  - Tidak mengubah susunan tab yang sudah ada.
 *  - Sel yang berisi rumus TIDAK pernah ditimpa (misalnya ACC, Nominal, Grand).
 *  - Hanya menulis ke sel yang kamu isi di form.
 */

var TABS = {
  pengiriman: { name: 'Pengiriman Berkas',   label: 'Pengiriman Berkas' },
  pengajuan:  { name: 'Monitoring Pengajuan', label: 'Pengajuan' },
  pencairan:  { name: 'Monitoring Pencairan', label: 'Pencairan' }
};
var SALDO_TAB = 'Monitoring Saldo';

/* ---------------- Menu ---------------- */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🌈 Agroman')
    .addItem('📝 Input cepat', 'bukaInput')
    .addItem('📊 Dashboard', 'bukaDashboard')
    .addSeparator()
    .addItem('➕ Tambah periode baru', 'tambahPeriode')
    .addItem('🎨 Warnai & bekukan judul tabel', 'rapikanTampilan')
    .addSeparator()
    .addItem('🌐 Buka website dashboard', 'bukaWebsite')
    .addItem('🔐 Atur PIN website', 'aturPinWebsite')
    .addSeparator()
    .addItem('📋 Siapkan Form Pengajuan & LPJ', 'siapkanForm')
    .addItem('📋 Link form petugas', 'bukaForm')
    .addToUi();
}

function bukaInput() {
  var html = HtmlService.createHtmlOutputFromFile('Sidebar').setTitle('Input Cepat Agroman');
  SpreadsheetApp.getUi().showSidebar(html);
}

function bukaDashboard() {
  var html = HtmlService.createHtmlOutputFromFile('Dashboard').setWidth(1200).setHeight(800);
  SpreadsheetApp.getUi().showModelessDialog(html, 'Dashboard Keuangan Agroman');
}

/* doGet (website) ada di file Web.gs */

/* ---------------- Membaca susunan tab lebar ---------------- */

function sheet_(name) {
  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Tab "' + name + '" tidak ditemukan.');
  return sh;
}

/** Mencari baris judul (yang berisi "Nama Agroman" di kolom B). */
function headerRow_(sh) {
  var colB = sh.getRange(1, 2, Math.min(10, sh.getMaxRows()), 1).getDisplayValues();
  for (var i = 0; i < colB.length; i++) {
    if (String(colB[i][0]).toLowerCase().indexOf('nama') === 0) return i + 1;
  }
  throw new Error('Judul "Nama Agroman" tidak ditemukan di tab ' + sh.getName());
}

function layout_(key) {
  var sh = sheet_(TABS[key].name);
  var h = headerRow_(sh);
  var lastCol = sh.getLastColumn();
  var top = sh.getRange(h, 1, 1, lastCol).getDisplayValues()[0];
  var sub = sh.getRange(h + 1, 1, 1, lastCol).getDisplayValues()[0];

  // Periode = sel judul yang terisi; lebarnya sampai judul berikutnya.
  var periods = [];
  var firstDataCol = 0;
  for (var c = 0; c < lastCol; c++) {
    if (sub[c] && !firstDataCol) firstDataCol = c + 1;
  }
  for (c = firstDataCol - 1; c < lastCol; c++) {
    if (top[c]) periods.push({ label: top[c].trim(), col: c + 1, fields: [] });
    if (periods.length && sub[c]) {
      periods[periods.length - 1].fields.push({ name: sub[c].trim(), col: c + 1 });
    }
  }

  // Nama agroman: mulai 2 baris di bawah judul, berhenti di baris kosong pertama.
  var start = h + 2;
  var n = Math.max(1, sh.getLastRow() - start + 1);
  var rows = sh.getRange(start, 2, n, 2).getDisplayValues();
  var names = [];
  for (var r = 0; r < rows.length; r++) {
    if (!rows[r][0]) break;
    names.push({ name: rows[r][0].trim(), area: rows[r][1], row: start + r, hidden: sh.isRowHiddenByUser(start + r) });
  }
  return { tab: TABS[key].name, header: h, periods: periods, names: names };
}

/** Dipanggil sidebar: daftar nama & periode untuk ketiga tab. */
function getMeta() {
  var out = {};
  Object.keys(TABS).forEach(function (k) {
    var l = layout_(k);
    out[k] = { label: TABS[k].label, names: l.names.filter(function (n) { return !n.hidden; }), periods: l.periods.map(function (p) {
      return { label: p.label, col: p.col, fields: p.fields };
    }) };
  });
  out.wilayah = daftarWilayah_();
  out.current = periodeSekarang_();
  return out;
}

/** Isi saat ini untuk satu nama + satu periode (supaya bisa di-update). */
function getEntry(key, row, periodCol) {
  var l = layout_(key);
  var p = l.periods.filter(function (x) { return x.col === Number(periodCol); })[0];
  if (!p) throw new Error('Periode tidak ditemukan.');
  var sh = sheet_(l.tab);
  return p.fields.map(function (f) {
    var cell = sh.getRange(Number(row), f.col);
    var v = cell.getValue();
    return {
      name: f.name, col: f.col,
      isDate: /tgl|tanggal/i.test(f.name),
      isNumber: !/tgl|tanggal|resi|ket|catatan/i.test(f.name),
      formula: !!cell.getFormula(),
      value: v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd') : v,
      display: cell.getDisplayValue()
    };
  });
}

/** Simpan isian form. Sel berumus dilewati. */
function saveEntry(key, row, values) {
  var l = layout_(key);
  var sh = sheet_(l.tab);
  var written = 0, skipped = [];
  Object.keys(values).forEach(function (col) {
    var cell = sh.getRange(Number(row), Number(col));
    if (cell.getFormula()) { skipped.push(sh.getRange(l.header + 1, Number(col)).getDisplayValue()); return; }
    var v = values[col];
    if (v === null || v === undefined) return;
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
      var d = v.split('-');
      v = new Date(Number(d[0]), Number(d[1]) - 1, Number(d[2]));
    } else if (typeof v === 'string' && /^-?[\d.]+$/.test(v.replace(/\./g, '')) && /nominal|pengajuan|acc|koreksi|sisa/i.test(sh.getRange(l.header + 1, Number(col)).getDisplayValue())) {
      v = Number(v.replace(/\./g, ''));
    }
    cell.setValue(v);
    written++;
  });
  SpreadsheetApp.flush();
  return { written: written, skipped: skipped };
}

/* ---------------- Transaksi kas (Monitoring Saldo) ---------------- */

function lastSaldoRow_(sh) {
  var n = sh.getLastRow();
  var vals = sh.getRange(1, 2, n, 5).getValues(); // B..F
  for (var r = n - 1; r >= 2; r--) {
    if (vals[r].some(function (x) { return x !== '' && x !== null; })) return r + 1;
  }
  return 2;
}

function daftarWilayah_() {
  var sh = sheet_(SALDO_TAB);
  var last = lastSaldoRow_(sh);
  var w = sh.getRange(3, 3, last - 2, 1).getDisplayValues();
  var seen = {};
  w.forEach(function (x) { var s = String(x[0]).trim().toUpperCase(); if (s && s !== '-') seen[s] = 1; });
  return Object.keys(seen).sort();
}

/** Tambah 1 baris transaksi. Kolom Grand diisi rumus otomatis. */
function addTransaksi(t) {
  var sh = sheet_(SALDO_TAB);
  var last = lastSaldoRow_(sh);
  var lastKet = String(sh.getRange(last, 2).getDisplayValue()).toLowerCase();
  var target;
  if (lastKet.indexOf('sisa saldo') === 0) {
    sh.insertRowBefore(last);           // taruh di atas baris "Sisa Saldo"
    target = last;
    var sisa = last + 1;
    sh.getRange(sisa, 7).setFormula('=G' + target + '+E' + sisa + '-F' + sisa);
  } else {
    target = last + 1;
  }
  sh.getRange(target - 1, 1, 1, 9).copyTo(sh.getRange(target, 1, 1, 9), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);

  var prevNo = sh.getRange(target - 1, 1).getValue();
  var d = String(t.tanggal || '').split('-');
  var tgl = d.length === 3 ? new Date(Number(d[0]), Number(d[1]) - 1, Number(d[2])) : new Date();
  var masuk = Number(String(t.masuk || '').replace(/\./g, '')) || '';
  var keluar = Number(String(t.keluar || '').replace(/\./g, '')) || '';
  sh.getRange(target, 1, 1, 6).setValues([[
    typeof prevNo === 'number' ? prevNo + 1 : 1,
    t.keterangan || '', (t.wilayah || '').toUpperCase(), tgl, masuk, keluar
  ]]);
  sh.getRange(target, 7).setFormula('=G' + (target - 1) + '+E' + target + '-F' + target);
  sh.getRange(target, 8, 1, 2).setValues([[t.penerima || '', t.rekening || '']]);
  SpreadsheetApp.flush();
  return { row: target, saldo: sh.getRange(target, 7).getValue() };
}

/* ---------------- Tambah periode ---------------- */

function tambahPeriode() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt('Tambah periode baru',
    'Tulis nama periode, contoh: Desember II 2026\n(Kolom baru ditambahkan di kanan tab Pengiriman Berkas, Pengajuan, dan Pencairan.)',
    ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var label = res.getResponseText().trim();
  if (!label) return;
  var hasil = [];
  Object.keys(TABS).forEach(function (k) {
    var l = layout_(k);
    if (l.periods.some(function (p) { return p.label.toLowerCase() === label.toLowerCase(); })) {
      hasil.push(TABS[k].label + ': sudah ada'); return;
    }
    var sh = sheet_(l.tab);
    var lastP = l.periods[l.periods.length - 1];
    var w = lastP.fields.length;
    var newCol = lastP.col + w;
    if (sh.getMaxColumns() < newCol + w - 1) sh.insertColumnsAfter(sh.getMaxColumns(), newCol + w - 1 - sh.getMaxColumns());
    var nRows = Math.max(l.names.length ? l.names[l.names.length - 1].row : l.header + 1, l.header + 1) - l.header + 1;
    var src = sh.getRange(l.header, lastP.col, nRows, w);
    var dst = sh.getRange(l.header, newCol, nRows, w);
    src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    sh.getRange(l.header + 1, lastP.col, 1, w).copyTo(sh.getRange(l.header + 1, newCol, 1, w));
    try { sh.getRange(l.header, newCol, 1, w).merge(); } catch (e) {}
    setJudul_(sh.getRange(l.header, newCol), label, sh.getRange(l.header, lastP.col));
    // Salin rumus dari periode sebelumnya (mis. ACC = Pengajuan - Koreksi), kosongkan angka.
    var rowsStart = l.header + 2, rowsN = l.names.length;
    if (rowsN) {
      var f = sh.getRange(rowsStart, lastP.col, rowsN, w).getFormulasR1C1();
      // Rumus yang merujuk tab lain (mis. Pencairan -> Pengajuan) tidak disalin, karena posisinya berbeda.
      var out = f.map(function (r) { return r.map(function (x) { return x && x.indexOf('!') < 0 ? x : ''; }); });
      var hasFormula = out.some(function (r) { return r.some(function (x) { return x; }); });
      if (hasFormula) {
        var rng = sh.getRange(rowsStart, newCol, rowsN, w);
        out.forEach(function (r, i) { r.forEach(function (x, j) { if (x) rng.getCell(i + 1, j + 1).setFormulaR1C1(x); }); });
      }
    }
    hasil.push(TABS[k].label + ': ditambahkan');
  });
  try { pasangRumus(); } catch (e) {}
  ui.alert('Periode "' + label + '"\n\n' + hasil.join('\n') + '\n\nNominal Pencairan otomatis = MAX(0; ACC - Sisa Sebelumnya).');
}

/* ---------------- Tampilan ---------------- */

function rapikanTampilan() {
  var warna = ['#12b76a', '#2e7dff', '#ff7a00', '#8b5cf6'];
  var list = [TABS.pengiriman.name, TABS.pengajuan.name, TABS.pencairan.name];
  list.forEach(function (name, i) {
    var sh = SpreadsheetApp.getActive().getSheetByName(name);
    if (!sh) return;
    var h = headerRow_(sh);
    sh.getRange(h, 1, 2, sh.getLastColumn())
      .setBackground(warna[i]).setFontColor('#ffffff').setFontWeight('bold')
      .setHorizontalAlignment('center').setVerticalAlignment('middle');
    sh.setFrozenRows(h + 1);
    sh.setFrozenColumns(3);
  });
  var s = SpreadsheetApp.getActive().getSheetByName(SALDO_TAB);
  if (s) {
    s.getRange(1, 1, 1, 9).setBackground(warna[3]).setFontColor('#ffffff').setFontWeight('bold');
    s.setFrozenRows(1);
  }
  SpreadsheetApp.getUi().alert('Selesai. Judul tabel diberi warna dan dibekukan supaya tetap terlihat saat menggulir.');
}

/* ---------------- Data dashboard ---------------- */

function kategori_(k, masuk) {
  var t = String(k).toLowerCase();
  if (masuk > 0) return t.indexOf('reimburs') >= 0 ? 'Reimbursement Masuk' : 'Pencairan Dana (UM/Kasbon)';
  if (t.indexOf('pengembalian') >= 0) return 'Pengembalian UM/Kasbon';
  if (t.indexOf('admin') >= 0) return 'Biaya Admin Bank';
  if (t.indexOf('seragam') >= 0 || t.indexOf('bordir') >= 0) return 'Seragam';
  if (t.indexOf('insentif') >= 0) return 'Insentif Petugas Lapang';
  if (/^(ops|operasional)\b/.test(t)) return 'Operasional Agroman';
  return 'Operasional Lain';
}

function getDashboardData() {
  var tz = Session.getScriptTimeZone();
  var sh = sheet_(SALDO_TAB);
  var last = lastSaldoRow_(sh);
  var v = sh.getRange(3, 1, last - 2, 9).getValues();
  var tx = [], lastDate = null, saldo = 0;
  v.forEach(function (r, i) {
    var ket = String(r[1] || '').replace(/\s+/g, ' ').trim();
    var masuk = Number(r[4]) || 0, keluar = Number(r[5]) || 0;
    saldo += masuk - keluar;
    if (!masuk && !keluar) return;
    var d = r[3] instanceof Date ? r[3] : lastDate;
    if (d && d.getFullYear() < 2000 && lastDate) { d = new Date(d); d.setFullYear(lastDate.getFullYear()); }
    if (d) lastDate = d;
    tx.push({
      tgl: d ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : '',
      ket: ket, wil: String(r[2] || '').trim().toUpperCase() || '-',
      masuk: masuk, keluar: keluar, saldo: saldo,
      kat: kategori_(ket, masuk), penerima: String(r[7] || ''), rek: String(r[8] || ''), row: i + 3
    });
  });

  // Ringkasan tiga tab lebar
  function wide(key) {
    var l = layout_(key), shw = sheet_(l.tab);
    if (!l.names.length) return { periods: [] };
    var first = l.names[0].row, n = l.names[l.names.length - 1].row - first + 1;
    var data = shw.getRange(first, 1, n, shw.getLastColumn()).getValues();
    return { periods: l.periods.map(function (p) {
      var o = { label: p.label, col: p.col, fields: p.fields, rows: [] };
      l.names.forEach(function (nm) {
        if (nm.hidden) return;
        var row = data[nm.row - first], rec = { nama: nm.name, area: nm.area, row: nm.row };
        p.fields.forEach(function (f) {
          var x = row[f.col - 1];
          rec[f.name] = x instanceof Date ? Utilities.formatDate(x, tz, 'yyyy-MM-dd') : x;
        });
        o.rows.push(rec);
      });
      return o;
    }) };
  }
  return {
    updated: Utilities.formatDate(new Date(), tz, 'd MMM yyyy HH:mm'),
    tx: tx,
    pengiriman: wide('pengiriman'),
    pengajuan: wide('pengajuan'),
    pencairan: wide('pencairan')
  };
}


/* =================== Perbaikan kolom periode =================== */


var NAMA_BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
var AWAL = { y: 2023, m: 11, h: 2 };   // Desember II 2023 = periode pertama

function labelPeriode_(p) { return NAMA_BULAN[p.m] + ' ' + (p.h === 1 ? 'I' : 'II') + ' ' + p.y; }
function berikut_(p) { return p.h === 1 ? { y: p.y, m: p.m, h: 2 } : (p.m === 11 ? { y: p.y + 1, m: 0, h: 1 } : { y: p.y, m: p.m + 1, h: 1 }); }
function urutanPeriode_(n) { var out = [], p = AWAL; for (var i = 0; i < n; i++) { out.push(labelPeriode_(p)); p = berikut_(p); } return out; }

/** Label periode untuk hari ini, mis. "Desember I 2026". */
function periodeSekarang_() {
  var d = new Date();
  return labelPeriode_({ y: d.getFullYear(), m: d.getMonth(), h: d.getDate() <= 15 ? 1 : 2 });
}

function cadangkanTab() {
  var ss = SpreadsheetApp.getActive();
  var tgl = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var hasil = [];
  Object.keys(TABS).forEach(function (k) {
    var nama = 'Backup ' + TABS[k].name + ' ' + tgl;
    if (ss.getSheetByName(nama)) { hasil.push(nama + ' (sudah ada)'); return; }
    var c = sheet_(TABS[k].name).copyTo(ss).setName(nama);
    c.setTabColor('#9ca3af');
    ss.setActiveSheet(c); ss.moveActiveSheet(ss.getNumSheets());
    hasil.push(nama);
  });
  ss.setActiveSheet(sheet_(TABS.pengiriman.name));
  Logger.log('Cadangan: ' + hasil.join(', '));
  return hasil;
}


/** Tulis judul periode. Kalau judul memakai dropdown (validasi), daftar dropdown diganti ke versi bertahun. */
function setJudul_(cell, label, contoh) {
  var src = contoh || cell;
  if (src.getDataValidation()) {
    var rule = SpreadsheetApp.newDataValidation().requireValueInList(urutanPeriode_(97), true).setAllowInvalid(false).build();
    cell.setDataValidation(rule);
  }
  cell.setNumberFormat('@').setValue(label);
}

/** Bulan yang disebut di judul lama (dari teks atau tanggal), -1 kalau tidak jelas. */
function bulanDariJudul_(cell) {
  var v = cell.getValue();
  if (v instanceof Date) return v.getMonth();   // header lama berupa tanggal: bulan = bulan periode
  var t = String(v).toLowerCase();
  for (var i = 0; i < NAMA_BULAN.length; i++) if (t.indexOf(NAMA_BULAN[i].toLowerCase()) >= 0) return i;
  return -1;
}

function betulkanJudul() {
  var log = [];
  Object.keys(TABS).forEach(function (k) {
    var l = layout_(k), sh = sheet_(l.tab);
    var benar = urutanPeriode_(l.periods.length);
    var bulanBenar = []; var p = AWAL;
    for (var i = 0; i < l.periods.length; i++) { bulanBenar.push(p.m); p = berikut_(p); }
    l.periods.forEach(function (per, i) {
      var cell = sh.getRange(l.header, per.col);
      var bLama = bulanDariJudul_(cell);
      if (bLama !== bulanBenar[i]) { log.push(TABS[k].label + ' kolom ' + per.col + ': "' + per.label + '" tidak cocok urutan, dilewati'); return; }
      if (cell.getDisplayValue() !== benar[i]) {
        setJudul_(cell, benar[i]);
        log.push(TABS[k].label + ': "' + per.label + '" -> "' + benar[i] + '"');
      }
    });
  });
  Logger.log(log.join('\n') || 'Semua judul sudah benar');
  return log;
}

/** Tambah satu periode di kanan (tanpa dialog). */
function tambahPeriode_(k, label) {
  var l = layout_(k);
  if (l.periods.some(function (p) { return p.label.toLowerCase() === label.toLowerCase(); })) return false;
  var sh = sheet_(l.tab);
  var lastP = l.periods[l.periods.length - 1];
  var w = lastP.fields.length;
  var newCol = lastP.col + w;
  if (sh.getMaxColumns() < newCol + w - 1) sh.insertColumnsAfter(sh.getMaxColumns(), newCol + w - 1 - sh.getMaxColumns() + 20);
  var lastRow = l.names.length ? l.names[l.names.length - 1].row : l.header + 1;
  var nRows = lastRow - l.header + 1;
  sh.getRange(l.header, lastP.col, nRows, w).copyTo(sh.getRange(l.header, newCol, nRows, w), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sh.getRange(l.header + 1, lastP.col, 1, w).copyTo(sh.getRange(l.header + 1, newCol, 1, w));
  try { sh.getRange(l.header, newCol, 1, w).merge(); } catch (e) {}
  setJudul_(sh.getRange(l.header, newCol), label, sh.getRange(l.header, lastP.col));
  if (l.names.length) {
    var start = l.header + 2;
    var f = sh.getRange(start, lastP.col, l.names.length, w).getFormulasR1C1();
    var rng = sh.getRange(start, newCol, l.names.length, w);
    f.forEach(function (r, i) { r.forEach(function (x, j) { if (x && x.indexOf('!') < 0) rng.getCell(i + 1, j + 1).setFormulaR1C1(x); }); });
  }
  return true;
}

/** Tambah semua periode berurutan sampai label target (mis. "Desember II 2026"). */
function tambahSampai(target) {
  target = target || 'Desember II 2026';
  var log = [];
  Object.keys(TABS).forEach(function (k) {
    var n = layout_(k).periods.length, urut = urutanPeriode_(n + 200), added = 0;
    for (var i = n; i < urut.length; i++) {
      if (tambahPeriode_(k, urut[i])) added++;
      if (urut[i] === target) break;
    }
    log.push(TABS[k].label + ': +' + added + ' periode');
  });
  SpreadsheetApp.flush();
  Logger.log(log.join('\n'));
  return log;
}

/** Langkah 1+2 sekaligus. */
function perbaikiKolom() {
  cadangkanTab();
  betulkanJudul();
}


/* =================== Rumus baku Pengajuan & Pencairan =================== */

var MULAI_RUMUS = 'Agustus I 2024';

function fieldCol_(p, nama) {
  var f = p.fields.filter(function (x) { return x.name.toLowerCase().replace(/\s+/g, ' ').trim() === nama.toLowerCase(); })[0];
  return f ? f.col : 0;
}

/**
 * Untuk periode mulai Agustus I 2024:
 *  - Pencairan Nominal yang kosong diisi =MAX(0; ACC - Sisa Sebelumnya) dari tab Pengajuan.
 *  - ACC di Pengajuan diberi peringatan bila lebih besar dari Pengajuan (semua periode).
 * Data lama tidak diubah; masalahnya hanya diberi catatan (note) "[Cek finance]".
 */
function pasangRumus() {
  var urut = urutanPeriode_(200), mulai = urut.indexOf(MULAI_RUMUS), febI = urut.indexOf('Februari I 2024');
  var lp = layout_('pengajuan'), lc = layout_('pencairan');
  var shP = sheet_(lp.tab), shC = sheet_(lc.tab);
  var rowP = {}; lp.names.forEach(function (n) { rowP[n.name.toUpperCase()] = n.row; });
  var perP = {}; lp.periods.forEach(function (p) { perP[p.label.toLowerCase()] = p; });
  var qP = "'" + lp.tab + "'!";
  var isi = 0, aturan = 0, catatan = 0;

  lc.periods.forEach(function (pc) {
    var idx = urut.indexOf(pc.label);
    var pp = perP[pc.label.toLowerCase()];
    if (!pp) return;
    var cNom = fieldCol_(pc, 'nominal'), cAcc = fieldCol_(pp, 'acc'), cSisa = fieldCol_(pp, 'sisa sebelumnya');
    if (!cNom || !cAcc) return;
    var baru = idx >= mulai;
    lc.names.forEach(function (n) {
      var r = rowP[n.name.toUpperCase()];
      if (!r) return;
      var cell = shC.getRange(n.row, cNom);
      var acc = shP.getRange(r, cAcc).getA1Notation();
      var sisa = cSisa ? shP.getRange(r, cSisa).getA1Notation() : null;
      if (baru) {
        if (!cell.getFormula() && cell.getValue() === '') {
          cell.setFormula('=IF(N(' + qP + acc + ')=0;"";MAX(0;' + qP + acc + (sisa ? '-N(' + qP + sisa + ')' : '') + '))');
          isi++;
        }
      } else {
        var v = cell.getValue(), a = shP.getRange(r, cAcc).getValue(), s = sisa ? shP.getRange(r, cSisa).getValue() : 0;
        var harus = Math.max(0, (Number(a) || 0) - (Number(s) || 0));
        var msg = '';
        if (typeof v === 'number' && v < 0) msg = 'Pencairan minus. Transfer tidak bisa minus; di Monitoring Saldo tercatat 0. Kekurangannya seharusnya terbawa ke Sisa periode berikutnya.';
        else if (idx >= febI && typeof v === 'number' && typeof a === 'number' && Math.abs(v - harus) > 1)
          msg = 'Tidak cocok dengan ACC - Sisa: seharusnya ' + harus.toLocaleString('id-ID') + ', tercatat ' + v.toLocaleString('id-ID') + '. Cek bukti transfer / angka Sisa.';
        if (msg && cell.getNote().indexOf('[Cek finance]') < 0) { cell.setNote('[Cek finance] ' + msg); catatan++; }
      }
    });
  });

  try { aturanACC(); } catch (e) { Logger.log('aturanACC: ' + e); }
  SpreadsheetApp.flush();
  var hasil = 'Rumus diisi: ' + isi + ' sel. Aturan ACC: ' + aturan + ' periode. Catatan data lama: ' + catatan + ' sel.';
  Logger.log(hasil);
  return hasil;
}

/** Peringatan ACC > Pengajuan (semua periode) + catatan untuk data lama. */
function aturanACC() {
  var urut = urutanPeriode_(200), mulai = urut.indexOf(MULAI_RUMUS);
  var lp = layout_('pengajuan'), shP = sheet_(lp.tab), aturan = 0, catatan = 0;
  lp.periods.forEach(function (pp) {
    var cAcc = fieldCol_(pp, 'acc'), cPj = fieldCol_(pp, 'pengajuan');
    if (!cAcc || !cPj || !lp.names.length) return;
    var first = lp.names[0].row, nRow = lp.names[lp.names.length - 1].row - first + 1;
    var rng = shP.getRange(first, cAcc, nRow, 1);
    var refAcc = shP.getRange(first, cAcc).getA1Notation(), refPj = shP.getRange(first, cPj).getA1Notation();
    var rule = SpreadsheetApp.newDataValidation()
      .requireFormulaSatisfied('=OR(ISBLANK(' + refAcc + ');N(' + refAcc + ')<=N(' + refPj + '))')
      .setAllowInvalid(true).setHelpText('ACC lebih besar dari Pengajuan. Pastikan ada persetujuan khusus.').build();
    rng.setDataValidation(rule); aturan++;
    if (urut.indexOf(pp.label) < mulai) {
      var pjs = shP.getRange(first, cPj, nRow, 1).getValues(), accs = rng.getValues();
      accs.forEach(function (x, i) {
        if (typeof x[0] === 'number' && typeof pjs[i][0] === 'number' && x[0] > pjs[i][0]) {
          var c = rng.getCell(i + 1, 1);
          if (c.getNote().indexOf('[Cek finance]') < 0) { c.setNote('[Cek finance] ACC lebih besar dari Pengajuan. Pastikan ada persetujuan khusus.'); catatan++; }
        }
      });
    }
  });
  SpreadsheetApp.flush();
  Logger.log('Aturan ACC: ' + aturan + ' periode. Catatan: ' + catatan);
}

/** Sekali pakai (2026-12-08): perbaiki data lama yang pasti salah. Semua perubahan dicatat di note sel + log. */
function perbaikiDataLama() {
  var urut = urutanPeriode_(200), mulai = urut.indexOf(MULAI_RUMUS);
  var lc = layout_('pencairan'), sh = sheet_(lc.tab), tz = Session.getScriptTimeZone(), log = [];
  lc.periods.forEach(function (pc) {
    if (urut.indexOf(pc.label) >= mulai) return;
    var cNom = fieldCol_(pc, 'nominal'), cTgl = fieldCol_(pc, 'tgl transfer');
    lc.names.forEach(function (n) {
      if (cNom) {
        var cell = sh.getRange(n.row, cNom), v = cell.getValue(), f = cell.getFormula();
        if (typeof v === 'number' && v < 0) {
          if (f) cell.setFormula('=MAX(0;' + f.slice(1) + ')'); else cell.setValue(0);
          cell.setNote('[Diperbaiki 2026-12-08] Semula ' + v.toLocaleString('id-ID') + ' (minus). Disamakan dengan Monitoring Saldo: transfer 0. Kekurangan terbawa ke Sisa periode berikutnya.');
          log.push(cell.getA1Notation() + ' ' + n.name + ' ' + pc.label + ': ' + v + ' -> 0');
        }
      }
      if (cTgl) {
        var t = sh.getRange(n.row, cTgl), d = t.getValue();
        if (d instanceof Date && Utilities.formatDate(d, tz, 'yyyy-MM-dd') === '2023-06-22') {
          t.setValue(new Date(2024, 0, 22));
          t.setNote('[Diperbaiki 2026-12-08] Semula 22/06/2023 (salah ketik). Monitoring Saldo: transfer Januari II tanggal 22/01/2024.');
          log.push(t.getA1Notation() + ' ' + n.name + ' ' + pc.label + ': 22/06/2023 -> 22/01/2024');
        }
      }
    });
  });
  SpreadsheetApp.flush();
  Logger.log(log.length + ' sel diubah:\n' + log.join('\n'));
}

/** Sekali pakai (2026-12-08): samakan Sisa Sebelumnya di Pengajuan dengan transfer di Monitoring Saldo. */
function samakanSaldo() {
  var sh = sheet_(TABS.pengajuan.name), log = [];
  var fix = [
    { a1: 'V5',  nama: 'FIBRI DEDY SYAPUTRA', per: 'Februari II 2024', lama: 1105000, baru: 720000, ket: 'ACC 1.825.000 - transfer 1.105.000 (Monitoring Saldo baris 63)' },
    { a1: 'P10', nama: 'M. MINANURAHMAN',     per: 'Januari II 2024',  lama: 464829,  baru: 539829, ket: 'ACC 1.635.000 - transfer 1.095.171 (Monitoring Saldo baris 40)' }
  ];
  fix.forEach(function (f) {
    var c = sh.getRange(f.a1), nm = String(sh.getRange(c.getRow(), 2).getValue()).toUpperCase().trim();
    if (c.getFormula()) { log.push(f.a1 + ' dilewati: berisi rumus'); return; }
    if (nm !== f.nama || Math.abs(Number(c.getValue()) - f.lama) > 1) { log.push(f.a1 + ' dilewati: isi/nama tidak sesuai (' + nm + ', ' + c.getValue() + ')'); return; }
    c.setValue(f.baru);
    c.setNote('[Diperbaiki 2026-12-08] Sisa Sebelumnya ' + f.per + ' semula ' + f.lama.toLocaleString('id-ID') + '. Disamakan dengan Monitoring Saldo: ' + f.ket + '.');
    log.push(f.a1 + ' ' + f.nama + ' ' + f.per + ': ' + f.lama + ' -> ' + f.baru);
  });
  SpreadsheetApp.flush();
  Logger.log(log.join('\n'));
}


/* ===== 2026-12-08: isi Monitoring Pencairan dari Monitoring Saldo (Mei II 2024 dst.) ===== */
var WIL_BARIS = {'JAWA TIMUR 1':3,'JAWA TIMUR 2':4,'JAWA TIMUR 3':5,'JAWA TIMUR 4':6,'JAWA TENGAH 1':7,'JAWA TENGAH 2':8,'JAWA TENGAH 3':9,'JAWA TENGAH 4':10,'JAWA BARAT 1':11,'JABAR 1':11,'JAWA BARAT 2':14,'BALI-NUSA TENGGARA':13,'BALI 1':13,'DRONE':15,'KALIMANTAN':16,'SUMATERA 1':17,'SUMATERA 2':18,'JAWA TIMUR 5':19,'BALI 2':20,'NUSA TENGGARA':21};

function tok_(s) {
  var t = String(s || '').toLowerCase().replace(/dzul fiqar/g, 'dzulfiqar').replace(/[^a-z ]/g, ' ').split(/\s+/);
  return t.filter(function (x) { return x && ['m', 'muhamad', 'muhammad'].indexOf(x) < 0; });
}

/** Susun daftar transfer per (baris Pencairan, periode) dari Monitoring Saldo, mulai Mei II 2024. */
function susunIsiSaldo_() {
  var sh = sheet_(SALDO_TAB), n = sh.getLastRow(), v = sh.getRange(1, 1, n, 9).getValues();
  var BL = NAMA_BULAN, rx = new RegExp('(' + BL.join('|') + ')\\s*(?:periode\\s*)?(1|2|II|I)\\b', 'i');
  var year = 2023, lastm = 11, saldo = {};
  for (var i = 0; i < n; i++) {
    var k = String(v[i][1] || '').trim();
    if (!/^(operasional|ops)\b/i.test(k)) continue;
    var m = k.match(rx); if (!m) continue;
    var mi = BL.map(function (b) { return b.toLowerCase(); }).indexOf(m[1].toLowerCase());
    var h = (m[2] === '1' || m[2] === 'I') ? 'I' : 'II';
    if (mi < lastm - 6) year++;
    lastm = mi;
    var y = k.match(/20\d\d/); if (y) year = Number(y[0]);
    var lab = BL[mi] + ' ' + h + ' ' + year;
    (saldo[lab] = saldo[lab] || []).push({ row: i + 1, wil: String(v[i][2]).trim().toUpperCase(), tgl: v[i][3], kredit: v[i][5], pen: v[i][7] });
  }
  var lc = layout_('pencairan'), urut = lc.periods.map(function (p) { return p.label; }), mulai = urut.indexOf('Mei II 2024');
  var nama = {}; lc.names.forEach(function (x) { nama[x.row] = x.name; });
  var out = [], asing = {};
  lc.periods.slice(mulai).forEach(function (p) {
    var ct = fieldCol_(p, 'tgl transfer'), cn = fieldCol_(p, 'nominal'), g = {};
    (saldo[p.label] || []).forEach(function (s) {
      var r = WIL_BARIS[s.wil]; if (!r) { asing[s.wil] = 1; return; }
      (g[r] = g[r] || []).push(s);
    });
    Object.keys(g).forEach(function (r) {
      var sl = g[r], tot = 0, tgl = null, pens = {}, note = [];
      sl.forEach(function (s) {
        var x = typeof s.kredit === 'number' ? s.kredit : Number(String(s.kredit).replace(/\./g, '').replace(',', '.'));
        if (!isNaN(x) && s.kredit !== '' && s.kredit !== null) tot += x;
        if (!tgl) {
          if (s.tgl instanceof Date) tgl = s.tgl;
          else { var d = String(s.tgl || '').match(/^\s*(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/); if (d) tgl = new Date(+d[3], +d[2] - 1, +d[1]); }
        }
        if (s.pen) pens[String(s.pen).trim()] = 1;
      });
      var rn = tok_(nama[r]);
      var beda = Object.keys(pens).filter(function (pn) { return !tok_(pn).some(function (t) { return rn.indexOf(t) >= 0; }); });
      if (beda.length) note.push('Penerima: ' + Object.keys(pens).sort().join(', '));
      if (sl.length > 1) note.push('Gabungan ' + sl.length + ' transfer');
      if (!tgl && sl.some(function (s) { return s.tgl !== '' && s.tgl !== null; })) note.push('Tanggal di Saldo: ' + sl[0].tgl);
      out.push({ r: +r, ct: ct, cn: cn, tgl: tgl, nom: tot, note: 'Monitoring Saldo baris ' + sl.map(function (s) { return s.row; }).join(', ') + (note.length ? '. ' + note.join('. ') : '') });
    });
  });
  return { list: out, asing: Object.keys(asing) };
}

/** Uji tanpa menulis apa pun. */
function cobaIsiSaldo() {
  var x = susunIsiSaldo_(), tot = 0, bertgl = 0;
  x.list.forEach(function (e) { tot += e.nom; if (e.tgl) bertgl++; });
  Logger.log('Transfer: ' + x.list.length + ', total ' + tot + ', bertanggal ' + bertgl + ', wilayah asing: ' + x.asing.join('|') + '\nContoh: ' + JSON.stringify(x.list.slice(0, 3)));
}

function cadanganSore_() {
  var ss = SpreadsheetApp.getActive();
  ['Monitoring Saldo', 'Monitoring Pencairan'].forEach(function (n) {
    var nm = 'Backup ' + n + ' 2026-12-08 sore';
    if (ss.getSheetByName(nm)) return;
    var c = ss.getSheetByName(n).copyTo(ss).setName(nm);
    c.setTabColor('#9e9e9e');
    ss.setActiveSheet(c); ss.moveActiveSheet(ss.getNumSheets());
  });
}

function tukarNamaMeiI_() {
  var sh = sheet_(SALDO_TAB), a = sh.getRange('C141:I142').getValues();
  var bali = String(a[0][0]).toUpperCase().indexOf('BALI') === 0, jabar = String(a[1][0]).toUpperCase().indexOf('JAWA BARAT 2') === 0;
  if (!(bali && jabar && /prawira/i.test(a[0][5]) && /made/i.test(a[1][5]))) { Logger.log('Saldo 141-142 dilewati: isi tidak sesuai ' + JSON.stringify(a)); return; }
  sh.getRange('H141:I141').setValues([[a[1][5], a[1][6]]]);
  sh.getRange('H142:I142').setValues([[a[0][5], a[0][6]]]);
  sh.getRange('H141').setNote('[Diperbaiki 2026-12-08] Nama & rekening ditukar dengan baris 142 (konfirmasi Wans: Bali = Made Ari, Jabar = Wira).');
  sh.getRange('H142').setNote('[Diperbaiki 2026-12-08] Nama & rekening ditukar dengan baris 141 (konfirmasi Wans: Bali = Made Ari, Jabar = Wira).');
  Logger.log('Saldo 141-142: nama/rekening ditukar');
}

function barisBaruPencairan_() {
  var sh = sheet_(TABS.pencairan.name);
  if (String(sh.getRange('B19').getValue()).trim()) return;
  sh.insertRowsAfter(18, 3);
  sh.getRange(18, 1, 1, sh.getLastColumn()).copyTo(sh.getRange(19, 1, 3, sh.getLastColumn()), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sh.getRange('A19:C21').setValues([[17, 'BAGUS BUDIONO', 'Jatim5'], [18, 'KINDU', 'Bali2'], [19, 'LALU IMAM SYAPUTRAWAN', 'NusaTenggara']]);
  Logger.log('Pencairan: 3 baris baru (Jatim5, Bali2, Nusa Tenggara)');
}

/** Jalankan ini. Bisa dijalankan ulang: lanjut dari posisi terakhir bila sempat terhenti. */
function isiPencairanDariSaldo() {
  var t0 = Date.now(), props = PropertiesService.getScriptProperties();
  var i = Number(props.getProperty('ISI_SALDO_I') || 0);
  if (i === 0) { cadanganSore_(); tukarNamaMeiI_(); barisBaruPencairan_(); }
  var sh = sheet_(TABS.pencairan.name), ISI = susunIsiSaldo_().list;
  for (; i < ISI.length; i++) {
    if (Date.now() - t0 > 270000) { props.setProperty('ISI_SALDO_I', String(i)); SpreadsheetApp.flush(); Logger.log('Berhenti di ' + i + '/' + ISI.length + ', jalankan lagi.'); return; }
    var e = ISI[i];
    if (e.tgl) sh.getRange(e.r, e.ct).setValue(e.tgl);
    var c = sh.getRange(e.r, e.cn);
    c.setValue(e.nom);
    c.setNote('[Diisi 2026-12-08 dari ' + e.note + ']');
  }
  props.deleteProperty('ISI_SALDO_I');
  SpreadsheetApp.flush();
  Logger.log('Selesai: ' + ISI.length + ' transfer diisi.');
}


/* =================== Nama agroman terbaru (2026-12-09) =================== */
/* Baris = slot wilayah. Nama diganti ke pemegang terbaru; nama/baris lama disembunyikan,
   data lengkap sebelum perubahan disimpan di tab "Arsip <tab> 2026-12-09". */

var AGROMAN_AKTIF = [
  { area: 'jatim1',  nama: 'SULTON DZUL FIQAR' },
  { area: 'jatim2',  nama: 'AGUS SUPRAYITNO' },
  { area: 'jatim3',  nama: 'FIBRI DEDY SYAPUTRA' },
  { area: 'jatim4',  nama: 'WINDU ARI WIBOWO' },
  { area: 'jateng1', nama: 'ALFAN IBRIZHUN' },
  { area: 'jateng2', nama: 'EHUD HEROTAMA' },
  { area: 'jateng3', nama: 'ERIEC FAHMI FAZA' },
  { area: 'jateng4', nama: 'FARID MUDZAKIR' },
  { area: 'jabar',   nama: 'PRAWIRA HADI',       cari: /prawira|wira/i },
  { area: 'bali',    nama: 'I MADE SEMARA GIRI', cari: /made|semara/i }
];

function rencanaNama_(k) {
  var l = layout_(k), dipakai = {}, rencana = [];
  AGROMAN_AKTIF.forEach(function (a) {
    var cocok = l.names.filter(function (n) {
      var ar = String(n.area).toLowerCase().replace(/\s+/g, '');
      return a.cari ? a.cari.test(n.name) : ar === a.area;
    });
    if (cocok.length !== 1) { rencana.push({ slot: a, masalah: cocok.length + ' baris cocok: ' + cocok.map(function (c) { return c.row + ' ' + c.name; }).join(', ') }); return; }
    dipakai[cocok[0].row] = 1;
    rencana.push({ slot: a, row: cocok[0].row, lama: cocok[0].name });
  });
  var sembunyi = l.names.filter(function (n) { return !dipakai[n.row]; });
  return { tab: l.tab, rencana: rencana, sembunyi: sembunyi };
}

/** Uji coba: hanya menulis log, tidak mengubah sheet. */
function cekNamaAgroman() {
  var out = [];
  Object.keys(TABS).forEach(function (k) {
    var r = rencanaNama_(k);
    out.push('== ' + r.tab);
    r.rencana.forEach(function (x) { out.push(x.masalah ? '  !! ' + x.slot.nama + ': ' + x.masalah : '  baris ' + x.row + ': ' + x.lama + ' -> ' + x.slot.nama); });
    out.push('  disembunyikan: ' + r.sembunyi.map(function (n) { return n.row + ' ' + n.name; }).join(', '));
  });
  Logger.log(out.join('\n'));
  return out;
}

/** Arsipkan 3 tab, ganti nama per wilayah, sembunyikan baris nama lama. */
function perbaruiNamaAgroman() {
  var ss = SpreadsheetApp.getActive(), tgl = '2026-12-09', log = [];
  var semua = Object.keys(TABS).map(function (k) { return { k: k, r: rencanaNama_(k) }; });
  var masalah = [];
  semua.forEach(function (x) { x.r.rencana.forEach(function (p) { if (p.masalah) masalah.push(x.r.tab + ' / ' + p.slot.nama + ': ' + p.masalah); }); });
  if (masalah.length) throw new Error('Dibatalkan, tidak ada yang diubah:\n' + masalah.join('\n'));
  semua.forEach(function (x) {
    var nama = 'Arsip ' + TABS[x.k].name + ' ' + tgl;
    if (!ss.getSheetByName(nama)) {
      var c = sheet_(TABS[x.k].name).copyTo(ss).setName(nama);
      c.setTabColor('#9ca3af');
      ss.setActiveSheet(c); ss.moveActiveSheet(ss.getNumSheets());
      log.push('Arsip dibuat: ' + nama);
    }
  });
  semua.forEach(function (x) {
    var sh = sheet_(x.r.tab), arsip = 'Arsip ' + x.r.tab + ' ' + tgl;
    x.r.rencana.forEach(function (p) {
      var cell = sh.getRange(p.row, 2);
      if (String(cell.getDisplayValue()).trim() === p.slot.nama) return;
      cell.setValue(p.slot.nama);
      cell.setNote('Nama sebelumnya: ' + p.lama + '. Diganti ' + tgl + '; data lama lengkap di tab "' + arsip + '".');
      log.push(x.r.tab + ' baris ' + p.row + ': ' + p.lama + ' -> ' + p.slot.nama);
    });
    x.r.sembunyi.forEach(function (n) { sh.hideRows(n.row); });
    log.push(x.r.tab + ': disembunyikan ' + x.r.sembunyi.length + ' baris (' + x.r.sembunyi.map(function (n) { return n.name; }).join(', ') + ')');
  });
  ss.setActiveSheet(sheet_(TABS.pengiriman.name));
  SpreadsheetApp.flush();
  Logger.log(log.join('\n'));
  return log;
}

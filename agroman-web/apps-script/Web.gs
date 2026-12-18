/**
 * Agroman – Website Dashboard (Aplikasi web)
 * File baru di project Apps Script yang sama (Ekstensi > Apps Script > + > Skrip, beri nama "Web").
 *
 * Website membaca dan menulis langsung ke sheet ini memakai fungsi yang sudah ada di Code.gs
 * (getDashboardData, getEntry, saveEntry, addTransaksi). Aturan aman tetap berlaku:
 * sel berumus tidak pernah ditimpa, susunan tab tidak diubah.
 *
 * Keamanan: website selalu meminta PIN (menu 🌈 Agroman > 🔐 Atur PIN website).
 * Selama PIN belum diatur, website terkunci dan tidak menampilkan data.
 */

var WEB_JUDUL = 'Monitoring Keuangan Agroman';

function doGet(e) {
  // ?page=form = Form Pengajuan & LPJ untuk agroman / manager area (lihat Form.gs).
  var form = e && e.parameter && e.parameter.page === 'form';
  return HtmlService.createHtmlOutputFromFile(form ? 'Form' : 'App')
    .setTitle(form ? FORM_JUDUL : WEB_JUDUL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    // Supaya bisa dibungkus di situs sendiri (Netlify / GitHub Pages) lewat iframe.
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ---------------- PIN & sesi ---------------- */

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }

function rahasia_() {
  var s = prop_('WEB_RAHASIA');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); PropertiesService.getScriptProperties().setProperty('WEB_RAHASIA', s); }
  return s;
}

function tanda_(teks) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(String(teks), rahasia_())).replace(/=+$/, '');
}

function cekSesi_(token) {
  // Aman secara bawaan: tanpa PIN, website tidak menampilkan data sama sekali.
  if (!prop_('WEB_PIN')) throw new Error('PIN website belum diatur. Pemilik sheet: menu 🌈 Agroman → 🔐 Atur PIN website.');
  var a = String(token || '').split('.');
  if (a.length !== 2 || !(Number(a[0]) > Date.now()) || tanda_(a[0]) !== a[1]) throw new Error('SESI_HABIS');
}

/** Info awal untuk halaman (tanpa data keuangan). */
function webInfo() {
  return { judul: WEB_JUDUL, perluPin: true, pinBelum: !prop_('WEB_PIN'), sheet: SpreadsheetApp.getActive().getName() };
}

function webMasuk(pin, ingat) {
  var p = prop_('WEB_PIN');
  if (!p) throw new Error('PIN website belum diatur. Pemilik sheet: menu 🌈 Agroman → 🔐 Atur PIN website.');
  if (String(pin || '').trim() !== p) { Utilities.sleep(1000); throw new Error('PIN salah. Coba lagi.'); }
  var exp = Date.now() + (ingat ? 30 : 1) * 24 * 3600 * 1000;
  return { token: exp + '.' + tanda_(exp), exp: exp };
}

/** Menu sheet: atur / ganti / hapus PIN. Mengganti PIN membuat semua perangkat harus masuk ulang. */
function aturPinWebsite() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt('🔐 PIN website',
    'Tulis PIN baru (minimal 4 karakter). Kosongkan lalu OK untuk menghapus PIN.\n' +
    'Semua perangkat yang sudah masuk akan diminta masuk ulang.', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var pin = res.getResponseText().trim();
  var props = PropertiesService.getScriptProperties();
  props.deleteProperty('WEB_RAHASIA');
  if (!pin) { props.deleteProperty('WEB_PIN'); ui.alert('PIN dihapus. Website sekarang terkunci (tidak menampilkan data) sampai PIN baru diatur.'); return; }
  if (pin.length < 4) { ui.alert('PIN terlalu pendek, minimal 4 karakter. Tidak ada yang diubah.'); return; }
  props.setProperty('WEB_PIN', pin);
  ui.alert('PIN website disimpan.');
}

/** Menu sheet: tampilkan link website. */
function bukaWebsite() {
  var url = ScriptApp.getService().getUrl();
  var ui = SpreadsheetApp.getUi();
  if (!url) {
    ui.alert('Website belum diterapkan.\n\nDi editor Apps Script: Terapkan > Penerapan baru > pilih jenis "Aplikasi web" > ' +
      'Jalankan sebagai: Saya, Yang memiliki akses: Siapa saja > Terapkan. Lihat PANDUAN-WEBSITE.');
    return;
  }
  var html = HtmlService.createHtmlOutput(
    '<div style="font-family:Arial;padding:6px 4px;font-size:14px">' +
    '<p>Link website dashboard:</p><p><a href="' + url + '" target="_blank" style="color:#2e7dff;font-weight:bold;word-break:break-all">' + url + '</a></p>' +
    '<p style="color:#667085;font-size:12px">Simpan link ini di HP (Tambahkan ke layar utama) supaya bisa dibuka seperti aplikasi.</p></div>'
  ).setWidth(460).setHeight(190);
  ui.showModalDialog(html, '🌐 Website dashboard');
}

/* ---------------- API untuk website ---------------- */

function webData(token) {
  cekSesi_(token);
  var d = getDashboardData();
  d.wilayah = daftarWilayah_();
  d.sekarang = periodeSekarang_();
  d.sheetUrl = SpreadsheetApp.getActive().getUrl();
  d.saldoGid = sheet_(SALDO_TAB).getSheetId();
  d.gid = {};
  Object.keys(TABS).forEach(function (k) { d.gid[k] = sheet_(TABS[k].name).getSheetId(); });
  return d;
}

function webAmbil(token, key, row, col) {
  cekSesi_(token);
  if (!TABS[key]) throw new Error('Tab tidak dikenal.');
  return getEntry(key, row, col);
}

function webSimpan(token, key, row, values) {
  cekSesi_(token);
  if (!TABS[key]) throw new Error('Tab tidak dikenal.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return saveEntry(key, row, values || {}); } finally { lock.releaseLock(); }
}

function webTambahTransaksi(token, t) {
  cekSesi_(token);
  if (!t || (!Number(String(t.masuk || '').replace(/\./g, '')) && !Number(String(t.keluar || '').replace(/\./g, ''))))
    throw new Error('Isi nominal Masuk atau Keluar.');
  if (!String(t.keterangan || '').trim()) throw new Error('Keterangan wajib diisi.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return addTransaksi(t); } finally { lock.releaseLock(); }
}

/** Tambah periode berikutnya di ketiga tab sekaligus (format & rumus ikut). */
function webTambahPeriode(token) {
  cekSesi_(token);
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var n = 0;
    Object.keys(TABS).forEach(function (k) { n = Math.max(n, layout_(k).periods.length); });
    var label = urutanPeriode_(n + 1)[n];
    var log = tambahSampai(label);
    try { pasangRumus(); } catch (e) { log.push('Rumus: ' + e.message); }
    return { label: label, log: log };
  } finally { lock.releaseLock(); }
}

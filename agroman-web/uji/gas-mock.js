// Minimal Apps Script mock: enough for form-db/Kode.gs (Agroman Database).
const vm = require('vm'), fs = require('fs'), crypto = require('crypto'), path = require('path');
function pad(n, w = 2) { return String(n).padStart(w, '0'); }
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function formatDate(d, tz, p) {
  return p.replace(/yyyy|yy|MMM|MM|M|dd|d|HH|mm|ss/g, t => ({ yyyy: d.getFullYear(), yy: pad(d.getFullYear() % 100), MMM: MON[d.getMonth()], MM: pad(d.getMonth() + 1), M: d.getMonth() + 1, dd: pad(d.getDate()), d: d.getDate(), HH: pad(d.getHours()), mm: pad(d.getMinutes()), ss: pad(d.getSeconds()) })[t]);
}
function disp(v) { if (v instanceof Date) return formatDate(v, '', 'd/M/yyyy'); return v === null || v === undefined ? '' : String(v); }
class Sheet {
  constructor(name) { this.name = name; this.d = []; this.f = {}; this.hidden = {}; this.id = Math.floor(Math.random() * 1e6); }
  getName() { return this.name; }
  getSheetId() { return this.id; }
  getLastRow() { for (let r = this.d.length; r > 0; r--) if ((this.d[r - 1] || []).some(x => x !== '' && x !== null && x !== undefined)) return r; return 0; }
  getLastColumn() { return Math.max(0, ...this.d.map(r => { for (let c = r.length; c > 0; c--) if (r[c - 1] !== '' && r[c - 1] !== undefined) return c; return 0; })); }
  getMaxRows() { return Math.max(1000, this.d.length); }
  get(r, c) { return ((this.d[r - 1] || [])[c - 1]) ?? ''; }
  set(r, c, v) { while (this.d.length < r) this.d.push([]); this.d[r - 1][c - 1] = v; delete this.f[r + ',' + c]; }
  getRange(r, c, nr = 1, nc = 1) { return new Range(this, r, c, nr, nc); }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  appendRow(a) { const r = this.getLastRow() + 1; a.forEach((v, i) => this.set(r, i + 1, v)); }
  deleteRow(r) { this.d.splice(r - 1, 1); }
  deleteRows(r, n) { this.d.splice(r - 1, n); }
  isRowHiddenByUser(r) { return !!this.hidden[r]; }
  hideRows(r) { this.hidden[r] = 1; }
  setFrozenRows() { return this; } setTabColor() { return this; }
}
class Range {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() { const o = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) row.push(this.sh.get(this.r + i, this.c + j)); o.push(row); } return o; }
  getDisplayValues() { return this.getValues().map(r => r.map(disp)); }
  getValue() { return this.sh.get(this.r, this.c); }
  getDisplayValue() { return disp(this.getValue()); }
  setValue(v) { this.sh.set(this.r, this.c, v); return this; }
  setValues(a) { if (a.length !== this.nr || a[0].length !== this.nc) throw new Error(`setValues dims ${a.length}x${a[0].length} vs ${this.nr}x${this.nc}`); a.forEach((row, i) => row.forEach((v, j) => this.sh.set(this.r + i, this.c + j, v))); return this; }
  getFormula() { return this.sh.f[this.r + ',' + this.c] || ''; }
  setFormula(f) { this.sh.f[this.r + ',' + this.c] = f; return this; }
  setFontWeight() { return this; } setBackground() { return this; } setFontColor() { return this; } setDataValidation() { return this; }
  setNote() { return this; } getNote() { return ''; } getA1Notation() { return 'X' + this.r; }
}
function makeCtx(root, srcFiles) {
  const sheets = [], props = {}, files = [];
  const ss = {
    getSheetByName: n => sheets.find(s => s.name === n) || null,
    insertSheet: n => { const s = new Sheet(n); sheets.push(s); return s; },
    getName: () => 'Monitoring Agroman (mock)', getUrl: () => 'https://docs.google.com/mock', getSheets: () => sheets,
  };
  const b64 = b => Buffer.from(b).toString('base64');
  const folders = {};
  function folder(id) {
    if (folders[id]) return folders[id];
    const sub = {};
    return (folders[id] = { getId: () => id,
      createFile: blob => { files.push(blob); const fid = 'F' + files.length; return { getId: () => fid, setSharing() {} }; },
      getFoldersByName: n => { const a = sub[n] ? [sub[n]] : []; return { hasNext: () => a.length > 0, next: () => a.shift() }; },
      createFolder: n => (sub[n] = folder(id + '/' + n)) });
  }
  const ctx = {
    console, Date, Math, JSON, String, Number, Object, Array, RegExp, Error, isFinite, parseInt, Buffer,
    Logger: { log: (...a) => {} },
    SpreadsheetApp: { getActive: () => ss, openById: () => ss, flush() {}, getUi() { throw new Error('no ui'); },
      newDataValidation() { const c = { requireValueInList: () => c, setAllowInvalid: () => c, setHelpText: () => c, build: () => ({}) }; return c; } },
    Session: { getScriptTimeZone: () => 'Asia/Jakarta' },
    Utilities: {
      formatDate, getUuid: () => crypto.randomUUID(), sleep() {},
      base64EncodeWebSafe: x => Buffer.from(x).toString('base64url'),
      base64DecodeWebSafe: s => Array.from(Buffer.from(s, 'base64url')),
      base64Encode: x => Buffer.from(x).toString('base64'),
      base64Decode: s => Array.from(Buffer.from(s, 'base64')),
      computeHmacSha256Signature: (v, k) => Array.from(crypto.createHmac('sha256', k).update(v).digest()),
      computeDigest: (alg, v) => Array.from(crypto.createHash('sha256').update(v).digest()),
      DigestAlgorithm: { SHA_256: 'sha256' },
      newBlob: (bytes, type, name) => ({ getDataAsString: () => Buffer.from(bytes).toString('utf8'), bytes, type, name }),
    },
    CacheService: { getScriptCache: () => { const m = (globalThis.__cache = globalThis.__cache || {}); return { get: k => m[k] ?? null, put: (k, v) => { m[k] = String(v); }, remove: k => { delete m[k]; } }; } },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ text: t, setMimeType() { return this; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/MOCK/exec' }) },
    DriveApp: { Access: { ANYONE_WITH_LINK: 1 }, Permission: { VIEW: 1 },
      getFolderById: id => folder(id), createFolder: n => folder('FOLDER-' + n) },
    HtmlService: {},
  };
  vm.createContext(ctx);
  for (const f of srcFiles || ["Kode.gs"]) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  ctx.__sheets = sheets; ctx.__files = files; ctx.__Sheet = Sheet;
  return ctx;
}
// Tab berbentuk tabel: baris 1 judul kolom, baris berikutnya data.
function seedTable(ctx, name, head, rows) {
  const sh = ctx.SpreadsheetApp.getActive().insertSheet(name);
  [head].concat(rows || []).forEach((r, i) => r.forEach((v, j) => sh.set(i + 1, j + 1, v)));
  return sh;
}
module.exports = { makeCtx, seedTable };

const assert = require('assert');
const { makeCtx, seedWide } = require('./gas-mock');
const ctx = makeCtx(require('path').join(__dirname, '..', 'apps-script'));
const P = 'Desember II 2026';
seedWide(ctx, 'Monitoring Pengajuan', ['Desember I 2026', P], ['Sisa Sebelumnya', 'Pengajuan', 'Koreksi', 'ACC'], 'ACC');
seedWide(ctx, 'Pengiriman Berkas', ['Desember I 2026', P], ['Tgl Kirim', 'Tgl Terima', 'No. Resi']);
seedWide(ctx, 'Monitoring Pencairan', [P], ['Nominal']);
const log = ctx.siapkanForm();
console.log(log.join('\n'));
assert.strictEqual(ctx.siapkanForm().length, 0, 'rerun is a no-op');
const pg = ctx.SpreadsheetApp.getActive().getSheetByName('Form Pengguna');
const users = ctx.tabel_('pengguna').rows;
console.log('users:', users.map(u => u.Nama + '/' + u.Peran + '/' + u.Wilayah).join(' | '));
users.forEach(u => pg.getRange(u._row, 4).setValue('1234'));
const login = n => ctx.formMasuk(n, '1234', true);
assert.throws(() => ctx.formMasuk('SULTON DZUL FIQAR', '9999'), /salah/);
const ag = login('sulton dzul fiqar');
assert.ok(String(pg.getRange(users.find(u => u.Nama === 'SULTON DZUL FIQAR')._row, 4).getValue()).startsWith('h:'), 'pin hashed');
const ag2 = login('ALFAN IBRIZHUN');
const maJatim = login('Manager Area JATIM'), maJateng = login('Manager Area JATENG'), ops = login('Manajer Operasional');
const T = ag.token;
const keg = [{ tanggal: '2026-12-16', sesi: 'Pagi', deskripsi: 'Sosialisasi poktan', kabupaten: 'Gresik', lokasi: 'Desa A', distributor: 'CV X', mitra: 'Poktan Y', menginap: true },
             { tanggal: '2026-12-16', sesi: 'Siang', deskripsi: '', kabupaten: '', lokasi: '' }];
const item = [{ jumlah: 4, biaya: 200000 }, { jumlah: 1, biaya: 250000 }, { jumlah: 1, biaya: 30000 }, { jumlah: 3, biaya: 1 }, {}, { jumlah: 1, biaya: 100000 }];
// draft
let r = ctx.formSimpanPengajuan(T, { periode: P, item, kegiatan: keg }, false);
assert.strictEqual(r.status, 'Draft');
// submit fails without PIC confirmation
assert.throws(() => ctx.formSimpanPengajuan(T, { id: r.id, periode: P, item, kegiatan: keg }, true), /PIC/);
assert.throws(() => ctx.formSimpanPengajuan(T, { periode: P, item, kegiatan: keg }, false), /sudah ada/);
assert.throws(() => ctx.formSimpanPengajuan(T, { id: r.id, periode: P, item, kegiatan: [{ tanggal: '2026-12-02', sesi: 'Pagi', deskripsi: 'x' }] }, false), /di luar periode/);
r = ctx.formSimpanPengajuan(T, { id: r.id, periode: P, item, kegiatan: keg, konfirmasiPic: true, catatan: 'ok' }, true);
assert.strictEqual(r.status, 'Diajukan');
let full = ctx.formAmbil(T, 'pengajuan', r.id);
assert.strictEqual(full.item[3].biaya, 60000, 'sewa = 3 x 20000');
assert.strictEqual(full.total, 640000);
assert.strictEqual(full.kegiatan.length, 1);
assert.strictEqual(full.bolehUbah, false);
// agroman cannot edit submitted
assert.throws(() => ctx.formSimpanPengajuan(T, { id: r.id, periode: P, item, kegiatan: keg }, false), /tidak bisa diubah/);
// visibility
assert.strictEqual(ctx.formData(ag2.token).pengajuan.length, 0, 'other agroman sees nothing');
assert.strictEqual(ctx.formData(maJateng.token).pengajuan.length, 0, 'other area MA sees nothing');
assert.strictEqual(ctx.formData(maJatim.token).pengajuan.length, 1);
assert.throws(() => ctx.formAmbil(maJateng.token, 'pengajuan', r.id), /akses/);
assert.throws(() => ctx.formPutuskan(maJateng.token, 'pengajuan', r.id, 'setuju', '', null), /berwenang/);
assert.throws(() => ctx.formPutuskan(maJatim.token, 'pengajuan', r.id, 'revisi', '', null), /alasan/);
// revisi round-trip
ctx.formPutuskan(maJatim.token, 'pengajuan', r.id, 'revisi', 'BBM terlalu besar', null);
assert.strictEqual(ctx.formAmbil(T, 'pengajuan', r.id).bolehUbah, true);
item[0].biaya = 150000;
ctx.formSimpanPengajuan(T, { id: r.id, periode: P, item, kegiatan: keg, konfirmasiPic: true }, true);
assert.throws(() => ctx.formPutuskan(maJatim.token, 'pengajuan', r.id, 'setuju', '', [999999, 250000, 30000, 60000, 0, 100000]), /ACC harus/);
const res = ctx.formPutuskan(maJatim.token, 'pengajuan', r.id, 'setuju', '', [150000, 200000, 30000, 60000, 0, 100000]);
console.log('monitoring:', res.monitoring);
full = ctx.formAmbil(T, 'pengajuan', r.id);
assert.strictEqual(full.status, 'Disetujui'); assert.strictEqual(full.acc, 540000); assert.strictEqual(full.total, 590000);
const mp = ctx.SpreadsheetApp.getActive().getSheetByName('Monitoring Pengajuan');
// row 5 = SULTON, P period starts col 4+4=8: Sisa(8) Pengajuan(9) Koreksi(10) ACC(11, formula)
assert.strictEqual(mp.get(5, 9), 590000); assert.strictEqual(mp.get(5, 10), 50000); assert.strictEqual(mp.get(5, 11), '', 'ACC formula untouched');
assert.ok(/rumus dilewati: ACC/.test(res.monitoring));
// LPJ
const up = ctx.formUnggahFoto(T, 'struk.jpg', 'data:image/jpeg;base64,' + Buffer.from('jpegbytes').toString('base64'));
assert.ok(/drive.google.com\/file\/d\/F1/.test(up.url));
assert.throws(() => ctx.formUnggahFoto(T, 'x', 'data:text/html;base64,AAAA'), /foto/);
const bukti = [{ tanggal: '2026-12-16', kategori: 'BBM', uraian: 'Pertalite', nilai: 50000, lokasi: 'Gresik', keterangan: 'SPBU 1', foto: up.url },
               { tanggal: '2026-12-17', kategori: 'Penginapan', uraian: 'Hotel', nilai: 250000, lokasi: 'Gresik', keterangan: 'Hotel X', foto: up.url, pihak3: true },
               { tanggal: '2026-12-18', kategori: 'Lainnya', uraian: 'Makan', nilai: 40000, lokasi: 'Gresik', keterangan: '', foto: '' }];
let l = ctx.formSimpanLpj(T, { periode: P, kegiatan: [Object.assign({}, keg[0], { simakmur: true })], bukti }, false);
assert.throws(() => ctx.formSimpanLpj(T, { id: l.id, periode: P, kegiatan: [keg[0]], bukti }, true), /unggah foto/);
bukti[2].foto = up.url;
l = ctx.formSimpanLpj(T, { id: l.id, periode: P, kegiatan: [Object.assign({}, keg[0], { simakmur: true })], bukti, noResi: 'JNE123', tglKirim: '2026-12-18' }, true);
console.log('berkas:', l.berkas);
const pb = ctx.SpreadsheetApp.getActive().getSheetByName('Pengiriman Berkas');
assert.strictEqual(pb.get(5, 9), 'JNE123'); assert.ok(pb.get(5, 7) instanceof Date);
let lf = ctx.formAmbil(T, 'lpj', l.id);
assert.strictEqual(lf.total, 340000); assert.strictEqual(lf.accPengajuan, 540000); assert.strictEqual(lf.sisa, 200000);
assert.strictEqual(lf.kegiatan[0].simakmur, 'Ya');
ctx.formPutuskan(maJatim.token, 'lpj', l.id, 'setuju', 'Makan tidak bisa diklaim', null, [{ diterima: true }, { diterima: true, nilai: 200000 }, { diterima: false }]);
lf = ctx.formAmbil(ops.token, 'lpj', l.id);
assert.strictEqual(lf.diakui, 250000); assert.strictEqual(lf.sisa, 290000);
assert.strictEqual(lf.bukti.map(b => b.klaim).join(), 'Diterima,Diterima,Ditolak');
const od = ctx.formData(ops.token);
assert.strictEqual(od.agroman.length, 10); assert.strictEqual(od.lpj.length, 1);
// deactivated user loses session
const sr = users.find(u => u.Nama === 'ALFAN IBRIZHUN')._row; pg.getRange(sr, 5).setValue('Tidak');
assert.throws(() => ctx.formData(ag2.token), /SESI_HABIS/);
assert.throws(() => ctx.formData(T.replace(/.$/, 'x')), /SESI_HABIS/);
console.log('riwayat rows:', ctx.tabel_('riwayat').rows.length);
console.log('ALL PASS');

// Uji form-db/Kode.gs terhadap tiruan Agroman Database (struktur sama dengan aslinya, data rekaan).
const assert = require('assert');
const { makeCtx, seedTable } = require('./gas-mock');
const ctx = makeCtx(require('path').join(__dirname, '..', 'form-db'));
const K = ctx.kunciSekarang_(), P = ctx.labelDariKunci_(K), KL = ctx.geser_(K, -1);
const hari = ctx.batas_(K).awal, tgl = d => { const x = new Date(hari); x.setDate(x.getDate() + d); return ctx.fmt_(x); };

seedTable(ctx, 'Petugas', ['id', 'wilayah', 'nama'], [['JATIM1', 'Jawa Timur 1', 'Sulton'], ['JATIM2', 'Jawa Timur 2', 'Agus'], ['JABAR', 'Jawa Barat', 'Dedi']]);
seedTable(ctx, 'Pengguna', ['nama', 'peran', 'petugas_id', 'email', 'aktif', 'token', 'link', 'username', 'password'], [
  ['Sulton', 'Petugas', 'JATIM1', '', 'Ya', '', '', 'sulton', 'p1'],
  ['Agus', 'Petugas', 'JATIM2', '', 'Ya', '', '', 'agus', 'p2'],
  ['Mgr Jatim', 'Manager', 'JATIM1,JATIM3', '', 'Ya', '', '', 'mj', 'p3'],
  ['Mgr Jabar', 'Manager', 'JABAR', '', 'Ya', '', '', 'mb', 'p4'],
  ['Monitoring Semua', 'Manager', 'SEMUA', '', 'Ya', '', '', 'ops', 'p5'],
  ['Admin', 'Admin', '', '', 'Ya', '', '', 'admin', 'p6'],
  ['Lama', 'Petugas', 'JABAR', '', 'Tidak', '', '', 'lama', 'p7']]);
seedTable(ctx, 'Aturan', ['item', 'batas', 'satuan', 'catatan'], [['BBM', 300000, 'per periode (2 minggu)', 'maks Rp50.000 per struk'], ['Penginapan', 250000, 'per malam', ''], ['Sewa Kendaraan', 20000, 'per hari', '']]);
const PH = ['petugas_id', 'periode', 'tahun', 'bulan', 'ke', 'pengajuan', 'acc', 'realisasi', 'pengajuan_lpj', 'sisa', 'resi', 'file_pengajuan', 'file_lpj', 'status', 'status_aju', 'status_lpj', 'catatan', 'verifikator', 'waktu_verif'];
// Periode lalu milik JATIM1, hasil Sinkron Drive (status_aju kosong)
seedTable(ctx, 'Periode', PH, [['JATIM1', KL, 2026, 12, 1, 500000, 450000, 430000, 450000, 20000, '', 'PENGAJUAN/1. Jatim 1 (Sulton)/P - lalu.xlsx', 'LPJ/PJ - lalu.xlsx', 'Selesai', '', '', '', '', '']]);
seedTable(ctx, 'Pengajuan_Item', ['petugas_id', 'periode', 'item', 'uraian', 'satuan', 'jumlah', 'biaya', 'acc'], [
  ['JATIM1', KL, 'BBM', 'BBM', 'Paket', 6, 300000, 300000],
  ['JATIM1', KL, 'Sosialisasi', 'Konsumsi Sosialisasi', 'Kegiatan', 1, 100000, 100000],
  ['JATIM1', KL, 'Sosialisasi', 'Insentif Tenaga', 'Kegiatan', 1, 100000, 50000]]);
seedTable(ctx, 'Kegiatan', ['petugas_id', 'periode', 'jenis', 'deskripsi', 'kabupaten', 'kecamatan', 'distributor', 'mitra', 'keterangan', 'tanggal', 'sesi', 'simakmur'], [
  ['JATIM1', KL, 'Rencana', 'Kunjungan lama', 'Gresik', 'Manyar', '', '', '', '2026-01-01', 'Pagi', '']]);
seedTable(ctx, 'Bukti', ['petugas_id', 'periode', 'foto', 'no', 'tanggal', 'item', 'item_asli', 'nilai', 'lokasi', 'keterangan', 'foto_id'], [
  ['JATIM1', KL, 'JATIM1/x_01.jpg', 1, '2026-01-02', 'BBM', 'BBM', 50000, 'Gresik', 'SPBU', 'abc']]);
seedTable(ctx, 'Log_Verifikasi', ['waktu', 'petugas_id', 'periode', 'jenis', 'keputusan', 'oleh', 'catatan'], []);

const info = ctx.formInfo();
assert.strictEqual(info.sekarang, P);
assert.strictEqual(info.item.find(i => i.item === 'Sewa Kendaraan').tarif, 20000);
assert.strictEqual(info.item.find(i => i.item === 'BBM').jenisBatas, 'total');

// login pakai username/password tab Pengguna
assert.throws(() => ctx.formMasuk('sulton', 'salah'), /salah/);
assert.throws(() => ctx.formMasuk('lama', 'p7'), /salah/, 'nonaktif');
const ag = ctx.formMasuk('Sulton', 'p1', true), ag2 = ctx.formMasuk('agus', 'p2'), mj = ctx.formMasuk('mj', 'p3'), mb = ctx.formMasuk('mb', 'p4'), ops = ctx.formMasuk('ops', 'p5'), adm = ctx.formMasuk('admin', 'p6');
assert.strictEqual(ag.user.peran, 'agroman'); assert.strictEqual(mj.user.peran, 'ma'); assert.strictEqual(ops.user.peran, 'ops'); assert.strictEqual(adm.user.peran, 'admin');

// data dari Drive ikut tampil
let d = ctx.formData(ag.token);
assert.strictEqual(d.pengajuan.length, 1);
assert.strictEqual(d.pengajuan[0].status, 'Disetujui');
assert.ok(/^Drive: P - lalu.xlsx$/.test(d.pengajuan[0].sumber), d.pengajuan[0].sumber);
assert.strictEqual(d.lpj[0].sisa, 20000);
assert.strictEqual(ctx.formData(mb.token).pengajuan.length, 0, 'MA Jabar tidak lihat Jatim');
assert.strictEqual(ctx.formData(mj.token).pengajuan.length, 1);
assert.strictEqual(ctx.formData(ops.token).agroman.length, 3);
const lama = ctx.formAmbil(ag.token, 'pengajuan', 'JATIM1|' + KL);
assert.strictEqual(lama.item.filter(x => x.item === 'Sosialisasi').length, 2, 'dua baris sosialisasi tetap');
assert.strictEqual(lama.bolehUbah, true, 'petugas boleh merevisi kapan saja');
assert.strictEqual(ctx.formAmbil(mj.token, 'pengajuan', 'JATIM1|' + KL).bolehUbah, false, 'manajer tidak mengubah isian');
assert.throws(() => ctx.formAmbil(ag2.token, 'pengajuan', 'JATIM1|' + KL), /akses/);

// pengajuan baru dari form
const item = info.item.map(i => ({ item: i.item, uraian: i.item, satuan: i.satuan, jumlah: 0, biaya: 0 }));
item[0].jumlah = 8; item[0].biaya = 400000;          // BBM melebihi 300rb per periode -> peringatan
item[3].jumlah = 3; item[3].biaya = 1;               // sewa -> 3 x 20rb
item[5].jumlah = 1; item[5].biaya = 150000;          // sosialisasi tanpa PIC -> peringatan
item.push({ item: 'Lainnya', uraian: 'Parkir', satuan: 'Kali', jumlah: 2, biaya: 10000 });
const keg = [{ tanggal: tgl(0), sesi: 'Pagi', deskripsi: 'Sosialisasi poktan', kabupaten: 'Gresik', lokasi: 'Manyar', distributor: 'CV X', mitra: 'Poktan Y', menginap: true }, { tanggal: tgl(0), sesi: 'Siang' }];
let r = ctx.formSimpanPengajuan(ag.token, { periode: P, item, kegiatan: keg, catatan: 'mohon' }, false);
assert.strictEqual(r.status, 'Draf');
assert.throws(() => ctx.formSimpanPengajuan(ag.token, { periode: P, item, kegiatan: [{ tanggal: '2020-01-01', deskripsi: 'x' }] }, false), /di luar periode/);
assert.throws(() => ctx.formSimpanPengajuan(mj.token, { agroman: 'JATIM1', periode: P, item, kegiatan: keg }, false), /pemilik/);
r = ctx.formSimpanPengajuan(ag.token, { id: r.id, periode: P, item, kegiatan: keg, catatan: 'mohon' }, true);
assert.strictEqual(r.status, 'Diajukan');
assert.ok(r.peringatan.some(w => /BBM melebihi/.test(w)) && r.peringatan.some(w => /PIC/.test(w)), r.peringatan.join('|'));
const tPer = ctx.tabel_('Periode', true).rows.find(x => x.petugas_id === 'JATIM1' && x.periode === K);
assert.strictEqual(tPer.pengajuan, 400000 + 60000 + 150000 + 10000);
assert.strictEqual(tPer.file_pengajuan, 'Form'); assert.strictEqual(tPer.status_aju, 'Diajukan');
const rows = ctx.tabel_('Pengajuan_Item', true).rows.filter(x => x.periode === K);
assert.strictEqual(rows.length, 7);
assert.ok(rows.find(x => x.uraian === 'Parkir' && x.item === 'Lainnya'));
assert.strictEqual(ctx.tabel_('Pengajuan_Item', true).rows.filter(x => x.periode === KL).length, 3, 'data Drive periode lain utuh');
const kg = ctx.tabel_('Kegiatan', true).rows.filter(x => x.periode === K);
assert.strictEqual(kg.length, 1); assert.strictEqual(kg[0].kecamatan, 'Manyar'); assert.strictEqual(kg[0].keterangan, '√');
assert.throws(() => ctx.formSimpanPengajuan(ag.token, { id: r.id, item, kegiatan: keg }, false), /Kirim revisi/);
assert.throws(() => ctx.formSimpanPengajuan(mj.token, { id: r.id, item, kegiatan: keg }, true), /pemilik/);
let f = ctx.formAmbil(ag.token, 'pengajuan', r.id);
assert.strictEqual(f.catatanAgroman, 'mohon');
assert.strictEqual(ctx.formData(mj.token).pengajuan.find(x => x.id === r.id).sumber, 'Form');

// manager area: revisi lalu setuju
assert.throws(() => ctx.formPutuskan(mb.token, 'pengajuan', r.id, 'setuju'), /berwenang/);
assert.throws(() => ctx.formPutuskan(mj.token, 'pengajuan', r.id, 'revisi', ''), /alasan/);
ctx.formPutuskan(mj.token, 'pengajuan', r.id, 'revisi', 'BBM kebanyakan');
f = ctx.formAmbil(ag.token, 'pengajuan', r.id);
assert.strictEqual(f.status, 'Dikembalikan'); assert.strictEqual(f.bolehUbah, true);
item[0].biaya = 300000; item[0].jumlah = 6;
r = ctx.formSimpanPengajuan(ag.token, { id: r.id, item, kegiatan: keg, konfirmasiPic: true }, true);
assert.strictEqual(r.peringatan.length, 0, r.peringatan.join('|'));
f = ctx.formAmbil(mj.token, 'pengajuan', r.id);
assert.strictEqual(f.bolehPutus, true);
const acc = f.item.map(x => x.biaya); acc[f.item.findIndex(x => x.uraian === 'Parkir')] = 0;
assert.throws(() => ctx.formPutuskan(mj.token, 'pengajuan', r.id, 'setuju', '', f.item.map(x => x.biaya + 1)), /ACC harus/);
ctx.formPutuskan(mj.token, 'pengajuan', r.id, 'setuju', '', acc);
d = ctx.formData(ag.token);
const aju = d.pengajuan.find(x => x.id === r.id);
assert.strictEqual(aju.status, 'Disetujui'); assert.strictEqual(aju.acc, 510000);
assert.ok(/Mgr Jatim \(Manager Area\)/.test(aju.oleh));
const logs = ctx.tabel_('Log_Verifikasi', true).rows;
assert.deepStrictEqual(logs.map(x => x.keputusan).join(','), 'Diajukan,Dikembalikan,Diajukan,Disetujui');

// petugas merevisi pengajuan yang sudah disetujui: ACC batal, perlu disetujui ulang
const rv = ctx.formSimpanPengajuan(ag.token, { id: r.id, item, kegiatan: keg, konfirmasiPic: true }, true);
assert.strictEqual(rv.status, 'Diajukan'); assert.strictEqual(rv.revisi, true);
let pr = ctx.tabel_('Periode', true).rows.find(x => x.petugas_id === 'JATIM1' && x.periode === K);
assert.strictEqual(Number(pr.acc), 0, 'ACC lama dibatalkan');
assert.ok(ctx.tabel_('Pengajuan_Item', true).rows.filter(x => x.periode === K).every(x => x.acc === ''), 'ACC item dikosongkan');
assert.ok(/Revisi oleh petugas \(sebelumnya Disetujui, ACC Rp 510\.000 dibatalkan\)/.test(ctx.tabel_('Log_Verifikasi', true).rows.slice(-1)[0].catatan));
f = ctx.formAmbil(mj.token, 'pengajuan', r.id);
assert.strictEqual(f.bolehPutus, true);
ctx.formPutuskan(mj.token, 'pengajuan', r.id, 'setuju', '', acc);
assert.strictEqual(ctx.formData(ag.token).pengajuan.find(x => x.id === r.id).acc, 510000);

// aplikasi per peran
assert.throws(() => ctx.formMasuk('mj', 'p3', false, 'petugas'), /khusus petugas/);
assert.throws(() => ctx.formMasuk('Sulton', 'p1', false, 'manajer'), /khusus manajer/);
ctx.formMasuk('Sulton', 'p1', false, 'petugas'); ctx.formMasuk('ops', 'p5', false, 'manajer');
ctx.formMasuk('admin', 'p6', false, 'petugas'); ctx.formMasuk('admin', 'p6', false, 'manajer');

// LPJ
const rl = ctx.formRencanaUntukLpj(ag.token, 'JATIM1', P);
assert.strictEqual(rl.acc, 510000); assert.strictEqual(rl.kegiatan.length, 1);
const foto = ctx.formUnggahFoto(ag.token, 'a.jpg', 'data:image/jpeg;base64,' + Buffer.from('x').toString('base64'));
const bukti = [{ tanggal: tgl(1), kategori: 'BBM', uraian: 'Pertalite', nilai: 50000, lokasi: 'Gresik', keterangan: 'SPBU', foto: foto.url, pihak3: false },
               { tanggal: tgl(1), kategori: 'Penginapan', uraian: 'Hotel', nilai: 250000, lokasi: 'Gresik', keterangan: 'Hotel A', foto: foto.url, pihak3: true }];
assert.throws(() => ctx.formSimpanLpj(ag.token, { periode: P, kegiatan: rl.kegiatan, bukti: [{ tanggal: tgl(1), kategori: 'BBM', uraian: 'x', nilai: 1 }] }, true), /unggah foto/);
let l = ctx.formSimpanLpj(ag.token, { periode: P, kegiatan: rl.kegiatan.map(k => Object.assign({}, k, { simakmur: true })), bukti, noResi: 'JNE123' }, true);
assert.strictEqual(l.status, 'Diajukan');
let per = ctx.tabel_('Periode', true).rows.find(x => x.petugas_id === 'JATIM1' && x.periode === K);
assert.strictEqual(per.realisasi, 300000); assert.strictEqual(per.sisa, 210000); assert.strictEqual(per.resi, 'JNE123');
assert.strictEqual(per.status_aju, 'Disetujui', 'status pengajuan tidak terganggu');
const bk = ctx.tabel_('Bukti', true);
assert.ok(bk.head.includes('klaim'));
assert.strictEqual(bk.rows.filter(x => x.periode === K).length, 2);
assert.strictEqual(bk.rows.filter(x => x.periode === KL).length, 1, 'bukti Drive utuh');
ctx.formPutuskan(ops.token, 'lpj', l.id, 'setuju', '', null, [{ diterima: true }, { diterima: true, nilai: 200000 }]);
d = ctx.formData(mj.token);
const lp = d.lpj.find(x => x.id === l.id);
assert.strictEqual(lp.status, 'Disetujui'); assert.strictEqual(lp.total, 250000); assert.strictEqual(lp.sisa, 260000);
const lf = ctx.formAmbil(ag.token, 'lpj', l.id);
assert.strictEqual(lf.bukti[1].diakui, 200000); assert.strictEqual(lf.bukti[1].pihak3, true);
assert.strictEqual(lf.kegiatan[0].simakmur, true);
assert.strictEqual(lf.bolehUbah, true);
assert.throws(() => ctx.formSimpanLpj(ag.token, { id: l.id, kegiatan: lf.kegiatan, bukti, noResi: 'JNE123' }, false), /Kirim revisi/);
const l2 = ctx.formSimpanLpj(ag.token, { id: l.id, kegiatan: lf.kegiatan, bukti, noResi: 'JNE124' }, true);
assert.strictEqual(l2.status, 'Diajukan');
assert.ok(ctx.tabel_('Bukti', true).rows.filter(x => x.periode === K).every(x => x.klaim === '' && x.nilai_diakui === ''), 'pengakuan lama dibatalkan');
assert.strictEqual(ctx.formAmbil(ops.token, 'lpj', l.id).bolehPutus, true);

// dashboard tanpa login ulang: tiket sekali pakai
const url = ctx.formTiketDashboard(mj.token);
assert.ok(url.startsWith(ctx.DASHBOARD_URL + '?sso='));
const tk = url.split('sso=')[1];
assert.deepStrictEqual(JSON.parse(ctx.doGet({ parameter: { cekTiket: tk } }).text), { ok: true, username: 'mj' });
assert.deepStrictEqual(JSON.parse(ctx.doGet({ parameter: { cekTiket: tk } }).text).ok, false, 'sekali pakai');
assert.strictEqual(JSON.parse(ctx.doGet({ parameter: { cekTiket: 'x' } }).text).ok, false);

// sesi
assert.throws(() => ctx.formData('1.abc.def'), /SESI_HABIS/);
console.log('ALL PASS');

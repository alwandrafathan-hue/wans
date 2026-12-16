# video-tools

Skrip `videotool.py` untuk:

1. **Konversi** video apa pun (MTS/M2TS dari handycam, AVI, MOV, MKV, WMV, MPG, dll.) ke **MP4 H.264 + AAC** yang bisa diputar di semua perangkat, termasuk opsi turun ke **720p**.
2. **Meningkatkan kualitas** video: upscale (lanczos), mengurangi noise/bintik (hqdn3d), menajamkan (unsharp), dan CRF lebih rendah.
3. **Memperbaiki audio**: mendeteksi video yang **tidak punya audio** atau **audionya senyap**, lalu mengisinya dengan audio dari file lain atau track hening, dan mengubah audio ke AAC.

Skrip juga otomatis menghilangkan garis-garis **interlace** (umum pada file `.MTS` handycam) memakai filter `bwdif`.

> **Kenapa video MTS sering "tidak ada suaranya"?** File `.MTS` dari handycam biasanya memakai audio **AC-3 (Dolby Digital)**. Banyak player (HP, browser, Windows Media Player lama, TV) tidak bisa memutar AC-3, sehingga gambarnya jalan tapi suaranya hilang. Setelah `convert` atau `fix-audio`, audio diubah ke **AAC** sehingga suaranya muncul di mana saja.

---

## 1. Persiapan (sekali saja)

Butuh **Python 3** dan **ffmpeg**.

### Windows

1. Pasang Python dari <https://www.python.org/downloads/> (centang **"Add python.exe to PATH"** saat instalasi).
2. Pasang ffmpeg lewat Command Prompt / PowerShell:
   ```bat
   winget install --id Gyan.FFmpeg -e
   ```
   Tutup lalu buka lagi Command Prompt, kemudian cek:
   ```bat
   ffmpeg -version
   python --version
   ```

### Mac

1. Pasang Homebrew dari <https://brew.sh> bila belum ada.
2. Di Terminal:
   ```bash
   brew install ffmpeg python
   ffmpeg -version
   python3 --version
   ```

### Ambil skripnya

Unduh folder `video-tools` dari repo ini (atau `git clone`), lalu masuk ke folder itu:

```bash
cd video-tools
```

> Di **Windows** ketik `python videotool.py ...`, di **Mac** ketik `python3 videotool.py ...`.
> Contoh di bawah ditulis dua kali: blok `bat` untuk Windows, blok `bash` untuk Mac.
> Path dengan spasi harus diberi tanda kutip, mis. `"D:\Video Keluarga\00223.MTS"`.

---

## 2. Cek isi video (`info`)

Menampilkan codec, resolusi, interlace, dan status audio (OK / SENYAP / TIDAK ADA).

```bat
python videotool.py info D:\Video\00223.MTS
```
```bash
python3 videotool.py info ~/Movies/00223.MTS
```

---

## 3. Konversi ke MP4 (`convert`)

Default sama dengan perintah ffmpeg `-c:v libx264 -preset veryfast -crf 28 -c:a aac -b:a 128k`.
Hasil disimpan di folder yang sama dengan nama `namafile.mp4` (file hasil dengan nama yang sama akan ditimpa).

**Ukuran asli:**
```bat
python videotool.py convert D:\Video\00223.MTS
```
```bash
python3 videotool.py convert ~/Movies/00223.MTS
```

**Turunkan ke 720p** (file jauh lebih kecil, cocok untuk WhatsApp / upload):
```bat
python videotool.py convert --720p D:\Video\00223.MTS
```
```bash
python3 videotool.py convert --720p ~/Movies/00223.MTS
```

**Satu folder sekaligus**, hasil ke folder lain, kualitas lebih bagus (CRF 23):
```bat
python videotool.py convert --720p --crf 23 -o D:\Video\MP4 D:\Video
```
```bash
python3 videotool.py convert --720p --crf 23 -o ~/Movies/MP4 ~/Movies/Handycam
```

Opsi penting:

| Opsi | Arti |
|---|---|
| `--720p` | ubah tinggi video ke 720 piksel (lebar menyesuaikan) |
| `--height 480` | tinggi kustom (480, 1080, ...) |
| `--crf 28` | kualitas: **makin kecil makin bagus** tapi file makin besar (18 = sangat bagus, 23 = bagus, 28 = hemat) |
| `--preset veryfast` | kecepatan encode: `ultrafast`, `veryfast`, `medium`, `slow` (lebih lambat = file lebih kecil) |
| `--audio-bitrate 128k` | kualitas audio AAC (mis. `192k`) |
| `--deinterlace auto/on/off` | hilangkan garis interlace (default `auto`) |
| `-o FOLDER` | folder hasil |
| `--suffix _mp4` | akhiran nama file hasil |
| `--dry-run` | hanya tampilkan perintah ffmpeg tanpa menjalankan |

---

## 4. Tingkatkan kualitas (`enhance`)

Membersihkan noise, menajamkan, dan meng-upscale ke 1080p (default) dengan CRF 18 / preset `slow`.
Hasil: `namafile_hd.mp4`. Video yang sudah setinggi target tidak di-upscale, hanya dibersihkan dan ditajamkan.
Proses ini **lebih lambat** dari `convert`.

```bat
python videotool.py enhance D:\Video\video_lama.avi
```
```bash
python3 videotool.py enhance ~/Movies/video_lama.avi
```

Upscale ke 720p saja, hasil ke folder `hd`:
```bat
python videotool.py enhance --height 720 -o D:\Video\hd D:\Video\video_lama.avi
```
```bash
python3 videotool.py enhance --height 720 -o ~/Movies/hd ~/Movies/video_lama.avi
```

> Catatan jujur: upscale tidak bisa menciptakan detail yang tidak terekam. Hasilnya lebih halus dan tajam, bukan seperti direkam ulang dalam HD.

---

## 5. Perbaiki audio (`fix-audio`)

Hasil: `namafile_audio.mp4`. Bila video sudah H.264 progresif, gambar **disalin tanpa encode ulang** (cepat, kualitas tidak turun).

| Kondisi video | Tanpa `--audio` | Dengan `--audio musik.mp3` |
|---|---|---|
| tidak ada audio | ditambah track hening | diisi audio dari file itu |
| audio senyap | audio dipertahankan, diubah ke AAC | diganti audio dari file itu |
| audio normal (mis. AC-3) | diubah ke AAC | tetap audio asli (pakai `--replace` untuk mengganti) |

Audio pengganti yang lebih pendek dari video akan disambung hening; yang lebih panjang dipotong.

**Membuat audio bisa diputar di semua player / menambah track hening:**
```bat
python videotool.py fix-audio D:\Video\00223.MTS
```
```bash
python3 videotool.py fix-audio ~/Movies/00223.MTS
```

**Mengisi video tanpa suara dengan audio dari file lain** (mp3, wav, m4a, atau video lain):
```bat
python videotool.py fix-audio --audio D:\Musik\lagu.mp3 D:\Video\tanpa_suara.mp4
```
```bash
python3 videotool.py fix-audio --audio ~/Music/lagu.mp3 ~/Movies/tanpa_suara.mp4
```

**Mengganti audio walaupun audio aslinya ada:**
```bat
python videotool.py fix-audio --audio D:\Musik\lagu.mp3 --replace D:\Video\klip.mp4
```
```bash
python3 videotool.py fix-audio --audio ~/Music/lagu.mp3 --replace ~/Movies/klip.mp4
```

---

## 6. Perintah ffmpeg langsung (tanpa skrip)

Bila hanya ingin satu perintah:

```bash
# Konversi ke MP4 720p (sama seperti `convert --720p`, tanpa deinterlace)
ffmpeg -i input.MTS -vf "scale=-2:720" -c:v libx264 -preset veryfast -crf 28 -c:a aac -b:a 128k output.mp4

# Tambah track hening ke video tanpa audio
ffmpeg -i input.mp4 -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=48000 -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -shortest output.mp4
```

---

## Masalah umum

- **`'ffmpeg' tidak ditemukan`**: ffmpeg belum terpasang atau Command Prompt/Terminal belum dibuka ulang setelah instalasi.
- **`python` tidak dikenali di Windows**: pasang ulang Python dan centang "Add python.exe to PATH", atau pakai `py videotool.py ...`.
- **Hasil terlalu besar**: naikkan `--crf` (mis. 30) atau pakai `--720p`.
- **Hasil kurang tajam**: turunkan `--crf` (mis. 20) atau pakai `enhance`.

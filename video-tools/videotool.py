#!/usr/bin/env python3
"""
videotool.py - alat bantu video berbasis ffmpeg.

Perintah:
  info       Tampilkan ringkasan stream video/audio sebuah file.
  convert    Konversi video apa pun (MTS, AVI, MOV, MKV, WMV, ...) ke MP4 H.264/AAC.
  enhance    Tingkatkan kualitas: upscale lanczos, denoise (hqdn3d), sharpen (unsharp).
  fix-audio  Perbaiki audio: isi video tanpa audio / audio senyap dengan track
             dari file lain atau track hening, dan ubah audio ke AAC agar bisa
             diputar di semua player.

Input boleh berupa satu atau beberapa file, atau sebuah folder (semua video di
dalamnya diproses). Butuh ffmpeg dan ffprobe di PATH.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys

VIDEO_EXTS = {
    ".mts", ".m2ts", ".ts", ".mp4", ".m4v", ".mov", ".avi", ".mkv", ".wmv",
    ".flv", ".webm", ".mpg", ".mpeg", ".3gp", ".vob", ".mod", ".tod", ".dv",
}
SILENCE_DB = -60.0  # max_volume di bawah ini dianggap senyap


# --------------------------------------------------------------------------- utils
def die(msg):
    print(f"ERROR: {msg}", file=sys.stderr)
    sys.exit(1)


def check_tools():
    for tool in ("ffmpeg", "ffprobe"):
        if shutil.which(tool) is None:
            die(f"'{tool}' tidak ditemukan. Pasang ffmpeg dulu (lihat README).")


def probe(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-print_format", "json",
         "-show_streams", "-show_format", path],
        capture_output=True, text=True)
    if out.returncode != 0:
        die(f"Tidak bisa membaca '{path}': {out.stderr.strip()}")
    return json.loads(out.stdout)


def streams(info, kind):
    return [s for s in info.get("streams", []) if s.get("codec_type") == kind]


def is_interlaced(vstream):
    return vstream.get("field_order") in ("tt", "bb", "tb", "bt")


def max_volume(path):
    """Kembalikan max_volume (dB) audio pertama, atau None bila tak terukur."""
    out = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-map", "0:a:0",
         "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True, text=True)
    for line in out.stderr.splitlines():
        if "max_volume:" in line:
            try:
                return float(line.split("max_volume:")[1].split("dB")[0])
            except ValueError:
                return None
    return None


def audio_status(path, info=None):
    """'none' = tidak ada stream audio, 'silent' = ada tapi senyap, 'ok'."""
    info = info or probe(path)
    if not streams(info, "audio"):
        return "none"
    vol = max_volume(path)
    if vol is None or vol <= SILENCE_DB:
        return "silent"
    return "ok"


def collect_inputs(paths):
    files = []
    for p in paths:
        if os.path.isdir(p):
            for name in sorted(os.listdir(p)):
                full = os.path.join(p, name)
                if os.path.isfile(full) and os.path.splitext(name)[1].lower() in VIDEO_EXTS:
                    files.append(full)
        elif os.path.isfile(p):
            files.append(p)
        else:
            die(f"File/folder tidak ditemukan: {p}")
    if not files:
        die("Tidak ada file video yang ditemukan.")
    return files


def output_path(src, outdir, suffix):
    base = os.path.splitext(os.path.basename(src))[0]
    folder = outdir or os.path.dirname(os.path.abspath(src))
    os.makedirs(folder, exist_ok=True)
    dst = os.path.join(folder, f"{base}{suffix}.mp4")
    if os.path.abspath(dst) == os.path.abspath(src):
        dst = os.path.join(folder, f"{base}{suffix}_baru.mp4")
    return dst


def run_ffmpeg(args, dry_run=False):
    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-stats", "-y"] + args
    print("  $ " + " ".join(f'"{c}"' if " " in c else c for c in cmd))
    if dry_run:
        return
    if subprocess.run(cmd).returncode != 0:
        die("ffmpeg gagal (lihat pesan di atas).")


def build_audio(src, info, extra_audio, audio_bitrate, force_replace=False):
    """
    Kembalikan (input_args, map_args, codec_args) untuk bagian audio.
    - extra_audio: file audio/video lain sebagai sumber suara
    - tanpa audio / senyap -> track hening (anullsrc) atau extra_audio
    - audio normal -> di-encode ulang ke AAC
    """
    status = audio_status(src, info)
    codec = ["-c:a", "aac", "-b:a", audio_bitrate, "-ar", "48000", "-ac", "2"]
    if extra_audio and (force_replace or status != "ok"):
        label = {"none": "tidak ada", "silent": "senyap", "ok": "ada"}[status]
        print(f"  audio: {label} -> diisi dari '{extra_audio}'")
        return (["-i", extra_audio], ["-map", "1:a:0"],
                codec + ["-af", "apad", "-shortest"])
    if extra_audio and status == "ok":
        print("  audio: sudah ada & tidak senyap; pakai --replace untuk tetap mengganti")
    if status == "none":
        print("  audio: tidak ada -> ditambah track hening")
        return (["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"],
                ["-map", "1:a:0"], codec + ["-shortest"])
    if status == "silent":
        print("  audio: senyap (tetap dipertahankan, di-encode ke AAC)")
    else:
        print("  audio: ok -> di-encode ke AAC")
    return ([], ["-map", "0:a:0"], codec)


def video_filters(vstream, height=None, deinterlace="auto", enhance=False):
    filters = []
    if deinterlace == "on" or (deinterlace == "auto" and is_interlaced(vstream)):
        filters.append("bwdif=mode=send_frame")
    if enhance:
        filters.append("hqdn3d=1.5:1.5:6:6")
    if height:
        filters.append(f"scale=-2:{height}:flags=lanczos")
    if enhance:
        filters.append("unsharp=5:5:0.8:5:5:0.0")
    filters.append("format=yuv420p")
    return ",".join(filters)


# --------------------------------------------------------------------------- commands
def cmd_info(a):
    for f in collect_inputs(a.inputs):
        info = probe(f)
        dur = float(info.get("format", {}).get("duration", 0) or 0)
        print(f"\n{f}  ({dur:.1f} detik)")
        for v in streams(info, "video"):
            il = " interlaced" if is_interlaced(v) else ""
            print(f"  video: {v.get('codec_name')} {v.get('width')}x{v.get('height')} "
                  f"{v.get('r_frame_rate')} fps{il}")
        aud = streams(info, "audio")
        for s in aud:
            print(f"  audio: {s.get('codec_name')} {s.get('sample_rate')} Hz "
                  f"{s.get('channels')} ch")
        status = audio_status(f, info)
        label = {"none": "TIDAK ADA audio", "silent": "audio SENYAP", "ok": "audio OK"}[status]
        print(f"  status audio: {label}")
        if aud and aud[0].get("codec_name") not in ("aac", "mp3"):
            print("  catatan: audio bukan AAC/MP3, sebagian player tidak bisa memutarnya "
                  "-> jalankan 'convert' atau 'fix-audio'")


def encode(a, suffix, height, enhance, crf, preset):
    for src in collect_inputs(a.inputs):
        info = probe(src)
        vids = streams(info, "video")
        if not vids:
            print(f"\nLewati {src}: tidak ada stream video.")
            continue
        dst = output_path(src, a.output, suffix)
        print(f"\n{src}\n  -> {dst}")
        if height and enhance and int(vids[0].get("height", 0)) >= height:
            print(f"  catatan: video sudah {vids[0].get('height')}p, tidak di-upscale")
            height_use = None
        else:
            height_use = height
        ain, amap, acodec = build_audio(src, info, a.audio, a.audio_bitrate,
                                        getattr(a, "replace", False))
        vf = video_filters(vids[0], height_use, a.deinterlace, enhance)
        args = ["-i", src] + ain + ["-map", "0:v:0"] + amap + [
            "-vf", vf, "-c:v", "libx264", "-preset", preset, "-crf", str(crf),
        ] + acodec + ["-movflags", "+faststart", dst]
        run_ffmpeg(args, a.dry_run)


def cmd_convert(a):
    height = a.height or (720 if a.p720 else None)
    encode(a, a.suffix if a.suffix is not None else "", height, False, a.crf, a.preset)


def cmd_enhance(a):
    encode(a, a.suffix if a.suffix is not None else "_hd", a.height, True, a.crf, a.preset)


def cmd_fix_audio(a):
    for src in collect_inputs(a.inputs):
        info = probe(src)
        vids = streams(info, "video")
        if not vids:
            print(f"\nLewati {src}: tidak ada stream video.")
            continue
        dst = output_path(src, a.output, a.suffix if a.suffix is not None else "_audio")
        print(f"\n{src}\n  -> {dst}")
        ain, amap, acodec = build_audio(src, info, a.audio, a.audio_bitrate, a.replace)
        v = vids[0]
        if v.get("codec_name") == "h264" and not is_interlaced(v) and \
                v.get("pix_fmt") in ("yuv420p", "yuvj420p"):
            vcodec = ["-c:v", "copy"]
            print("  video: disalin tanpa encode ulang")
        else:
            vcodec = ["-vf", video_filters(v), "-c:v", "libx264", "-preset", "veryfast",
                      "-crf", "20"]
            print("  video: di-encode ulang ke H.264")
        args = ["-i", src] + ain + ["-map", "0:v:0"] + amap + vcodec + acodec + [
            "-movflags", "+faststart", dst]
        run_ffmpeg(args, a.dry_run)


# --------------------------------------------------------------------------- CLI
def main():
    p = argparse.ArgumentParser(
        description="Konversi video ke MP4, tingkatkan kualitas, dan perbaiki audio (ffmpeg).")
    sub = p.add_subparsers(dest="cmd", required=True)

    def common(sp, crf, preset):
        sp.add_argument("inputs", nargs="+", help="file video atau folder")
        sp.add_argument("-o", "--output", help="folder hasil (default: folder file asli)")
        sp.add_argument("--suffix", help="akhiran nama file hasil")
        sp.add_argument("--audio", help="file audio/video lain untuk mengisi audio")
        sp.add_argument("--audio-bitrate", default="128k", help="bitrate AAC (default 128k)")
        sp.add_argument("--dry-run", action="store_true",
                        help="hanya tampilkan perintah ffmpeg, tidak dijalankan")
        if crf is not None:
            sp.add_argument("--crf", type=int, default=crf,
                            help=f"kualitas, makin kecil makin bagus (default {crf})")
            sp.add_argument("--preset", default=preset,
                            help=f"kecepatan encode x264 (default {preset})")
            sp.add_argument("--deinterlace", choices=["auto", "on", "off"], default="auto",
                            help="hilangkan garis interlace (default auto)")

    sp = sub.add_parser("info", help="tampilkan info file")
    sp.add_argument("inputs", nargs="+")
    sp.set_defaults(func=cmd_info)

    sp = sub.add_parser("convert", help="konversi ke MP4 H.264/AAC")
    common(sp, 28, "veryfast")
    sp.add_argument("--720p", dest="p720", action="store_true", help="ubah tinggi ke 720p")
    sp.add_argument("--height", type=int, help="tinggi kustom, mis. 480 atau 1080")
    sp.set_defaults(func=cmd_convert)

    sp = sub.add_parser("enhance", help="tingkatkan kualitas (upscale, denoise, sharpen)")
    common(sp, 18, "slow")
    sp.add_argument("--height", type=int, default=1080,
                    help="tinggi target upscale (default 1080)")
    sp.set_defaults(func=cmd_enhance)

    sp = sub.add_parser("fix-audio", help="isi audio yang hilang/senyap dan ubah ke AAC")
    common(sp, None, None)
    sp.add_argument("--replace", action="store_true",
                    help="ganti audio dengan --audio walau audio asli normal")
    sp.set_defaults(func=cmd_fix_audio)

    a = p.parse_args()
    check_tools()
    a.func(a)
    print("\nSelesai.")


if __name__ == "__main__":
    main()

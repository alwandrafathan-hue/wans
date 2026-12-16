---
name: run-video-tools
description: Run, test, smoke-test or try out videotool.py (the ffmpeg CLI that converts MTS/AVI/MOV to MP4, enhances quality, and fixes missing/silent/AC-3 audio). Use when asked to run the video converter, check a change to videotool.py, convert the sample 00223.MTS, or grab still frames of the output.
---

# Run video-tools

`videotool.py` is a single-file Python 3 CLI over `ffmpeg`/`ffprobe` with four
subcommands: `info`, `convert`, `enhance`, `fix-audio`. There is no server or
GUI; the harness is `smoke.sh`, which builds fixtures, runs every subcommand,
checks outputs with `ffprobe`, and writes JPEG stills you can open.

All paths below are relative to `video-tools/` (the repo subfolder).

## Prerequisites

Python 3 and ffmpeg 6. Both were already present in the cloud container
(Python 3.13, ffmpeg 6.1.1). No pip packages. On a bare Ubuntu box:

```bash
sudo apt-get install -y ffmpeg python3
```

## Run (agent path): the smoke driver

```bash
.claude/skills/run-video-tools/smoke.sh                 # uses /mnt/project-files/00223.MTS if it exists
.claude/skills/run-video-tools/smoke.sh --synthetic     # no sample: fakes a 1080i H.264 + AC-3 .MTS
.claude/skills/run-video-tools/smoke.sh path/to/other.MTS
```

- Takes ~10 s on 4 cores. Prints `PASS`/`FAIL` lines, ends with `SMOKE OK`
  (exit 0) or `SMOKE FAILED` (exit 1).
- Work dir is `$OUT` (default `/tmp/videotool-smoke`, wiped each run):
  `fx/` fixtures (3 s cut of the sample, a no-audio mp4, a silent-audio mp4,
  a 2 s tone mp3), `out/` results, `stills/*.jpg` one frame per output,
  `last.log` the last subcommand's output.
- What it checks: interlace / no-audio / silent detection in `info`;
  `convert --720p` on the MTS gives h264 720p + AAC; `enhance --height 720`;
  `fix-audio` adds a silent track **and stream-copies the video**;
  `fix-audio --audio tone.mp3` pads a 2 s tone to the 3 s video;
  `--replace` swaps silent audio; missing file exits 1; `--dry-run` writes nothing.
- **Open `stills/clip.jpg` with Read** after touching filters: comb lines on
  moving edges mean deinterlace broke.

When you change one subcommand, run it directly too (always pass `-o`, see Gotchas):

```bash
python3 videotool.py info /mnt/project-files/00223.MTS
python3 videotool.py convert --720p -o /tmp/vt/out /tmp/videotool-smoke/fx/clip.MTS
python3 videotool.py convert --dry-run -o /tmp/vt/out /tmp/videotool-smoke/fx/clip.MTS   # prints the ffmpeg line only
ffmpeg -v error -y -ss 1 -i /tmp/vt/out/clip.mp4 -frames:v 1 /tmp/vt/still.jpg            # then Read it
```

Full 14 s sample, measured here: `convert` 7.6 s, `enhance` (1080p, CRF 18,
preset slow) 44 s and 19.7 MB vs 1.7 MB for `convert`. Use the 3 s cut for
iteration.

## Run (human path)

The README in this folder has the Windows/Mac steps (`python videotool.py ...`
/ `python3 videotool.py ...`). Same commands; only the install differs.

## Test

There is no unit test suite. `smoke.sh` is the test.

## Gotchas

- **Default output goes next to the source file.** Running `convert` on
  `/mnt/project-files/00223.MTS` without `-o` drops `00223.mp4` into the
  shared project folder. Always pass `-o /tmp/...` when testing.
- **The sample is not silent.** `00223.MTS` has AC-3 stereo audio with real
  sound; `info` says `audio OK`. "No audio" reports come from players that
  can't decode AC-3; the AAC re-encode in `convert`/`fix-audio` is the fix.
  To test the no-audio / silent paths you need the synthetic fixtures.
- **`info` shows 50 fps for the MTS but output is 25 fps.** ffprobe's
  `r_frame_rate` for 1080i50 is the field rate; `bwdif=mode=send_frame` emits
  one frame per frame, so 25 fps output is correct, not a bug.
- **Synthetic clip reports 25/1 fps, the real one 50/1**, yet both are
  flagged interlaced (`field_order` tt). Detection keys off `field_order`
  only, so `-flags +ilme+ildct -x264opts tff=1` is enough to fake it.
- **Seeking into a cut MTS spits `reference picture missing` / `mmco: unref
  short failure` warnings.** Harmless: the `-c copy` cut starts mid-GOP. The
  converted output is clean.
- **`fix-audio` only stream-copies video when it is h264, progressive and
  yuv420p.** The MTS (interlaced) is always re-encoded at CRF 20 with
  deinterlace; `last.log` says which path ran.
- **Silence threshold is `max_volume <= -60 dB`** (`SILENCE_DB`). A track
  that is just very quiet counts as OK.
- `info` ends with `Selesai.` and exit 0 even when it reports problems;
  grep its text, don't trust the exit code.

## Troubleshooting

- `smoke.sh` shows `FAIL ... status not 'OK'` while the codec lines PASS: the
  status grep is `status audio: .*<word>`; the real line is
  `status audio: audio OK`. Keep the `.*` if you edit the check.
- `ERROR: File/folder tidak ditemukan` / `Tidak ada file video yang
  ditemukan.`: wrong path, or a folder with no known video extension
  (`VIDEO_EXTS`). Exit code 1.

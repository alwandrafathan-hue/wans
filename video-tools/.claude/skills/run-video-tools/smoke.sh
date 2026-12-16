#!/usr/bin/env bash
# Smoke-test videotool.py end to end: build fixtures, run every subcommand,
# check outputs with ffprobe, and save still frames to look at.
#
# Usage (from video-tools/):
#   .claude/skills/run-video-tools/smoke.sh [SAMPLE.MTS | --synthetic]
# Env:
#   OUT=/tmp/videotool-smoke   work dir (wiped each run)
#   KEEP_SECONDS=3             how much of SAMPLE to cut for the fixture
# Without SAMPLE it uses /mnt/project-files/00223.MTS if present, else it
# synthesises an interlaced 1080i H.264 + AC-3 .MTS like a handycam file.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
TOOL="$(cd "$HERE/../../.." && pwd)/videotool.py"
OUT="${OUT:-/tmp/videotool-smoke}"
KEEP_SECONDS="${KEEP_SECONDS:-3}"
SAMPLE="${1:-}"
[ "$SAMPLE" = --synthetic ] && SAMPLE=none
[ -z "$SAMPLE" ] && [ -f /mnt/project-files/00223.MTS ] && SAMPLE=/mnt/project-files/00223.MTS

FX="$OUT/fx"; RES="$OUT/out"; STILLS="$OUT/stills"
rm -rf "$OUT"; mkdir -p "$FX" "$RES" "$STILLS"
FAIL=0
ok()   { echo "  PASS $*"; }
bad()  { echo "  FAIL $*"; FAIL=1; }
q()    { ffmpeg -v error -y "$@"; }
prop() { ffprobe -v error -select_streams "$2" -show_entries "stream=$3" -of csv=p=0 "$1" | head -1; }
dur()  { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }
vt()   { python3 "$TOOL" "$@" > "$OUT/last.log" 2>&1; local rc=$?; [ $rc -ne 0 ] && cat "$OUT/last.log"; return $rc; }
expect() { # file  v_height  a_codec  status-word
  local f="$1"
  [ -f "$f" ] || { bad "$f missing"; return; }
  local h; h=$(prop "$f" v:0 height); local vc; vc=$(prop "$f" v:0 codec_name)
  local ac; ac=$(prop "$f" a:0 codec_name)
  [ "$vc" = h264 ] && [ "$h" = "$2" ] && ok "$(basename "$f") video h264 ${h}p" || bad "$(basename "$f") video=$vc ${h}p (want h264 $2p)"
  [ "$ac" = "$3" ] && ok "$(basename "$f") audio $ac" || bad "$(basename "$f") audio=$ac (want $3)"
  python3 "$TOOL" info "$f" | grep -q "status audio: .*$4" && ok "$(basename "$f") status '$4'" || bad "$(basename "$f") status not '$4'"
  q -ss 1 -i "$f" -frames:v 1 "$STILLS/$(basename "${f%.*}").jpg"
}

echo "== fixtures -> $FX"
if [ -n "$SAMPLE" ] && [ "$SAMPLE" != none ]; then
  echo "  cutting ${KEEP_SECONDS}s of $SAMPLE"
  q -i "$SAMPLE" -t "$KEEP_SECONDS" -map 0 -c copy "$FX/clip.MTS"
else
  echo "  synthesising 1080i50 H.264 + AC-3 handycam-like clip"
  q -f lavfi -i testsrc2=size=1920x1080:rate=25 -f lavfi -i sine=f=440:r=48000 -t "$KEEP_SECONDS" \
    -c:v libx264 -preset ultrafast -flags +ilme+ildct -x264opts tff=1 -pix_fmt yuv420p \
    -c:a ac3 -ac 2 -f mpegts "$FX/clip.MTS"
fi
q -f lavfi -i testsrc2=size=640x360:rate=25 -t 3 -c:v libx264 -pix_fmt yuv420p "$FX/noaudio.mp4"
q -f lavfi -i testsrc2=size=640x360:rate=25 -f lavfi -i anullsrc=r=48000:cl=stereo -t 3 \
  -c:v libx264 -pix_fmt yuv420p -c:a aac "$FX/silent.mp4"
q -f lavfi -i sine=frequency=440:duration=2 "$FX/tone.mp3"

echo "== info"
python3 "$TOOL" info "$FX" | tee "$OUT/info.txt"
grep -q "interlaced" "$OUT/info.txt" && ok "clip.MTS detected interlaced" || bad "clip.MTS not interlaced"
grep -q "TIDAK ADA audio" "$OUT/info.txt" && ok "noaudio detected" || bad "noaudio not detected"
grep -q "audio SENYAP" "$OUT/info.txt" && ok "silent detected" || bad "silent not detected"

echo "== convert --720p clip.MTS";        vt convert --720p -o "$RES" "$FX/clip.MTS"              && expect "$RES/clip.mp4" 720 aac OK
echo "== enhance --height 720 noaudio";   vt enhance --height 720 -o "$RES" "$FX/noaudio.mp4"     && expect "$RES/noaudio_hd.mp4" 720 aac SENYAP
echo "== fix-audio noaudio (silence)";    vt fix-audio -o "$RES" "$FX/noaudio.mp4"                && expect "$RES/noaudio_audio.mp4" 360 aac SENYAP
grep -q "disalin tanpa encode ulang" "$OUT/last.log" && ok "video stream-copied" || bad "video was re-encoded"
echo "== fix-audio --audio tone.mp3";     vt fix-audio --audio "$FX/tone.mp3" --suffix _tone -o "$RES" "$FX/noaudio.mp4" && expect "$RES/noaudio_tone.mp4" 360 aac OK
d=$(dur "$RES/noaudio_tone.mp4"); awk "BEGIN{exit !($d>2.8 && $d<3.3)}" && ok "2s tone padded to video length (${d}s)" || bad "duration $d"
echo "== fix-audio --replace on silent";  vt fix-audio --audio "$FX/tone.mp3" --replace --suffix _rep -o "$RES" "$FX/silent.mp4" && expect "$RES/silent_rep.mp4" 360 aac OK
echo "== error paths"
python3 "$TOOL" info "$OUT/nope.mp4" >/dev/null 2>&1; [ $? -eq 1 ] && ok "missing file -> exit 1" || bad "missing file exit code"
python3 "$TOOL" convert --dry-run -o "$RES/dry" "$FX/clip.MTS" >/dev/null 2>&1 && [ ! -e "$RES/dry/clip.mp4" ] && ok "--dry-run writes nothing" || bad "--dry-run wrote output"

echo "== stills (open these to eyeball deinterlace/scale):"
ls -1 "$STILLS"/*.jpg | sed 's/^/  /'
[ $FAIL -eq 0 ] && echo "SMOKE OK" || echo "SMOKE FAILED"
exit $FAIL

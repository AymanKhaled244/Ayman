#!/usr/bin/env bash
# Lädt Rezitationen + Wort-Zeitmarken von quran.com in einen ARBEITSORDNER (nie ins Repo:
# Nutzungsbedingungen, siehe docs/audio-sources.md) und schneidet daraus Clips mit Absicht-Fehlern.
# Aufruf: prepare.sh <arbeitsordner>
set -euo pipefail
echo "Gesperrt: Aufnahmen von quran.com dürfen laut Quran Foundation (3.1, Stand 28.12.2026) nicht zum Messen von KI-Modellen benutzt werden." >&2
echo "Nur Abspielen in der App ist erlaubt. Siehe docs/audio-sources.md." >&2
exit 1
here="$(cd "$(dirname "$0")" && pwd)"; D="$1"; mkdir -p "$D"/{timing,mp3,clips}; cd "$D"
for r in 7 6 9; do for c in 1 36 55 67 78 93 112; do
  curl -sf "https://api.qurancdn.com/api/qdc/audio/reciters/$r/audio_files?chapter=$c&segments=true" -o "timing/$r-$c.json"
  u=$(python3 -I -c "import json,sys;print(json.load(open(sys.argv[1]))['audio_files'][0]['audio_url'])" "timing/$r-$c.json")
  curl -sfL "$u" -o "mp3/$r-$c.mp3"
  ffmpeg -nostdin -loglevel error -y -i "mp3/$r-$c.mp3" -ar 16000 -ac 1 "mp3/$r-$c.wav"
done; done
python3 -I "$here/gen.py" "$here/../../../src/quran/data/quran-uthmani.json"

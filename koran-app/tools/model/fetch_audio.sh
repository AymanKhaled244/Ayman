#!/usr/bin/env bash
# Lädt Test-Audio (everyayah.com) + Referenztext (Tanzil Uthmani) und baut 16-kHz-Mono-WAVs.
# Alles landet in tools/model/work/ (gitignored, nie ins Repo).
#
#   work/audio/mp3/<Reciter>/<SSSVVV>.mp3   Originale
#   work/audio/wav/<clipId>.wav             16 kHz mono s16 (Eingabe für whisper-cli)
#   work/audio/clips.tsv                     clipId \t surah \t fromVerse \t toVerse \t reciter \t kind
#   work/quran-uthmani.txt                   sura|aya|text (Tanzil, CC BY 3.0)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="$HERE/work"
A="$WORK/audio"
mkdir -p "$A/mp3" "$A/wav" "$A/tmp"

RECITERS=(Alafasy_128kbps Husary_128kbps Minshawy_Murattal_128kbps)
# Zusätzlicher Rezitator mit geringer Bitrate/anderem Stil (nur kurze Verse).
EXTRA_RECITER=Parhizgar_48kbps
# 22 Verse quer durch: kurz/lang, mit/ohne Basmala-Problematik, 2:282 sehr lang.
VERSES=(1:1 1:2 1:5 1:7 2:255 2:282 18:1 18:2 18:5 36:1 36:5 36:8 67:1 67:3 112:1 112:4 113:2 114:1 114:5 55:1 55:5 55:13)
# Zusammenhängende Aufnahmen (mehrere Verse am Stück): surah:from-to:reciter
CONTINUOUS=(112:1-4:Alafasy_128kbps 1:1-7:Husary_128kbps 36:1-5:Minshawy_Murattal_128kbps)

if [ ! -s "$WORK/quran-uthmani.txt" ]; then
  curl -fsSL "https://tanzil.net/pub/download/index.php?quranType=uthmani&outType=txt-2&agree=true" -o "$WORK/quran-uthmani.txt"
fi

fetch() { # reciter surah verse
  local r=$1 s=$2 v=$3 f
  f=$(printf "%03d%03d" "$s" "$v")
  mkdir -p "$A/mp3/$r"
  if [ ! -s "$A/mp3/$r/$f.mp3" ]; then
    curl -fsSL --retry 3 "https://everyayah.com/data/$r/$f.mp3" -o "$A/mp3/$r/$f.mp3"
  fi
  echo "$A/mp3/$r/$f.mp3"
}

towav() { # in out [extra ffmpeg filter]
  local filt="${3:-anull}"
  ffmpeg -nostdin -loglevel error -y -i "$1" -af "$filt" -ar 16000 -ac 1 -c:a pcm_s16le "$2"
}

short() { case $1 in Alafasy_128kbps) echo alafasy;; Husary_128kbps) echo husary;; Minshawy_Murattal_128kbps) echo minshawy;; Parhizgar_48kbps) echo parhizgar;; *) echo "$1";; esac; }

# "Handy-Simulation": Tonhöhe +3 Halbtöne (andere Stimme) und 8 % schneller (asetrate+atempo),
# Bandbegrenzung 100–7000 Hz, kurzer Raumhall, rosa Rauschen ~20 dB SNR.
AUG_FILTER="aresample=44100,asetrate=52444,aresample=44100,atempo=0.908,highpass=f=100,lowpass=f=7000,aecho=0.8:0.5:40:0.25"

TSV="$A/clips.tsv"
: > "$TSV"
for r in "${RECITERS[@]}" "$EXTRA_RECITER"; do
  for sv in "${VERSES[@]}"; do
    s=${sv%%:*}; v=${sv##*:}
    if [ "$r" = "$EXTRA_RECITER" ] && [ "$sv" = "2:282" ]; then continue; fi
    mp3=$(fetch "$r" "$s" "$v")
    id="$(short "$r")_$(printf "%03d_%03d" "$s" "$v")"
    [ -s "$A/wav/$id.wav" ] || towav "$mp3" "$A/wav/$id.wav"
    printf "%s\t%s\t%s\t%s\t%s\t%s\n" "$id" "$s" "$v" "$v" "$r" verse >> "$TSV"
    # augmentierte Variante nur für Alafasy
    if [ "$r" = "Alafasy_128kbps" ]; then
      aid="alafasyaug_$(printf "%03d_%03d" "$s" "$v")"
      if [ ! -s "$A/wav/$aid.wav" ]; then
        towav "$mp3" "$A/tmp/$aid.clean.wav" "$AUG_FILTER"
        dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$A/tmp/$aid.clean.wav")
        ffmpeg -nostdin -loglevel error -y -i "$A/tmp/$aid.clean.wav" \
          -f lavfi -i "anoisesrc=color=pink:amplitude=0.02:duration=$dur:sample_rate=16000" \
          -filter_complex "[0:a]volume=1.0[s];[1:a]volume=1.0[n];[s][n]amix=inputs=2:duration=first:normalize=0" \
          -ar 16000 -ac 1 -c:a pcm_s16le "$A/wav/$aid.wav"
      fi
      printf "%s\t%s\t%s\t%s\t%s\t%s\n" "$aid" "$s" "$v" "$v" "Alafasy_128kbps+phoneSim" augmented >> "$TSV"
    fi
  done
done

for c in "${CONTINUOUS[@]}"; do
  IFS=: read -r s range r <<< "$c"
  from=${range%-*}; to=${range#*-}
  id="cont_$(short "$r")_$(printf "%03d_%03d-%03d" "$s" "$from" "$to")"
  if [ ! -s "$A/wav/$id.wav" ]; then
    list="$A/tmp/$id.txt"; : > "$list"
    for ((v=from; v<=to; v++)); do
      mp3=$(fetch "$r" "$s" "$v")
      towav "$mp3" "$A/tmp/${id}_$v.wav"
      echo "file '$A/tmp/${id}_$v.wav'" >> "$list"
    done
    ffmpeg -nostdin -loglevel error -y -f concat -safe 0 -i "$list" -ar 16000 -ac 1 -c:a pcm_s16le "$A/wav/$id.wav"
  fi
  printf "%s\t%s\t%s\t%s\t%s\t%s\n" "$id" "$s" "$from" "$to" "$r" continuous >> "$TSV"
done

# Stille + Rauschen (Halluzinationstest)
[ -s "$A/wav/silence_5s.wav" ] || ffmpeg -nostdin -loglevel error -y -f lavfi -i "anullsrc=r=16000:cl=mono" -t 5 -c:a pcm_s16le "$A/wav/silence_5s.wav"
[ -s "$A/wav/noise_5s.wav" ] || ffmpeg -nostdin -loglevel error -y -f lavfi -i "anoisesrc=color=pink:amplitude=0.05:sample_rate=16000" -t 5 -ac 1 -c:a pcm_s16le "$A/wav/noise_5s.wav"
printf "silence_5s\t0\t0\t0\t-\tsilence\nnoise_5s\t0\t0\t0\t-\tnoise\n" >> "$TSV"

echo "clips: $(wc -l < "$TSV")  total audio: $(for f in "$A"/wav/*.wav; do ffprobe -v error -show_entries format=duration -of csv=p=0 "$f"; done | awk '{s+=$1} END {printf "%.0f s", s}')"

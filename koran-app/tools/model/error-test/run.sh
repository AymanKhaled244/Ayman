#!/usr/bin/env bash
# Aufruf: run.sh <arbeitsordner> <whisper-cli> <modell.bin> <name>   (Einstellungen wie in der App: greedy, kein Prompt)
set -euo pipefail
cd "$1"; mkdir -p "out-$4"; args=()
for f in clips/*.wav; do args+=(-f "$f" -of "out-$4/$(basename "$f" .wav)"); done
"$2" -m "$3" -l ar -bs 1 -bo 5 -t "${THREADS:-3}" -np -oj "${args[@]}" > "log-$4.txt" 2>&1

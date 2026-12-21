#!/usr/bin/env bash
# Wandelt die heruntergeladenen HF-Whisper-Fine-Tunes (work/hf/*) in whisper.cpp-ggml um
# und quantisiert sie.  Ergebnis: work/ggml/<kurzname>/ggml-{f16,q8_0,q6_k,q5_0}.bin
#
# Voraussetzungen (siehe README.md):
#   work/venv            (torch CPU + transformers)
#   work/whisper.cpp     (gebaut, build/bin/whisper-quantize)
#   work/whisper         (git clone openai/whisper, nur für mel_filters.npz)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
W="$HERE/work"
PY="$W/venv/bin/python"
QUANT="$W/whisper.cpp/build/bin/whisper-quantize"
QTYPES="${QTYPES:-q8_0 q6_k q5_0}"

# kurzname=hf-ordner
MODELS=(
  "tarteel-tiny=tarteel-ai__whisper-tiny-ar-quran"
  "tarteel-base=tarteel-ai__whisper-base-ar-quran"
  "uoseftalaat-small=uoseftalaat__whisper-small-final-v4"
  "saidi-small=SaidiSouhaieb__quran-whisper-model"
  "deepdml-small=deepdml__whisper-small-ar-quran-mix-norm"
  "mshalll-small=m-shalll__whisper-small-quran"
  "naazim-turbo=naazimsnh02__whisper-large-v3-turbo-ar-quran"
  "deepdml-turbo=deepdml__whisper-large-v3-turbo-ar-quran-mix-norm"
  "mshalll-turbo=m-shalll__whisper-large-v3-turbo-quran"
  "baristiran-turbo=baristiran__whisper-turbo-quran"
  "deepdml-medium=deepdml__whisper-medium-ar-quran-mix-norm"
)
if [ $# -gt 0 ]; then
  sel=(); for m in "${MODELS[@]}"; do for a in "$@"; do [ "${m%%=*}" = "$a" ] && sel+=("$m"); done; done; MODELS=("${sel[@]}")
fi

# Upstream-Fehler im Konverter: n_text_ctx wird aus config["max_length"] (Generierungslänge!) statt
# aus config["max_target_positions"] gelesen. tarteel-ai/whisper-base-ar-quran hat max_length=1024
# -> "tensor 'decoder.positional_embedding' has wrong size". Daher gepatchte Kopie verwenden.
CONV="$W/convert-h5-to-ggml.patched.py"
sed 's/fout.write(struct.pack("i", hparams\["max_length"\]))/fout.write(struct.pack("i", hparams["max_target_positions"]))/' \
  "$W/whisper.cpp/models/convert-h5-to-ggml.py" > "$CONV"
# Zweiter Patch: bfloat16-Gewichte (z. B. naazimsnh02/...-turbo) kann numpy nicht -> erst nach float32.
sed -i 's/list_vars\[src\].squeeze().numpy()/list_vars[src].squeeze().float().numpy()/' "$CONV"
grep -q 'hparams\["max_target_positions"\]))' "$CONV" || { echo "Patch des Konverters fehlgeschlagen"; exit 1; }

for entry in "${MODELS[@]}"; do
  name=${entry%%=*}; hf="$W/hf/${entry#*=}"
  out="$W/ggml/$name"; mkdir -p "$out"
  # Repos ohne Tokenizer-Dateien (z. B. SaidiSouhaieb): Tokenizer von openai/whisper-small
  # übernehmen – alle mehrsprachigen Whisper-Modelle teilen denselben Tokenizer.
  for f in vocab.json added_tokens.json; do
    [ -f "$hf/$f" ] || { echo "[$name] $f fehlt -> von openai/whisper-small"; cp "$W/hf/openai__whisper-small/$f" "$hf/$f"; }
  done
  if [ ! -s "$out/ggml-f16.bin" ]; then
    echo "[$name] convert -> f16"
    "$PY" -I "$CONV" "$hf" "$W/whisper" "$out" > "$out/convert.log" 2>&1 \
      || { echo "[$name] KONVERTIERUNG FEHLGESCHLAGEN (siehe $out/convert.log)"; tail -5 "$out/convert.log"; continue; }
    mv "$out/ggml-model.bin" "$out/ggml-f16.bin"
  fi
  for q in $QTYPES; do
    [ -s "$out/ggml-$q.bin" ] || "$QUANT" "$out/ggml-f16.bin" "$out/ggml-$q.bin" "$q" > "$out/quantize-$q.log" 2>&1
  done
  ls -l "$out"/*.bin | awk '{printf "  %-60s %8.1f MB\n", $9, $5/1e6}'
done

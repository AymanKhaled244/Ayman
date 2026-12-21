# tools/model – Modellauswahl, Umwandlung, Messung

Werkzeuge (nicht Teil der App), um das Koran-Whisper-Modell für `whisper.rn` auszuwählen,
in das whisper.cpp-ggml-Format umzuwandeln, zu quantisieren und auf echten Rezitationen zu messen.
Ergebnis und Begründung: [`REPORT.md`](REPORT.md). Echte Modell-Ausgaben für Tests: [`fixtures.json`](fixtures.json).

Alles Große (venv, Gewichte, whisper.cpp, Audio, Ergebnisse) liegt in `work/` (gitignored).

## Dateien

| Datei | Zweck |
|---|---|
| `download_models.py` | lädt die HF-Kandidaten (nur Gewichte, Config, Tokenizer) nach `work/hf/` |
| `convert.sh` | HF → ggml f16 (gepatchter `convert-h5-to-ggml.py`) → `whisper-quantize` (q8_0, q6_k, q5_0) nach `work/ggml/<name>/` |
| `fetch_audio.sh` | Test-Audio von everyayah.com + Tanzil-Uthmani-Text, 16 kHz mono WAV, Handy-Simulation, Stille/Rauschen |
| `evaluate.py` | ruft `whisper-cli` auf, misst WER (strikt/tolerant, mit/ohne freie Ränder) und Rechenzeit; `summary` druckt die Tabelle |
| `make_fixtures.py` | baut `fixtures.json` aus den Ergebnissen des Siegermodells |
| `fixtures.json` | 28 echte Ausgaben von Stufe A (baristiran-turbo, q8_0 = q5_0, Modus app): `id, surah, fromVerse, toVerse` (Soll-Text), `reciter`, `hypothesis` (rohe Ausgabe, Segmente mit Leerzeichen verbunden), `kind` (verse/augmented/continuous/wrong_reference/silence/noise), bei Fehlerfällen `expectMostlyWrong: true`, bei Stille/Rauschen zusätzlich `expectNothingRecognized: true` |

## Reproduzieren (Linux, ~4 CPU, ~25 GB frei)

```bash
cd koran-app/tools/model
mkdir -p work && cd work
git clone --depth 1 https://github.com/ggml-org/whisper.cpp      # getestet: c331e9c (2026-12-11)
git clone --depth 1 https://github.com/openai/whisper            # nur für mel_filters.npz
cmake -S whisper.cpp -B whisper.cpp/build -DCMAKE_BUILD_TYPE=Release -DWHISPER_BUILD_TESTS=OFF
cmake --build whisper.cpp/build -j4 --config Release
python3 -m venv venv
./venv/bin/pip install torch --index-url https://download.pytorch.org/whl/cpu
./venv/bin/pip install transformers safetensors huggingface_hub numpy
cd ..

./work/venv/bin/python download_models.py           # alle Kandidaten (~16 GB) – oder einzelne Repos als Argumente
./convert.sh                                        # alle (q8_0, q6_k, q5_0); oder z. B. ./convert.sh deepdml-small
QTYPES="q5_0 q8_0" ./convert.sh baristiran-turbo    # nur bestimmte Quantisierungen
./fetch_audio.sh                                    # 114 Clips, ~34 min Audio

# Messen (Ergebnisse: work/results/<name>__<modus>.jsonl, wird fortgesetzt, wenn abgebrochen)
python3 evaluate.py run --mode app --model baristiran-turbo=work/ggml/baristiran-turbo/ggml-q8_0.bin
python3 evaluate.py run --mode app --model deepdml-small=work/ggml/deepdml-small/ggml-q8_0.bin
# Teilmenge, andere Dekodier-Einstellungen (Modi siehe Kopf von evaluate.py):
python3 evaluate.py run --mode beam5 --only '^(parhizgar|cont)_' --model ...
python3 evaluate.py rescore        # Metriken neu berechnen (nach Änderung der Normalisierung)
python3 evaluate.py summary --hall # Tabelle + Ausgaben bei Stille/Rauschen
python3 evaluate.py summary --only '^(parhizgar|cont)_'   # gleiche Teilmenge für alle Modelle

python3 make_fixtures.py work/results/baristiran-turbo__app.jsonl   # -> fixtures.json

# Endgültige Dateien (Stufe A / Stufe B, siehe REPORT.md)
cp work/ggml/baristiran-turbo/ggml-q5_0.bin work/ggml-quran-turbo-q5_0.bin
cp work/ggml/deepdml-small/ggml-q8_0.bin   work/ggml-quran-small-q8_0.bin
sha256sum work/ggml-quran-*.bin; stat -c '%s %n' work/ggml-quran-*.bin
```

### Hinweise zur Umwandlung

- `convert.sh` patcht eine Kopie von `whisper.cpp/models/convert-h5-to-ggml.py`:
  1. `n_text_ctx` kommt aus `config["max_target_positions"]` statt `config["max_length"]`
     (bei `tarteel-ai/whisper-base-ar-quran` ist `max_length` = 1024 → whisper.cpp lehnt das Modell ab:
     „tensor 'decoder.positional_embedding' has wrong size“).
  2. bfloat16-Gewichte (`naazimsnh02/whisper-large-v3-turbo-ar-quran`) werden vor numpy nach float32 gewandelt.
- Repos ohne `vocab.json`/`added_tokens.json` (SaidiSouhaieb) bekommen den Tokenizer von `openai/whisper-small`.
- Auf x86 mit AMX/AVX-512 ist q8_0 ~4× schneller als q5_0 (int8-Repack). Das sagt nichts über iPhones
  (dort Metal/ANE); deshalb wurden die großen Modelle für die Genauigkeit in q8_0 gemessen und q5_0 auf einer
  Teilmenge gegengeprüft.

### Test-Audio

- everyayah.com: `Alafasy_128kbps`, `Husary_128kbps`, `Minshawy_Murattal_128kbps` je 22 Verse
  (1:1,2,5,7 · 2:255 · 2:282 · 18:1,2,5 · 36:1,5,8 · 67:1,3 · 112:1,4 · 113:2 · 114:1,5 · 55:1,5,13),
  `Parhizgar_48kbps` 21 Verse (ohne 2:282; rezitiert in Vers 1 Isti'adha + Basmala mit).
- `alafasyaug_*`: Alafasy mit Handy-Simulation (Tonhöhe +3 Halbtöne, 8 % schneller, Bandpass 100–7000 Hz,
  Hall, rosa Rauschen).
- `cont_*`: zusammenhängende Aufnahmen 112:1–4 (Alafasy), 1:1–7 (Husary, 48 s), 36:1–5 (Minshawy).
- `silence_5s`, `noise_5s`: Halluzinationstest.
- Achtung: Alle Koran-Fine-Tunes wurden auf `tarteel-ai/everyayah` trainiert – die everyayah-Verse sind
  sehr wahrscheinlich Trainingsdaten. Absolute WER-Werte sind daher zu optimistisch; aussagekräftig sind
  der Vergleich, die Handy-Simulation, Parhizgar und die zusammenhängenden Aufnahmen.
- Referenz: Tanzil Uthmani (`txt-2`), Basmala in Vers 1 (außer Sure 1 und 9) entfernt.

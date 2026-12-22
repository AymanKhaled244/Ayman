# Test mit Laien-Stimmen und der neue Soll-Text-Abgleich

Anlass (22.12.2026): Ayman hat auf der Testseite richtig rezitiert, trotzdem wurden immer wieder Wörter rot.

## Ursache

Die bisherige Erkennung schreibt frei mit (Whisper) und vergleicht danach die Texte. Jede unsaubere Mitschrift
wird so zum „Fehler“. Beide Whisper-Modelle kennen nur Profi-Rezitatoren, und unsere Tests bisher auch.
Bei Laien verhören sie sich viel öfter.

## Lösung (`src/recitation/acoustic`)

Ein Buchstaben-Modell liefert alle 40 ms, wie wahrscheinlich jeder Buchstabe ist. Danach wird geprüft, ob der
**erwartete Vers** zum Ton passt. Rot wird ein Wort nur, wenn „anderes Wort“ oder „ausgelassen“ deutlich besser passt.

- Vorspann (Isti'adha, Basmala) und Wiederholungen nach dem Luftholen zählen nicht als Fehler.
- `silence.ts` kürzt Stille vor der Erkennung. Je 1,5 s Stille um einen Vers ließen sonst 42 % statt 10 % der Wörter unerkannt.
- Setzt das Modell 2 s oder länger aus, obwohl Ton da ist, bleiben die Wörter neutral statt „ausgelassen“.
- Vokale und Tadschwid werden weiterhin **nicht** geprüft.

Modell: [mrmuminov/quran-fastconformer-ctc-ar](https://huggingface.co/mrmuminov/quran-fastconformer-ctc-ar),
Version `8610bef`, `onnx/model_int8.onnx` (174 MB), CC BY 4.0, aufbauend auf NVIDIA
`stt_ar_fastconformer_hybrid_large_pcd_v1.0` (CC BY 4.0). **Beide Namen müssen in der App genannt werden.**
Auch dieses Modell wurde nur mit Profis trainiert.

## Ergebnisse

„Rot“ = richtig gesagtes Wort als Fehler markiert. „Offen“ = nicht gehört, bleibt neutral.

| Aufnahmen | bisher (Small) rot / offen | neu rot / offen |
|---|---|---|
| Laien, zurückgehaltene Hälfte (254 Clips, 965 Wörter) | 12,0 % / 16,7 % | **1,0 % / 9,6 %** |
| Laien, alle (312 Clips, 1174 Wörter) | 11,3 % / 17,0 % | **0,9 % / 8,8 %** |
| Profis, 12 Passagen bis 4 Minuten (1695 Wörter) | 0,65 % / 0 % | **0,06 % / 0,7 %** |

Turbo auf 14 Laien-Clips (51 Wörter, nur ein Hinweis): 24 % rot, neu auf denselben Clips 4 %.

| Echte Fehler im Ton (`../error-test`, Profis) | Small | Turbo | neu |
|---|---|---|---|
| bemerkt (Wort selbst oder direkter Nachbar) | 109/113 | 105/113 | 104/113 |
| davon ähnliche Wörter | 27/29 | 26/29 | **22/29** |
| Fehlalarme in 42 richtigen Clips | 0 | 0 | 0 |

Bei Laien mit künstlich geändertem Soll-Text findet der neue Abgleich andere und fehlende Wörter zu 94 %,
**ähnlich klingende nur zu etwa 71 %** (Small 96 %, das dafür auch jedes achte richtige Wort rot macht).
Das ist der Preis: weniger Fehlalarme, dafür rutschen mehr kleine Verwechslungen durch.

### Vorbehalte

- Kosten in `DEFAULT_ACOUSTIC_COSTS` auf der einen Hälfte der Laien-Clips gewählt, auf der anderen geprüft. Der Stille-Schnitt
  und die 2-s-Grenze wurden danach ergänzt und dabei auch auf Clips der Prüfhälfte bzw. den Profi-Passagen eingestellt.
  Die Zahlen können deshalb leicht zu gut sein.
- Laien-Clips sind kurz (im Mittel 4 Wörter) und kommen meist aus wenigen kurzen Suren.
- Auf Aufnahmen von App-Nutzern (tlog, 276 Clips) bleiben 3,3 % rot und 11 % offen. Dort stimmen viele Etiketten nicht, und die Auswahl
  brauchbarer Clips lief über das neue Modell selbst. Deshalb kein fairer Vergleich und oben nicht aufgeführt.
- Auf einem echten iPhone noch nicht gemessen.

### Widerlegte Vermutungen (nicht nochmal versuchen)

Mikrofon-Filter des Browsers (`echoCancellation` usw., 14 Clips in Chromium: kein Unterschied; Safari ungeprüft) ·
Tonkompression AAC/Opus (kein Unterschied) · Rauschen beimischen (schadet) · nur Rahmen mit Ton normieren (schadet bei Raumrauschen).

## Nachmachen

Daten: `RetaSy/quranic_audio_dataset` (Hugging Face, drei Parquet-Dateien als `p0..p2.parquet`). Dort steht keine Lizenz:
nur zum Messen benutzen, **nie ins Repo oder in die App**.

```
(cd tools/test-space && npm install && npm run build)      # App-Code für Node bündeln
cd <datenordner>
python3 -I …/extract.py                                    # → wav/*.raw, raw.json
for f in wav/*.raw; do ffmpeg -v error -i $f -ar 16000 -ac 1 -c:a pcm_s16le ${f%.raw}.wav; done
node …/verses.cjs && node …/chunk.cjs && node …/refs.cjs .
node …/infer.mjs . <model_int8.onnx> 0 4 & … 3 4           # 4 Prozesse, zusammen einige Minuten
node …/eval.cjs . neu 1                                    # zurückgehaltene Hälfte
node …/error-eval.cjs <arbeitsordner des Fehler-Tests>     # nach infer.mjs auf diesen Ordner
```

Doppelte Clips (gleiche Prüfsumme) wurden vorher aussortiert.

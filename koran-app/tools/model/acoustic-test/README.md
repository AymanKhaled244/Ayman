# Test mit Laien-Stimmen: Abgleich mit dem Soll-Text direkt am Ton

Anlass (22.12.2026): Ayman hat auf der Testseite richtig rezitiert, trotzdem wurden immer wieder Wörter rot.

## Ursache

Die frühere Erkennung schrieb frei mit (Whisper) und verglich danach die Texte. Jede unsaubere Mitschrift
wurde so zum „Fehler“. Beide Whisper-Modelle kannten nur Profi-Rezitatoren, bei Laien verhörten sie sich viel öfter.

## Lösung (`src/recitation/acoustic`)

Ein Buchstaben-Modell liefert alle 40 ms, wie wahrscheinlich jeder Buchstabe ist. Danach wird geprüft, ob der
**erwartete Vers** zum Ton passt. Rot wird ein Wort nur, wenn „anderes Wort“ oder „ausgelassen“ deutlich besser passt.

- Vorspann (Isti'adha, Basmala) und Wiederholungen nach dem Luftholen zählen nicht als Fehler.
- Schon richtig Gesagtes gilt nicht als ausgelassen, wenn es nach einer Wiederholung übersprungen wird. Wer einen oder zwei
  Verse früher anfängt, bekommt das erste Wort nicht mehr rot (`findAtEnd`). Geprüft an neu zusammengeschnittenen Aufnahmen;
  die Tabellen unten ändern sich dadurch nicht.
- Wer eine Stelle richtig liest und sie beim Wiederholen auslässt, bekommt sie trotzdem grün: Einmal richtig gesagt zählt.
- Nach dem Ende der Sure darf noch etwas kommen („sadaqa llahu l-azim“, die nächste Sure). Vorher machte das fast immer ein
  richtiges Wort rot: künstlich 113 und 114 von 114 Suren, jetzt 0. 18 echte Paare aus Profi-Aufnahmen: 0 mit Rot.
- Zwei Fehler kurz nacheinander: Ein auffällig langes „falsches Wort“ löst einen zweiten, strengeren Durchgang aus
  (`alignWithoutSwallowing`), sonst bleibt der Rest des Verses offen.
- `silence.ts` kürzt Stille vor der Erkennung. Je 1,5 s Stille um einen Vers ließen sonst 42 % statt 10 % der Wörter unerkannt.
- Setzt das Modell 2 s oder länger aus, obwohl Ton da ist, wird die Lücke allein nochmal angehört (`fillGaps` in
  `recognize.ts`). Ohne Ton danach, denn der ließ es wieder aussetzen. Hört es auch dann nichts, bleiben die Wörter neutral.
  Anlass: Die Basmala der Fatiha fehlte bei 2 von 3 Profis. Je bis 3 Minuten aus 21 Profi-Aufnahmen (1532 Wörter):
  rot 6 → 0, offen 12 → 2. Laien und Fehler-Test unverändert. Kostet dort etwa die Hälfte mehr Modell-Anfragen (164 → 242).
- Buchstaben und Kurzvokale im Wort prüft der „zweite Blick“ (nächster Abschnitt). Dehnung (Madd) und Tadschwid werden **nicht** geprüft.

## Zweiter Blick: kleine Fehler im Wort (22.12.2026)

Anlass: zwei Aufnahmen von Luqman 1–11, eine mit absichtlichen Fehlern. Übersehen wurden تُلْكَ, بِٱلصَّلَوٰةِ, يُونِنُونَ, فَبَشِّرْهُمْ.

**Ursache:** Das Modell hat die meisten dieser Fehler richtig hingeschrieben. Der Abgleich fragte aber nur, ob die erwarteten
Buchstaben vorkommen. Zusätzliche Buchstaben galten als Einschub, Vokale wurden ignoriert. Dazu „verbessert“ sich das Modell
in langen Stücken manchmal zum bekannten Koran-Text.

**Lösung:** `wordCheck.ts` vergleicht jedes grüne Wort Zeichen für Zeichen. `recheck.ts` hört verdächtige und rote Wörter in
3 bis 6 kurzen Ausschnitten nochmal an. Nur was dort bestehen bleibt, zählt.

- Konsonant, Vorsilbe oder Endung anders → `wrong`; Kurzvokal im Wort anders → `vowel` („Aussprache prüfen“).
- Kein Fehler: Schreibvarianten, Pausenformen, Angleichung von Nun, Wiederholungen.
- Muqatta'at (30 Stellen) werden nie `wrong`, höchstens `unsure` („nicht sicher erkannt“).
- Auch ausgelassene Wörter werden nochmal angehört (bis 6 am Stück).
- Fatiha ohne Basmala begonnen: Das Modell schreibt „bismi“ in „al-hamdu lillah“ hinein. Fehlt direkt danach etwas in
  Vers 2, ist es `unsure`. 14 aus Laien-Clips zusammengesetzte Fälle: Vers 2 zu Unrecht rot 5 → 1.
- Letztes Wort der Aufnahme: Angehängte Buchstaben zählen auch ohne Wortgrenze danach (4 von 4 Schnitten nach 7:13 rot,
  vorher 0). Kommt mitten im Vers zum Schluss etwas ganz anderes, ist das nächste Wort `unsure` statt offen. Ein falsches
  letztes Wort wird trotzdem nicht immer erkannt, weil der Ton danach fehlt.

| Prüfung | vorher | nachher |
|---|---|---|
| Aufnahme mit Fehlern: 5 falsche Wörter erkannt (Vers 6 ausgelassen: beide Male erkannt) | 1 | 5 |
| Aufnahme ohne Absicht: Fehlalarme / echter Versprecher erkannt | 1 / nein | 0 / ja |
| Laien (1174 Wörter): rot | 10 | 10 (1 weg, 1 neu) |
| Profis (1695 Wörter): rot | 1 | 0 |
| Fehler-Test: andere / ausgelassene / ähnliche Wörter | 41/42, 41/42, 22/29 | gleich |
| App-Nutzer (tlog, 2823 Wörter, Etiketten unzuverlässig): rot | 41 | 48, dazu 5 „Aussprache prüfen“ |

Profis mit künstlich geändertem Soll-Text (1 Wort von 11): Konsonant 32/32 → 32/32, Vorsilbe 0/9 → 6/9, Endung 0/2 → 2/2,
u/i 0/15 → 15/15, a/i 0/47 → 43/47, Fehlalarme in 1590 unveränderten Wörtern 1 → 0.

**Vorbehalte:** Die Schwellen wurden an der Aufnahme mit Fehlern eingestellt, 5 von 5 ist also keine unabhängige Trefferquote.
Für تُلْكَ und يُونِنُونَ mussten sie nachgezogen werden, weil der Rauschfilter des Browsers den Ton verändert (deshalb gibt es
die Aufnahme auch als Test „Browser“). Der zweite Blick kostet Zeit: im Container 6 bis 33 Ausschnitte, je etwa 1 s; iPad ungemessen.

**Automatischer Test aus einer Aufnahme:** `record-fixture.mjs` (Aufruf steht in der Datei) speichert nur Buchstaben-Wahrscheinlichkeiten,
keinen Ton. Aufnahmen selbst nie ins Repo. Ändern sich Ausschnitte oder Modell, Fixtures neu erzeugen und Ergebnis prüfen.

Modell: [mrmuminov/quran-fastconformer-ctc-ar](https://huggingface.co/mrmuminov/quran-fastconformer-ctc-ar),
Version `8610bef`, `onnx/model_int8.onnx` (174 MB), CC BY 4.0, aufbauend auf NVIDIA
`stt_ar_fastconformer_hybrid_large_pcd_v1.0` (CC BY 4.0). **Beide Namen müssen in der App genannt werden.**
Auch dieses Modell wurde nur mit Profis trainiert.

## Ergebnisse

„Rot“ = richtig gesagtes Wort als Fehler markiert. „Offen“ = nicht gehört, bleibt neutral.

| Aufnahmen | Whisper Small rot / offen | heute rot / offen |
|---|---|---|
| Laien, zurückgehaltene Hälfte (254 Clips, 965 Wörter) | 12,0 % / 16,7 % | **1,0 % / 9,6 %** |
| Laien, alle (312 Clips, 1174 Wörter) | 11,3 % / 17,0 % | **0,9 % / 8,8 %** |
| Profis, 12 Passagen bis 4 Minuten (1695 Wörter) | 0,65 % / 0 % | **0,06 % / 0,7 %** |

Whisper Turbo auf 14 Laien-Clips (51 Wörter, nur ein Hinweis): 24 % rot, heute auf denselben Clips 4 %.

| Echte Fehler im Ton (`../error-test`, Profis) | Whisper Small | Whisper Turbo | heute |
|---|---|---|---|
| bemerkt (Wort selbst oder direkter Nachbar) | 109/113 | 105/113 | 104/113 |
| davon ähnliche Wörter | 27/29 | 26/29 | **22/29** |
| Fehlalarme in 42 richtigen Clips | 0 | 0 | 0 |

Bei Laien mit künstlich geändertem Soll-Text findet der Abgleich andere und fehlende Wörter zu 94 %,
**ähnlich klingende nur zu etwa 71 %** (Small 96 %, das dafür auch jedes achte richtige Wort rot macht).
Das ist der Preis: weniger Fehlalarme, dafür rutschen mehr kleine Verwechslungen durch.
Alle Zahlen in diesem Abschnitt messen den ersten Abgleich, ohne den zweiten Blick.

### Vorbehalte

- Kosten in `DEFAULT_ACOUSTIC_COSTS` auf der einen Hälfte der Laien-Clips gewählt, auf der anderen geprüft. Der Stille-Schnitt
  und die 2-s-Grenze wurden danach ergänzt und dabei auch auf Clips der Prüfhälfte bzw. den Profi-Passagen eingestellt.
  Die Zahlen können deshalb leicht zu gut sein.
- Laien-Clips sind kurz (im Mittel 4 Wörter) und kommen meist aus wenigen kurzen Suren.
- Auf Aufnahmen von App-Nutzern (tlog, 276 Clips) bleiben 3,3 % rot und 11 % offen. Dort stimmen viele Etiketten nicht, und die Auswahl
  brauchbarer Clips lief über das neue Modell selbst. Deshalb kein fairer Vergleich und oben nicht aufgeführt.
- Auf einem echten Handy noch nicht gemessen.

### Widerlegte Vermutungen (nicht nochmal versuchen)

Mikrofon-Filter des Browsers abschalten (`echoCancellation` usw., 14 Clips in Chromium: kein Unterschied bei Fehlalarmen, bei
kleinen Fehlern im Wort aber schon, siehe oben; Safari ungeprüft) ·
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
node …/eval.cjs . 1                                        # zurückgehaltene Hälfte
node …/error-eval.cjs <arbeitsordner des Fehler-Tests>     # nach infer.mjs auf diesen Ordner
```

Doppelte Clips (gleiche Prüfsumme) wurden vorher aussortiert.

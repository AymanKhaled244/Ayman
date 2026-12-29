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
  Einzelne verirrte Buchstaben teilten solche Lücken früher in kurze Stücke, dann fehlten Wörter. Jetzt zählen die Stücke zusammen (`findGaps`).
- Buchstaben prüft der „zweite Blick“, Vokale und ähnliche Buchstaben der „dritte“ (nächste Abschnitte). Dehnung (Madd) und Tadschwid werden **nicht** geprüft.

## Zweiter Blick: kleine Fehler im Wort (22.12.2026)

Anlass: zwei Aufnahmen von Luqman 1–11, eine mit absichtlichen Fehlern. Übersehen wurden تُلْكَ, بِٱلصَّلَوٰةِ, يُونِنُونَ, فَبَشِّرْهُمْ.

**Ursache:** Das Modell hat die meisten dieser Fehler richtig hingeschrieben. Der Abgleich fragte aber nur, ob die erwarteten
Buchstaben vorkommen. Zusätzliche Buchstaben galten als Einschub, Vokale wurden ignoriert. Dazu „verbessert“ sich das Modell
in langen Stücken manchmal zum bekannten Koran-Text.

**Lösung:** `wordCheck.ts` vergleicht jedes grüne Wort Zeichen für Zeichen. `recheck.ts` hört verdächtige und rote Wörter in
3 bis 6 kurzen Ausschnitten nochmal an. Nur was dort bestehen bleibt, zählt.

- Konsonant, Vorsilbe oder Endung anders → `wrong`; Kurzvokal im Wort anders → `vowel` („Aussprache prüfen“, seit dem dritten Blick dort geprüft).
- Kein Fehler: Schreibvarianten, Pausenformen, Angleichung von Nun, Wiederholungen.
- Muqatta'at (30 Stellen) werden nie `wrong`, höchstens `unsure` („nicht sicher erkannt“).
- Auch ausgelassene Wörter werden nochmal angehört (bis 6 am Stück).
- Fatiha ohne Basmala begonnen: Das Modell schreibt „bismi“ in „al-hamdu lillah“ hinein. Fehlt direkt danach etwas in
  Vers 2, ist es `unsure`. 14 aus Laien-Clips zusammengesetzte Fälle: Vers 2 zu Unrecht rot 5 → 1.
- Letztes Wort der Aufnahme: Angehängte Buchstaben zählen auch ohne Wortgrenze danach (4 von 4 Schnitten nach 7:13 rot,
  vorher 0). Kommt mitten im Vers zum Schluss noch etwas, wird das Ende nochmal allein und mit
  1 bis 2 Wörtern davor angehört: 2 von 3 Mal sauber → richtig, sonst `unsure`. Ein falsches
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
Für تُلْكَ und يُونِنُونَ mussten sie nachgezogen werden, weil der Rauschfilter des Browsers den Ton verändert (der Test benutzt
deshalb die Fassung aus dem Browser). Der zweite Blick kostet Zeit: im Container 6 bis 33 Ausschnitte, je etwa 1 s; iPad ungemessen.

**Automatischer Test aus einer Aufnahme:** `record-fixture.mjs` (Aufruf steht in der Datei) speichert nur Buchstaben-Wahrscheinlichkeiten
und stille Stellen, keinen Ton. Aufnahmen selbst nie ins Repo. Ändern sich Ausschnitte oder Modell, Fixtures neu erzeugen und Ergebnis prüfen.

## Dritter Blick: falsche Endvokale, Vokale, ähnliche Buchstaben (24.12.2026)

Anlass: Tester lasen absichtlich falsch (al-hamda, ar-rahmanu, ihad, kul statt qul), und alles wurde grün.

**Ursache:** 1. Den letzten Vokal eines Wortes prüfte niemand. 2. Das Modell kennt den Koran auswendig. Im ganzen Vers schreibt es
den bekannten Vokal hin, auch wenn ein anderer zu hören ist. Je mehr Nachbarwörter, desto stärker.

**Lösung:** `soundLook.ts` schneidet jedes grüne Wort einzeln aus und hängt je 6 mit 0,2 s Stille dazwischen in gemischter
Reihenfolge aneinander: ein Modell-Aufruf für 6 Wörter ohne Nachbarn. Verdächtige Wörter werden noch zusammen mit dem nächsten Wort
gehört, je 4 pro Aufruf. `soundCheck.ts` zählt die naheliegenden Abweichungen auf (anderer Vokal, Tanwin, verschluckter Vokal, 11 Gruppen ähnlicher
Buchstaben), `soundScore.ts` rechnet aus, ob eine davon besser zum Ton passt als der Soll-Text. Ergebnis ist `vowel` (blau) mit dem
gehörten Wort; nur ein sehr deutlich anderer Buchstabe wird `wrong`.

- Nicht geprüft: Endvokal vor einer Pause (Waqf), Versende vor Hamzat al-Wasl, Tanwin vor Hamzat al-Wasl, Vokal vor einer Dehnung,
  Buchstaben ohne Zeichen (gehen im nächsten auf), ه nach ع, Muqatta'at.
- Angehalten wird nicht nur bei Stille: An einem Pausenzeichen reicht ein Abstand ab 9 Rahmen mit einer leiseren Stelle (Hall), sonst zählt
  das Grundrauschen der Aufnahme mit.
- Was gleich klingt, wird nicht verglichen: Tanwin und Kurzvokal, wenn das -n im nächsten Buchstaben aufgeht. Wo Hafs zwei Aussprachen
  erlaubt (`readings.ts`), wird der Laut nicht geprüft.
- Rechenzeit: Wörter, deren Abweichungen schon im ganzen Stück aussichtslos sind, kommen nicht in die Ketten; lange Dehnungen werden darin
  gekürzt; höchstens 90 s Ketten je Aufnahme (die verdächtigsten Wörter zuerst). Die Grenze greift ab etwa 2 Minuten Ton.
- Passt im ganzen Vers das Soll-Wort besser, muss der Ausschnitt deutlicher sein (`WHOLE_AGAINST`), siehe `HANDOVER.md`, Abschnitt 5.
- Seit 29.12.2026 gelten immer die Grenzen, die in den Tabellen „Streng“ heißen; „Normal“ gibt es nicht mehr.
- Steht der falsche Laut schon im ganzen Vers klar da (`WHOLE_SURE`), genügt ein einzelnes Wort, das nicht klar dagegen spricht. Kontrolle
  an der zurückgehaltenen Laien-Hälfte (896 Wörter): kein Hinweis mehr. Eingesetzte yūlid/yalid in 112:3, 8 Profis, auch schnell und mit
  Handy-Klang: 44 statt 40 von 48.

| Rot oder blau am richtigen Wort | vorher | Normal | Streng |
|---|---|---|---|
| Endvokal, falscher Laut in Profi-Ton eingesetzt (92) | 0 % | **92 %** | 96 % |
| Endvokal, Laien-Ton, Soll-Text geändert (54) | 0 % | 63 % | 69 % |
| Vokal im Wort, eingesetzt (46) | 61 % | 93 % | 93 % |
| Vokal im Wort, Laien-Ton, Soll-Text geändert (57) | 37 % | 70 % | 79 % |
| Ähnlicher Buchstabe, eingesetzt (53) | 17 % | 74 % | 91 % |
| Ähnlicher Buchstabe, Laien-Ton, Soll-Text geändert (57) | 68 % | 72 % | 82 % |
| Sure 112, wirklich falsch gelesen: Vokal im Wort (10) / kufwan statt kufuwan (40) | 0 / 0 % | 70 / 45 % | 70 / 58 % |

| Fehlalarme (alle nur blau, kein neues Rot) | vorher | Normal | Streng |
|---|---|---|---|
| Laien, drei Quellen zusammen (1461 Wörter) | 0 % | **0,8 %** | 2,1 % |
| davon RetaSy (213) / Sure 112 (617) / 5:109 (631) | 0 % | 1,4 / 1,5 / 0 % | 6,1 / 2,6 / 0,2 % |
| Profis (930) | 0 % | 0 % | 0,1 % |

Gegenprobe mit richtig gelesenen Profi-Versen, die besonders viele Pausenzeichen, Tanwin und Sonderfälle haben (176 Clips, 62 min): 2 statt vorher
27 Markierungen. 14 Clips mit leisem Rauschen: 3 statt 12.

**Zerfallene Stellen** (`repair.ts`): Eine Tester-Fatiha wurde richtig gelesen, Basmala und Vers 2 galten aber als ausgelassen. In langen
Stücken schreibt das Modell dort manchmal nur noch Wiederholungen und ist sich bei keinem Zeichen sicher (Mittel unter 0,7, sonst über 0,75). Allein
und bis zur Atempause geschnitten versteht es denselben Ton fast sicher. Übernommen wird nur, was beim zweiten Mal sicher ist; der Soll-Text zählt
dabei nicht. Wirklich ausgelassene Verse bleiben ausgelassen oder offen (30 Versuche). Lücken ohne Zeichen werden nur noch nachgehört, wo ein Wort fehlt.

Gerechneter Ton im Verhältnis zur Aufnahme: kurze Suren 1,96 → 1,55, Prüfstand 2,82 → 2,33 (viele Clips von wenigen Sekunden), 7 Minuten am Stück 1,31.

**Vorbehalte:** Die Grenzen wurden an denselben Laien-Clips und an Teilen der eingesetzten Fehler eingestellt, die Zahlen sind also eher zu gut.
Bei synthetischen Stimmen (73 Endvokale) sind es nur 44 %; ob diese den Fehler wirklich sprechen, ist ungeprüft. In 35 Fällen, die ein Prüfer nur als
„Buchstabe falsch“ markiert hat, meldet Normal nichts: Feine Unterschiede in der Artikulation hört das Modell nicht. Ein d am Versende ohne Qalqala
klingt für das Modell oft wie t. `kufwan` ist eine andere Lesart, deshalb höchstens blau. Auf dem Handy ungemessen.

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

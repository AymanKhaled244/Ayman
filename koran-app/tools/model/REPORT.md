# Modellauswahl Spracherkennung (Task 3) – Bericht

Stand 2026-12-21. Gemessen mit whisper.cpp `c331e9c` (CPU, x86 4 Kerne, AVX-512/AMX), Skripte in diesem Ordner,
Rohdaten in `work/results/*.jsonl`, reproduzierbar laut `README.md`.

## Entscheidung (zwei Stufen)

| Stufe | Modell | Datei | Größe | SHA-256 |
|---|---|---|---|---|
| **A – Standard (iPhone 14 und neuer)** | `baristiran/whisper-turbo-quran` (large-v3-turbo, 809 M Param., Apache-2.0) **q5_0** | `work/ggml-quran-turbo-q5_0.bin` | 574 041 195 B (574 MB) | `fa0f8952dd2c9439ac2fad2edb4d9112cb15f200c6d2773944e24740275e56d1` |
| **B – Ausweiche (iPhone 11–13, wenig Speicher)** | `deepdml/whisper-small-ar-quran-mix-norm` (small, 244 M, Apache-2.0) **q8_0** | `work/ggml-quran-small-q8_0.bin` | 264 464 624 B (264 MB) | `c78565da1a3c7747f80ecb744acde6a59c17ca63f47c066cdb434a1b18cdf89c` |

Begründung:
- **Stufe A** hat auf allen 112 Clips die niedrigste Fehlerrate (tolerant, freie Ränder **1,0 %**, strikt-exakt 6,1 %),
  ist robust bei Handy-Simulation (0,6 %), fällt bei Stille nicht in Wiederholungsschleifen und wurde laut
  Modellkarte mit Geschwindigkeits-, Rausch- und Hall-Augmentierung trainiert (passt zu echten Nutzern).
  **q5_0 ist auf 43 Clips wortgleich mit q8_0** (einziger Unterschied: das Halluzinationswort bei Stille) und
  passt mit 574 MB unter die 600-MB-Grenze; q8_0 (874 MB) bringt nichts.
- **Stufe B** ist das beste Modell ≤ 300 MB auf dem Gesamtsatz (2,3 %; tarteel-base 3,4 %), besser bei
  zusammenhängenden Aufnahmen (7,1 % vs. 12,5 %). q8_0 statt q5_0, weil die Größe hier keine Rolle mehr spielt.
  Rechenaufwand ≈ 1/3,7 von Stufe A.
- Wer nur ein Modell will: Stufe A. Stufe B nur, wenn Stufe A auf dem Gerät zu langsam ist (siehe Zeitschätzung).

## Ergebnisse – alle 112 Clips (Verse, Handy-Simulation, zusammenhängend)

Dekodierung „app“ = so, wie whisper.rn es standardmäßig macht (greedy, Zeitstempel-Dekodierung, Temperatur-Fallback),
plus Stückeln langer Aufnahmen in ≤ 28-s-Stücke an der leisesten Stelle (siehe unten). Sprache `ar`, kein Prompt.

| Modell | Quant | MB | WER strikt | WER strikt, freie Ränder (ٰ→ا) | WER tolerant | **WER tolerant, freie Ränder** | Handy-Sim. | zusammenh. | Encoder s / 30-s-Fenster* | Lizenz |
|---|---|---|---|---|---|---|---|---|---|---|
| baristiran/whisper-turbo-quran | q8_0 | 874 | 10,2 | 6,1 | 1,9 | **1,0** | 0,6 | 7,1 | 4,45 | Apache-2.0 |
| deepdml/whisper-small-ar-quran-mix-norm | q8_0 | 264 | 11,2 | 7,7 | 2,6 | **2,3** | 1,3 | 7,1 | 1,22 | Apache-2.0 |
| tarteel-ai/whisper-base-ar-quran | q8_0 | 82 | 12,6 | 8,6 | 4,2 | **3,4** | 2,2 | 12,5 | 0,38 | Apache-2.0 (Karte: „archiviert, nicht empfohlen“) |
| tarteel-ai/whisper-tiny-ar-quran | q8_0 | 44 | 15,9 | 11,1 | 6,0 | **4,1** | 3,5 | 8,9 | ~0,15 | Apache-2.0 |
| m-shalll/whisper-small-quran | q8_0 | 264 | 17,5 | 12,6 | 6,0 | **4,3** | 3,5 | 8,9 | 1,22 | Apache-2.0 |
| SaidiSouhaieb/quran-whisper-model | q8_0 | 264 | 23,7 | 20,5 | 8,0 | **7,3** (82 Clips, abgebrochen) | 8,0 | – | 1,22 | Apache-2.0 (nur 50 Trainingsschritte, Sprach-Tag „hi“) |
| uoseftalaat/whisper-small-final-v4 | q8_0 | 264 | 36,6 | 30,2 | 17,5 | **14,9** | 10,6 | 12,5 | 1,22 | Apache-2.0 |

\* `whisper-bench -t 4`, q8_0, x86. Whisper rechnet immer ein volles 30-s-Fenster, auch für einen 3-s-Vers.
q5_0 ist auf x86 3–5× langsamer als q8_0 (kein AMX-Int8-Pfad) – das gilt **nicht** für iPhones (Metal/NEON).

## Große Modelle (Prioritätsänderung: Genauigkeit zuerst, bis ~600 MB)

Vorauswahl auf der schwierigsten Teilmenge (Parhizgar 21 Verse + 3 zusammenhängende Aufnahmen, 240 Soll-Wörter),
alle in q8_0, Modus „app“. Tolerant, freie Ränder in Klammern strikt-exakt mit freien Rändern.

| Modell | Basis | Lizenz | tolerant, freie Ränder | strikt, freie Ränder | Stille / Rauschen |
|---|---|---|---|---|---|
| **baristiran/whisper-turbo-quran** | large-v3-turbo | Apache-2.0 | **1,7** | **5,0** | „طَلَقَةً“ / „وَالْأَرْضِيَاتِ“ |
| openai/whisper-large-v3-turbo (Basis, kein Koran-Training) | – | MIT | 1,2 | 6,7 | „ترجمة نانسي قنقر“ (beide) |
| m-shalll/whisper-large-v3-turbo-quran | large-v3-turbo | MIT | 2,1 | 7,9 | „ترجمة نانسي قنقر“ |
| deepdml/whisper-medium-ar-quran-mix-norm | medium | Apache-2.0 | 3,3 | 7,9 | **46-Wort-Wiederholungsschleife** / „.“ |
| naazimsnh02/whisper-large-v3-turbo-ar-quran | large-v3-turbo | Apache-2.0 | 3,8 | 7,1 | „ترجمة نانسي قنقر“ / „شكرا“ |
| deepdml/whisper-large-v3-turbo-ar-quran-mix-norm | large-v3-turbo | Apache-2.0 | 4,2 | 7,5 | „فكبر“ |
| *zum Vergleich* deepdml-small / tarteel-base | | | 5,4 / 3,3 | 8,8 / 6,2 | |

- Nur baristiran-turbo lief danach auf allen 112 Clips (Tabelle oben). openai-turbo erreicht tolerant ähnliche Werte,
  macht aber echte Lautfehler (نفتعين statt نستعين, الظالمين statt الضالين, „يا سيدي“ statt يس), die der tolerante
  Vergleich verdeckt (strikt 6,7 vs. 5,0), und halluziniert die typische Untertitel-Floskel.
- Abgelehnt: `IJyad/whisper-large-v3-Tarteel` (MIT, aber volles large-v3 mit 1,55 Mrd. Param. → q5_0 ≈ 1,1 GB;
  Karte meldet selbst ~48 % WER). LoRA-Varianten (MaddoggProduction, baristiran large-v3-lora) nicht gemessen.
- `naazimsnh02` speichert bfloat16 → Konverter musste gepatcht werden (siehe README).

## Dekodier-Einstellungen (Stufe A, q8_0, 41 Clips: Husary 17 + Parhizgar 21 + 3 zusammenhängend, 332 Wörter)

| Einstellung | tolerant, freie Ränder | strikt, freie Ränder | Rechenzeit rel. | Bemerkung |
|---|---|---|---|---|
| **greedy (beamSize weglassen), Zeitstempel, Fallback an, gestückelt** | **1,2** | **4,8** | 1,00 | Empfehlung |
| dto. ohne Temperatur-Fallback (`temperatureInc: 0`) | 1,2 | 4,8 | 0,95 | identisch – mit Stückeln tritt kein Fallback auf |
| Beam-Search 5 | 1,5 | 5,1 | 1,12 | kein Gewinn |
| Prompt „بسم الله الرحمن الرحيم“ | 1,8 | 5,4 | 1,05 | Stille → „الرَّحْمَنِ الرَّحْمَنِ الرَّحْمَنِ“ |
| **Prompt = erwarteter Verstext (Uthmani)** | **28,9** | 31,6 | 0,93 | **katastrophal**: leere Ausgabe (2:255, Al-Fatiha am Stück), Abbruch nach 1 Wort |
| Prompt = Text des falschen (Nachbar-)Verses | 9,8 | 13,8 | | kopiert den Prompt nicht, wird aber unzuverlässig |
| ganze Datei, `--no-timestamps`, Beam 5 (whisper-cli-Standard) | 3,0 | 6,9 | 1,30 | harte 30-s-Schnitte zerschneiden Wörter |
| ganze Datei wie whisper.rn **ohne** Stückeln (2 lange Clips) | 2:255: 0/50 Fehler, aber 10 Fallbacks, **3,7× Rechenzeit**; Al-Fatiha am Stück 7/29 statt 4/29 | | | |

**Kein Initial-Prompt verwenden** (auch nicht die Basmala).

## Ausgabestil

- **Stufe A (baristiran-turbo):** vollständiges Tashkeel, **imlāʾī-Schreibung** (Standardorthografie), nicht Uthmani:
  `الْعَالَمِينَ` (Soll: `ٱلْعَٰلَمِينَ`), `السَّمَاوَاتِ` (Soll: `ٱلسَّمَٰوَٰتِ`), `يس`, keine Pausenzeichen, keine Versnummern.
- **Stufe B (deepdml-small):** **kein Tashkeel**, imlāʾī mit Hamza-Formen (`أنزل`, `إياك`, `آمنوا`).
- Folge für den Abgleich (Task 2): Ohne tolerante Wortähnlichkeit wären ~10 % der Wörter „falsch“, obwohl richtig
  gesprochen (Spalte „strikt“). Mit Dagger-Alif → ا sinkt das auf ~6 %, mit Levenshtein ≥ 0,75 (+ Skelett ohne ا/و/ي)
  auf 1–2 %. Typische Restfälle: `يَا أَيُّهَا` (2 Wörter) vs. `يَٰٓأَيُّهَا` (1 Wort) → Zusammenführen nötig;
  `إِلَٰهَ` vs. `إِلَهَ` (Dagger-Alif → ا erzeugt hier eine Abweichung).
- Beide Modelle lassen die **Basmala am Anfang einer Aufnahme oft weg**, wenn danach ein Vers folgt
  (Al-Fatiha 1–7 am Stück: Ausgabe beginnt mit „الحمد لله“; Parhizgar 36:1: nur „يس“). Einzeln rezitiert wird sie erkannt.
  → Vers 1:1 nicht als Fehler werten, wenn die Aufnahme bei 1:2 beginnt; Hinweis statt Rot.
- Isti'adha/Basmala vor dem Vers (Parhizgar) gibt Stufe A teils wörtlich aus (1:1: beide; 67:1: nur Basmala)
  → semi-globaler Abgleich mit freiem Anfang nötig.
- 2:282 (128 Wörter, 2,5–4,5 min): Stufe A 2–6 tolerante Fehler, v. a. an Stückgrenzen und bei „يَكْتُبَكَ مَا“.

## Halluzinationen (5 s Stille / 5 s rosa Rauschen)

Alle Modelle geben bei Stille/Rauschen etwas aus. Stufe A: **ein** Wort (`طَلَقَةً`, `وَالْأَرْضِيَاتِ`),
Stufe B: kurze Phrasen (`سواء السماوات وزينة السماوات`, `اشترى تلك السحرة`). Keine Schleifen bei A/B;
deepdml-medium erzeugte eine 46-Wort-Schleife, die Turbo-Basismodelle „ترجمة نانسي قنقر“/„شكرا“.
→ App muss vor dem Transkribieren den Pegel prüfen (RMS der Aufnahme; „Nichts erkannt“, wenn zu leise/zu kurz)
und `cleanTranscript` + Ausrichtung müssen ein einzelnes zufälliges Wort tolerieren (keine Treffer → „Nichts erkannt“).
Zusätzlich liefert whisper.rn 0.8 `segments[].noSpeechProb` – Segmente mit hohem Wert verwerfen.

## Empfohlene whisper.rn-Einstellungen

```ts
const { promise } = ctx.transcribe(wavPath, {
  language: 'ar',
  // beamSize weglassen -> greedy (Beam 5 bringt nichts, kostet 12 %)
  // temperature/temperatureInc: Standard lassen (0 / 0.2); mit Stückeln gibt es keine Fallbacks
  maxLen: 0,               // keine Segmentlänge erzwingen
  tokenTimestamps: false,
  // KEIN prompt (erwarteter Verstext macht die Erkennung kaputt, Basmala-Prompt erzeugt Halluzinationen)
  // audioCtx nicht setzen (Fine-Tunes sind auf volle 30-s-Fenster trainiert; nicht gemessen)
  offset, duration,        // für das Stückeln, siehe unten
});
const text = result.segments.map(s => s.text.trim()).filter(Boolean).join(' ');
```

Wichtig für die App-Logik:
1. **`result.result` nicht verwenden**: whisper.rn hängt die Segmenttexte ohne Trennzeichen aneinander; bei diesen
   Modellen beginnen Segmente nicht immer mit Leerzeichen → Wörter kleben zusammen (z. B. `بِإِذْنِهِيَعْلَمُ`).
   Immer `segments` mit Leerzeichen verbinden.
2. **Aufnahmen > 28 s stückeln** (whisper.rn bietet kein `no_timestamps`; die Fine-Tunes erzeugen keine
   Zeitstempel-Token → jedes nicht-letzte 30-s-Fenster „scheitert“, löst bis zu 5 Fallbacks aus, 3–4× langsamer und
   ungenauer). Verfahren aus `evaluate.py::split_points`: Energie in 20-ms-Rahmen, 300 ms geglättet; Schnitt an der
   leisesten Stelle zwischen 10 s und 28 s nach Stückanfang, aber ≥ 3 s vor Ende; jedes Stück einzeln transkribieren
   (`offset`/`duration` in ms) und Texte mit Leerzeichen verbinden. Für Aufnahmen ≤ 28 s ein einziger Aufruf.
3. Kontext einmal laden und wiederverwenden (`initWhisper({ filePath, useGpu: true })`); Stufe A braucht ~0,6 GB
   Modell + ~0,2–0,3 GB Puffer.
4. Core ML (`-encoder.mlmodelc`) würde den Encoder auf die Neural Engine bringen (auch A13), muss aber auf einem Mac
   mit `models/generate-coreml-model.sh` erzeugt werden – hier nicht möglich, für V1 nicht nötig.

## Geschwindigkeit / Geräte (Schätzung, auf echtem Gerät nachmessen)

Gemessen (x86, 4 Threads, q8_0): Encoder pro 30-s-Fenster base 0,38 s · small 1,22 s · turbo 4,45 s
→ Turbo ≈ 3,7× small. Der Decoder ist beim Turbo klein (4 Schichten) und spielt kaum eine Rolle.
- iPhone 14–17 (A15–A19, Metal über whisper.rn `useGpu`): Stufe A grob **1–4 s pro Vers** (ein Fenster), 2:282 in
  ~6–10 Stücken entsprechend länger. Gut nutzbar.
- iPhone 11 (A13; ggml-Metal braucht Apple7-GPU = A14+, daher vermutlich CPU): Stufe A grob **15–30 s pro Fenster**
  → nur „halbwegs“; Stufe B grob 4–8 s pro Fenster. iPhone 12/13 (A14/A15, Metal) liegen dazwischen.
- Vorschlag: Standard = Stufe A; Stufe B anbieten/automatisch wählen, wenn eine Probe-Transkription beim ersten Start
  länger als ~10 s für 30 s Audio braucht oder das Gerät < 4 GB RAM hat.

## Einschränkungen der Messung

- Alle Koran-Fine-Tunes sind auf `tarteel-ai/everyayah` trainiert; die everyayah-Verse (Alafasy, Husary, Minshawy,
  vermutlich auch Parhizgar) sind wahrscheinlich Trainingsdaten. Absolute Werte sind zu optimistisch; echte Nutzer
  (Laien, Kinder, Handy-Mikrofon, Fehler beim Rezitieren) werden höhere Fehlerraten zeigen. Am aussagekräftigsten
  sind Handy-Simulation, Parhizgar und zusammenhängende Aufnahmen; die Reihenfolge der Modelle war dort gleich.
- Große Modelle nur auf Teilmengen (24–41 Clips) außer baristiran-turbo (alle 112). q5_0 nur für Stufe A geprüft.
- Datensatz-Lizenz everyayah: „Licensing of the individual recordings is not documented“, Rest CC BY 4.0 – betrifft
  das Training der Modelle, nicht die App; Modell-Lizenzen selbst sind Apache-2.0.
- In der App nennen („Über die App“): „Spracherkennung: whisper-turbo-quran von Tarık İsmet Alkan (Apache-2.0),
  basierend auf OpenAI Whisper large-v3-turbo (MIT)“ bzw. für Stufe B „whisper-small-ar-quran-mix-norm von deepdml
  (Apache-2.0), basierend auf OpenAI Whisper small (MIT)“.

## Metriken

Normalisierung (`evaluate.py::normalize`): U+064B–U+065F, U+0670, U+06D6–U+06ED, U+0640 entfernt; ٱأإآ→ا, ى→ي, ة→ه,
ؤ→و, ئ→ي; alles außer arabischen Buchstaben entfernt. Variante „ٰ→ا“ wie Task 2 (Dagger-Alif wird ا).
- *strikt*: Wort-Levenshtein, exakte Gleichheit. *tolerant*: Wörter gleich, wenn Levenshtein-Ähnlichkeit ≥ 0,75
  (auch auf dem Skelett ohne ا/و/ي). *freie Ränder*: zusätzliche Wörter vor/nach dem Soll-Text kosten nichts
  (Isti'adha, Basmala) – entspricht dem semi-globalen Abgleich der App und ist die Hauptmetrik.

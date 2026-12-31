# Die Aussprache-Modelle hören mit (29.12.2026)

Ziel: kleine Lautfehler finden, die das Buchstaben-Modell aus dem Gedächtnis „verbessert“.

| Modell | Größe | Lizenz | Quelle |
|---|---|---|---|
| Kleines Muaalem | 126 MB int8 | QML 1.1: keine Werbung | `obadx/muaalem-fastconformer-base-v1` |
| Tilawa v6 (stream) | 25,5 MB int8 | MIT | `Abdelkareem/tilawa-v6-litert` |
| Tajweed-v2 | 26,2 MB int8 | Apache-2.0 laut Karte, aber von Muaalem v3_2 abgeleitet (QML 1.1: keine Werbung) | `Hisnlabs/tajweed-v2` |

Ablauf: Das Buchstaben-Modell findet die Wörter wie bisher. Danach hören die Aussprache-Modelle die ganze Aufnahme einmal. `ears.ts` rechnet je
möglichem Fehler, um wie viel besser der falsche Laut passt; `verdict.ts` addiert die Meinungen gewichtet. Über der Grenze gibt es einen Hinweis.
Muaalem und mindestens ein weiteres müssen dafür sein; bei einem anderen langen Vokal alle drei.

## Ergebnis der ganzen App-Kette

Lautfehler, aus Silben desselben Rezitators eingesetzt; sauber, 1,5-fach, Handy-Klang. Gewichte aus „alt“ und 61 Laien-Clips (geprüft jeweils ohne den
getesteten Rezitator). „Neu“ = sechs andere Rezitatoren, acht andere Suren, nie zum Einstellen benutzt.

| | bisher gefunden | jetzt gefunden | falsch markiert bisher → jetzt |
|---|---|---|---|
| alt (8 Profis, 1/109/112–114) | 128 von 360 | **237 von 360** | 4 → 5 von 1.801 |
| neu | 170 von 288 | **235 von 288** | 20 → 21 von 2.138 |
| richtige Laien-Wörter | | | 45 von 1.100 (4,1 %) |

Die Grenzen `LIMIT` und `AGAINST` wurden zuletzt mit Blick auf alle diese Aufnahmen gewählt, auch „neu“ (vorher ohne `AGAINST`: 233 von 288, 21 falsch, Laien 56).
Die Zahlen sind für die Wahl der Grenzen also nicht mehr unabhängig; für die nächste Runde braucht es neue Aufnahmen.

## Echte Lernende (29.12.2026): deutlich schlechter als der Test mit eingesetzten Fehlern

| Aufnahmen | gefunden | zu Unrecht markiert |
|---|---|---|
| `obadx/qdat_bench` (Apache-2.0): 159 Lernende, 5:109, Fachleute haben die Laute aufgeschrieben | erst 7, mit Vokallänge **12 von 22** Wörtern mit echtem Fehler | 51, jetzt 53 von 1.226 richtigen Wörtern (4,3 %) |
| `RetaSy` „in_correct“/„correct“, überwiegend von Laien bewertet (Übereinstimmung laut Karte 0,63) | in 118, jetzt 127 von 318 Clips etwas markiert (40 %) | in 40, jetzt 44 von 304 Clips (14 %) |

**Warum:** Gesucht wird nur nach einer festen Liste (anderer Vokal, ähnlicher Buchstabe). Echte Lernende verkürzen oder verlängern Vokale (qālu statt qālū, ʿilmā statt
ʿilma), lassen Buchstaben weg oder sagen ganz andere. Die Aussprache-Modelle schreiben vieles davon richtig hin.

**Versuch „irgendein anderer Laut“** (`any-sound.py`, noch nicht in der App), beide Modelle müssen zustimmen, zusätzlich zu heute:
- langer Vokal zu kurz und kurzer zu lang: Fachleute-Satz 7 → 11 von 22, falsch 51 → 54 von 1.226, Clips 37 → 41 %, falsche Clips 3,3 → 6,2 %. Lohnt sich am ehesten.
- fehlende und beliebige andere Buchstaben: Clips 44 %, aber falsche Clips 10,5 %. So noch nicht brauchbar.
- Alle Laut-Werte zusammen gelernt (nach Personen getrennt): AUC 0,74. Ohne Training der Modelle ist hier Schluss.

Systematisch zu Unrecht markiert: ghuyūb wie ghiyūb (19 von 51), ʿilma wie ʿalma (13 von 51).

**Lizenz:** RetaSy steht jetzt unter CC BY 4.0 (laut Karte auch kommerziell; Nennung der Autoren Pflicht). 6.828 Aufnahmen von 1.287 Lernenden, davon 1.166 bewertet:
damit ist Nachtrainieren mit echten Lernenden erlaubt. Kein YouTube: Nutzungsbedingungen, keine Einwilligung der Sprecher, keine Angaben zum Fehler.

**Vokallänge ist seit 29.12. in der App** (`short`/`long` in `ears.ts`, `LENGTH_SURE`): 22 echte Fehler sind wenig, die Grenze wurde an ihnen gewählt; Profis (605 Wörter) bleiben bei 1 Fehlalarm.

**Korrektur:** Zuerst stand hier „10 von 304“ falsch markierte Clips. Diese Messung lief noch ohne die endgültigen Gewichte, richtig sind 40. Die AUC-Werte und die
Prozente unter „Versuch“ für richtig bewertete Clips beruhen auf demselben Fehler und sind zu günstig.

## Kleines Muaalem als drittes Aussprache-Modell (29.12.2026): erste Fassung

Vorab, nur an den Modellen gerechnet (Gewichte gelernt, nach Personen getrennt): 19–20 von 25 Fehlern bei rund 60 von 1.239 falsch. Das war Grund genug zum Einbauen.
Danach dieselben 444 Aufnahmen durch die ganze Kette, alte Fassung gegen neue:

| Fassung | Fachleute: gefunden | Fachleute: falsch | RetaSy „falsch“ | RetaSy „richtig“ | Profis eingesetzt | Profis falsch |
|---|---|---|---|---|---|---|
| online (f2a37e8, 226 MB) | 12/22 | 53/1.226 | 42/104 | 16/115 | 71/90 | 5/656 |
| neu, überall −0,5 | 18/22 | 63/1.226 | 42/104 | 28/115 | 71/90 | 9/656 |
| neu, Wortende vor Pause strenger (steht im Code) | 14/22 | 41/1.226 | 41/104 | 24/115 | 71/90 | 3/656 |

Gepaart: Bei den Fachleuten kommen 3 Fehler dazu, 1 geht verloren; der Rückgang der Fehlalarme ist nicht gesichert (95 %: −25 bis +1). Bei RetaSy „richtig“ werden
10 Clips neu markiert und nur 2 nicht mehr. **Kein klarer Gewinn, deshalb nicht veröffentlicht.** Mehr finden geht nur gegen mehr Fehlalarme.

Achtung: Die Grenzen (`LIMIT`, `LIMIT_AT_END`, `LETTER_LIMIT_AT_END`) wurden an genau diesen Aufnahmen ausgesucht (über 50 Einstellungen verglichen), die neuen Zeilen sind also
eher zu günstig. 22 echte Fehler reichen nicht, um weiter an Grenzen zu drehen. Es braucht mehr geprüfte Aufnahmen oder nachtrainierte Modelle.
Werkzeuge: `learn-weights.py`, `compare-versions.py`.

## Veröffentlicht am 29.12.2026 abends: vier Modelle, strengere Buchstaben, lange Vokale (373fee1)

807 Aufnahmen, deren Sprecher in keinem Training vorkommen (`crc32(reciter_id) % 2 == 1`; in der alten Prüfliste stammten 64 von 240 Clips aus der Trainingshälfte), gepaart:

| | vorher online (f2a37e8) | jetzt | Unterschied, 95 % |
|---|---|---|---|
| Fachleute: Fehler gefunden | 12/22 | 14/22 | −2 bis +6 |
| Fachleute: zu Unrecht | 53/1.226 | 36/1.226 | −30 bis −5 |
| RetaSy „falsch“ markiert | 106/267 | 100/267 | −17 bis +5 |
| RetaSy „richtig“ markiert | 37/280 | 43/280 | −5 bis +21 |
| Profis eingesetzt gefunden | 71/90 | 69/90 | −8 bis +4 |
| Profis zu Unrecht | 5/656 | 2/656 | −7 bis 0 |
| anderer langer Vokal eingesetzt (4 fremde Rezitatoren) | 34/82 | 60/82 | |

Der Gewinn liegt bei den Fehlalarmen und bei langen Vokalen, sonst etwa gleichauf. `LETTER_LIMIT` (0,5) und die Regel für lange Vokale wurden an diesen Aufnahmen gewählt, die Zahlen sind
also eher etwas zu günstig. Dritter Beleg ist nur eine einzelne echte Aufnahme (jēʾa statt jāʾa).

## Neue Prüfdaten (30.12.2026): bisher zu gut gemessen

- `sobolev210/quran-recitation-errors` (MIT): 172 geprüfte Hafs-Verse von 31 Lernenden, Prüfer haben 53 Wörter beanstandet, meist einzelne Buchstaben (ḥ, ṣ, q, ʿayn).
  Herkunft und Einwilligung stehen nicht dabei, deshalb nur zum Messen.
- `nurlingo/quran-recitation-events` (CC BY 4.0, zwei Sprecher haben zugestimmt): 162 Aufnahmen, 55 ausgelassene und 146 vertauschte Stellen. Beschriftet nach einer
  Mitschrift, nicht nach dem Ton.

An den feinen Buchstaben-Fehlern findet die jetzige Fassung nur 3 von 35, ausgelassene Stellen dagegen 14 von 15. 14 von 22 oben gilt für einen einzigen Vers.
Werkzeuge und alle Zahlen: `../learner-test/`. Niemals damit trainieren und damit messen zugleich.

## Großes Muaalem v3.2 an echten Lernenden (29.12.2026): bringt nichts

Export int4 (427 MB, NZ2026); der einzige gefundene int8-Export hat 876 MB. 159 Lernende (qdat_bench), Modelle allein:

| | groß | klein |
|---|---|---|
| Laut-Fehlerrate (ohne Längen) | 5,9 % (2,5 %) | 5,6 % (2,2 %) |
| Clips mit Fehler erkannt | 23/23 | 23/23 |
| richtige Clips zu Unrecht markiert | 37/136 | 31/136 |
| 10 s Ton, 2 Kerne am PC | 5,0–6,4 s | 0,22–0,26 s |

Als viertes Modell dazu, gelernt und nach Personen getrennt: bei 3/4/5 % falsch 14,1/17,6/20,0 statt 14,5/17,5/20,3 von 25 Fehlern, also kein Unterschied. Nicht in die App,
vorerst auch nicht als Lehrer. Grenzen: nur 25 Fehler aus einem Vers; volle Genauigkeit an Lernenden nicht getestet.

## Typische Fehler (31.12.2026): kufwan, as-samad, aḍ-ḍāllīn

Anlass: Ayman nannte „kufuan statt kufuwan“ als häufigen Fehler. Dazu zwei neue Quellen:

- `azizbekphd/ikhlas_recitations` (MIT, nach „Surah Al-Ikhlas of the Holy Qur'an Error Detection Dataset“, Mendeley, 10.17632/sxtmmr6mvk.1): 1.503 Verse von 384 Leuten, von
  Fachleuten Laut für Laut beschriftet. In 112:4 lesen rund 140 von 364 **kufwan**. Achtung: Tajweed-v2 hat diesen Satz laut Karte im Training gehört; bei den anderen ist es nicht geprüft.
- Alle zuordenbaren RetaSy-Aufnahmen (4.776 statt bisher 1.166), meist ohne Bewertung: zeigt, welche Abweichungen oft vorkommen (ṣ wie s, ḍ wie t/d, th wie s, ʿayn wie Hamza, gh wie kh/q).
  Dieselben Fehler nennt das Heft „Hidāyat al-albāb ilā itqān Fātiḥat al-kitāb“ (M. R. al-Schaubaki, saaid.org/book/22/17086.pdf).

**Ursache:** Tilawa stimmt fast immer für das richtige Wort und überstimmte die beiden anderen. In 112:2 (ṣ) liegt der Median von Muaalem bei bestätigt richtigen Lesern bei −14, bei
Lernenden bei +8,5; die App meldete 16 %. Tilawa allgemein leichter zu gewichten brachte aber auch unplausible Hinweise. Deshalb gilt die mutigere Regel (`typical.ts`) nur für bekannte
Verwechslungen in der Richtung, in die Lernende sie machen, und für einzelne Stellen (112:3, 112:4). Immer nur ein Hinweis, nie rot.

Eingestellt an Sprechern mit ungerader Nummer und der einen Hälfte von RetaSy, geprüft an der anderen Hälfte:

| Prüf-Hälfte | vorher | jetzt |
|---|---|---|
| kufwan gefunden | 15/66 | **54/66** |
| yalad statt yalid gefunden | 1/4 | 2/4 |
| bestätigt richtig gelesene Wörter in Al-Ikhlas zu Unrecht markiert | 5/614 | 7/614 |
| geprüfte Buchstabenfehler (sobolev) gefunden / zu Unrecht | 3/35, 39/728 | 5/35, 42/728 |
| RetaSy „falsch“, Aufnahme markiert | 101/270 | 121/270 |
| RetaSy „richtig“ (von Laien bewertet), Aufnahme markiert | 43/283 | 55/283 |

Gegenprobe an Aufnahmen, die in keiner Einstellung vorkamen (`greentechapps/user_recited_verses_full`, CC BY 4.0, echte Nutzer, 557 Verse aus 72 Suren, 2.167 Wörter): 3 neue blaue
Hinweise (111 → 114), rot unverändert 49. Der App-Code selbst (nicht nur die Rechnung) liefert an 112:4 dieselben 54 von 66.

Nicht ganz unabhängig: Nach einem ersten Blick auf die Prüf-Hälfte wurde die Regel auf typische Fehler eingeschränkt. 8 Profis (904 Wörter) und die Aufnahmen der Tester (73 Wörter) bekommen
keine neue Markierung. Bei aḍ-ḍāllīn werden nun rund 7 von 10 Laien-Aufnahmen markiert (34 von 49, vorher 4); alle 8 Profis liegen dort klar auf der richtigen Seite, das spricht für echte Fehler.

**wa-ḍ-ḍuḥā (93:1)**, Aymans Frage vom 31.12.: ḍḍu bei 8 Profis durch ẓẓu, dhdhu oder ddu desselben Rezitators ersetzt: 24 von 24 gemeldet, die Originale 8 von 8 grün. Gegenprobe mit
fremdem Rezitator: richtiges ḍ bleibt 16 von 16 grün, ẓ wird 8 von 8 gemeldet. Das ging schon vor der neuen Regel. Deutliche Profi-Laute, bei Lernenden mit halb richtigem ḍ ist es ungemessen.

**Am iPhone bestätigt (Ayman, 31.12.):** Fatiha 29/29 (aḍ-ḍāllīn grün), Ikhlas 15/15, absichtliches kufwan gefunden.

**Geht nicht:** fehlende Verdopplung (iyāka statt iyyāka). In sechs Aufnahmen gezielt gekürzt, Muaalem und Tajweed-v2 hören keinen Unterschied (Trennschärfe rund 0,5).

**Korrektur zu „Wort vertauscht 28 von 87“** (nurlingo): An den ersten 28 Stellen nachgerechnet. Wo die App grün blieb und das angeblich gesagte Wort im Koran vorkommt, sprechen alle drei Modelle klar
für das richtige Wort. Diese Etiketten sind dort also wohl falsch, die Zahl sagt wenig über die App.

## Training

`train/train.py`: Tajweed-v2 lernt mit zerschnittenen, falsch zusammengesetzten Rezitationen und echten Lernenden (RetaSy), damit es schreibt, was zu hören ist.
Prüfstimmen bleiben draußen (6 Rezitatoren, die Hälfte der RetaSy-Sprecher, qdat_bench). Probelauf mit `KLEIN=1` lief am 29.12. in der heutigen Fassung am Rechner durch (ohne Grafikkarte); der Teil mit den Lernenden danach einzeln mit 100 echten Aufnahmen. Lehrer ist jetzt das kleine Muaalem, einzeln geprüft: 5,6 % Laut-Fehler an qdat_bench wie im Modellvergleich. Läuft auf Kaggle (30 h GPU je Woche);
siehe `STATUS.md`. Das Ergebnis steht unter QML 1.1 (Lehrer Muaalem).

**Übungsfehler geprüft (29.12.):** Das Modell meldet einen Konsonanten erst gegen sein Ende. Beim ersten Schnitt blieb der alte Buchstabe deshalb hörbar, obwohl der Text
schon den neuen nannte: Nach dem kleinen Muaalem klangen nur 5–8 % der Buchstaben-Fehler wie beschriftet. Mit angepasstem Schnitt: Buchstabe fehlt 66 %, anderer Buchstabe 70 %,
anderer Vokal 64 %, anderer langer Vokal 70 %, Wort fehlt oder vertauscht 94–100 %, Vokal zu lang nur 44 % (je 50 Proben; der Lehrer kennt den Koran selbst und neigt zum Original).

## Modellsuche

Sieben Modelle am alten Test verglichen (eigene Bewertung, nur untereinander vergleichbar): Tajweed-v2 und Tilawa v6 fanden am meisten, das kleine Muaalem und
align-v2 brachten danach nichts mehr, zwei Modelle mit 2,4 GB (Muaalem v3.2, Haitam03) waren schlechter. 28 der 360 Fehler überhört jedes Modell; 5 bis 19
davon sind wahrscheinlich schlecht geschnitten. Helles gegen dunkles a (tafkhim) erkennt Tajweed-v2 nicht zuverlässig (36 % bei 5 % Fehlalarm).

## Vorbehalte

- Eingesetzte Fehler sind keine echten Fehler. Echte Laien-Fehler fehlen weiter.
- Alle Modelle haben die Profis im Training gehört, Tajweed-v2 auch die Laien-Quelle (RetaSy): Fehlalarme bei Laien sind eher zu gut gemessen.
- 112:3 in Aymans Aufnahme: „yulid“ hören alle drei. „yūlid“ hört nur das Buchstaben-Modell, die anderen beiden hören „yūlad“; ungeklärt, was gesagt wurde.
- Auf keinem Handy gemessen. Tilawa liefert je nach Zahl der Kerne leicht andere Werte.

## Werkzeuge

`make-phonemes.py` (Lautschrift), `splice.mjs` (Fehler einsetzen), `measure.mjs` (ganze Kette messen), `fit-weights.py` (Gewichte), `train/to-onnx.py` (Trainingsergebnis ins App-Format). Pfade darin anpassen.
Die umgewandelten Modelle samt Lizenzen: huggingface.co/KoranApp/koran-app-models.

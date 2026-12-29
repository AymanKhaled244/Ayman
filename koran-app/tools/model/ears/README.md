# Zwei Aussprache-Modelle hören mit (29.12.2026)

Ziel: kleine Lautfehler finden, die das Buchstaben-Modell aus dem Gedächtnis „verbessert“.

| Modell | Größe | Lizenz | Quelle |
|---|---|---|---|
| Tilawa v6 (stream) | 25 MB int8 | MIT | `Abdelkareem/tilawa-v6-litert` |
| Tajweed-v2 | 23 MB int8 | Apache-2.0 laut Karte, aber von Muaalem v3_2 abgeleitet (QML 1.1: keine Werbung) | `Hisnlabs/tajweed-v2` |

Ablauf: Das Buchstaben-Modell findet die Wörter wie bisher. Danach hören Tilawa und Tajweed-v2 die ganze Aufnahme einmal. `ears.ts` rechnet je
möglichem Fehler, um wie viel besser der falsche Laut passt; `verdict.ts` addiert die drei Meinungen gewichtet. Über `LIMIT` gibt es einen Hinweis.
Verschluckte Vokale zählen nur, wenn beide Aussprache-Modelle deutlich dafür sind, und widersprechen darf keines klar (`AGAINST`).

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

`make-phonemes.py` (Lautschrift), `splice.mjs` (Fehler einsetzen), `measure.mjs` (ganze Kette messen), `fit-weights.py` (Gewichte). Pfade darin anpassen.
Die umgewandelten Modelle samt Lizenzen: huggingface.co/KoranApp/koran-app-models.

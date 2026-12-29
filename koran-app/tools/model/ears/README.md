# Zwei Aussprache-Modelle hören mit (29.12.2026, in Arbeit)

Ziel: kleine Lautfehler finden, die das Buchstaben-Modell aus dem Gedächtnis „verbessert“.

| Modell | Größe | Lizenz | Quelle |
|---|---|---|---|
| Tilawa v6 (stream) | 25 MB int8 | MIT | `Abdelkareem/tilawa-v6-litert` |
| Tajweed-v2 | 23 MB int8 | Apache-2.0 laut Karte, aber von Muaalem v3_2 abgeleitet (QML 1.1: keine Werbung) | `Hisnlabs/tajweed-v2` |

Test: Lautfehler, aus Silben desselben Rezitators eingesetzt; sauber, 1,5-fach, Handy-Klang. „Neu“ = sechs andere Rezitatoren und acht andere
Suren, nicht zum Einstellen benutzt (174 Fehler, 1.281 richtige Wörter). Grenze jeweils so, dass 10 % der Wörter von 61 richtig gelesenen
Laien-Clips markiert werden.

| Zusammen | alter Test (360) | neu (174) | falsch, Profis neu |
|---|---|---|---|
| nur Buchstaben-Modell | 141 | 113 | 11 |
| + Muaalem klein (120 MB) + beide | 281 | 156 | 7 |
| **+ Tilawa + Tajweed-v2** | **282** | **157** | **7** |
| + Tilawa allein | 248 | 153 | 6 |

Das große Muaalem v3_2 (2,4 GB) war auf dem alten Test nicht besser als die kleinen Modelle.

**Vorbehalte:** Fehler sind geschnitten, nicht echt. Die Laien-Clips (RetaSy) gehören laut Karte zu den Trainingsdaten von Tajweed-v2, die Profis
zu denen aller Modelle. Fehlalarme bei Laien sind also eher zu gut gemessen; Prüfung mit neuen Laien-Aufnahmen steht aus.

Code: `src/recitation/acoustic/ctc.ts`, `ears.ts` (gleiche Werte wie die Python-Fassung), Lautschrift `src/quran/data/phonemes.json`
(`make-phonemes.py`). Noch nicht mit der App verbunden.

# Test mit echten Lernenden (30.12.2026)

Zwei frei lizenzierte Datensätze, nur zum Messen, nie zum Trainieren, Ton nie ins Repo:

| Datensatz | Was | Lizenz |
|---|---|---|
| [`sobolev210/quran-recitation-errors`](https://huggingface.co/datasets/sobolev210/quran-recitation-errors) | 172 geprüfte Hafs-Verse, 31 Lernende, beanstandete Wörter markiert | MIT, Herkunft und Einwilligung nicht beschrieben |
| [`nurlingo/quran-recitation-events`](https://huggingface.co/datasets/nurlingo/quran-recitation-events) | 162 Aufnahmen, 2 Sprecher mit Einwilligung, ausgelassene und vertauschte Stellen | CC BY 4.0 |

## Ergebnis (Stand 87563c5)

| | gefunden | zu Unrecht |
|---|---|---|
| Stelle ausgelassen (nurlingo, 131 Aufnahmen bis 2,5 min, 129 min) | **14 von 15** (weitere 14 „Auslassungen“ sind nur das Ende der Aufnahme) | 29 von 4.399 Wörtern rot oder „ausgelassen“ (0,7 %) |
| Wort vertauscht (nurlingo) | 28 von 87 | siehe oben |
| einzelner Buchstabe (sobolev210, „Letters“) | **3 von 35** | 39 von 728 Wörtern, auch blaue Hinweise (5,4 %) |
| Tadschwid (sobolev210) | 2 von 11 | prüft die App nicht |

- „Vertauscht“ ist zu streng gezählt: Die Etiketten stammen aus einer automatischen Mitschrift, nicht vom Ton. Viele der übersehenen Stellen sind eher Fehler der Mitschrift
  (al-baqara statt al-baqar, „kāf hā yā …“ ausgeschrieben). Wie viele, wurde nicht nachgehört.
- nurlingo wurde ohne die Aussprache-Modelle gemessen, es sind nur zwei Stimmen.
- Nachtrainiertes Tajweed-v2 (Kaggle, 29.12.) an den Buchstaben: 2 von 35, gemischt mit dem Ausgangsmodell 4 von 35, bei 41 statt 39 Fehlalarmen. Zwei weitere Läufe mit kleinerer Lernrate und mehr Lernenden: je 3 von 35 bei 41 und 42 Fehlalarmen. Kein Gewinn, nichts eingebaut, keine weiteren Läufe dieser Art.

## Werkzeuge

`letters-prepare.py` / `omissions-prepare.py` laden und ordnen zu, `run.mjs` lässt die ganze App-Kette laufen, `letters-evaluate.py` / `omissions-evaluate.py` zählen.
Pfade darin zeigen auf den damaligen Arbeitsordner und müssen angepasst werden.

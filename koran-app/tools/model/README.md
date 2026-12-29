# tools/model – Spracherkennung: Entscheidung und Messwerkzeuge

Hauptmodell der App (dazu kommen Aussprache-Modelle, siehe [`ears/`](ears/README.md)): `mrmuminov/quran-fastconformer-ctc-ar` (ONNX int8, 174 MB, CC BY 4.0). Es liefert je 40 ms Ton
die Wahrscheinlichkeit jedes Buchstabens; `src/recitation/acoustic` prüft damit den **erwarteten** Vers direkt am Ton.

- [`acoustic-test/`](acoustic-test/README.md): Messung mit Laien- und Profi-Stimmen, Messwerte, Vorbehalte, Test aus einer Aufnahme
- [`error-test/`](error-test/README.md): Clips mit genau einem echten Fehler im Ton

## Warum Whisper ersetzt wurde (21.–22.12.2026)

Bis zum 22.12.2026 schrieb Whisper frei mit, danach wurde der Text verglichen. Jede unsaubere Mitschrift wurde so zum
„Fehler“. Von 12 Whisper-Modellen waren diese zwei am besten (112 Clips von Profis, Wortfehler tolerant gezählt):

| | Whisper Turbo (574 MB) | Whisper Small (264 MB) | heutiges Modell (174 MB) |
|---|---|---|---|
| Wortfehler auf Profi-Clips | 1,0 % | 2,3 % | nicht vergleichbar (schreibt nicht mit) |
| Laien: richtige Wörter rot | 24 % (nur 51 Wörter) | 12,0 % | **1,0 %** |
| Profis am Stück (1695 Wörter): richtige Wörter rot | – | 0,65 % | **0,06 %** |
| Echte Fehler bemerkt (113 Clips) | 105 | 109 | 104 |
| davon ähnliche Wörter (29) | 26 | 27 | 22 |

Der Preis: Ähnlich klingende Verwechslungen rutschen öfter durch. Den „zweiten Blick“ gegen kleine Fehler im Wort
beschreibt `acoustic-test/README.md`.

## Was nicht funktioniert hat (nicht nochmal versuchen)

- Modelle nur an Profis messen: Alle Koran-Modelle kennen die everyayah-Aufnahmen aus dem Training, die Werte sind zu gut.
- Whisper mit dem erwarteten Vers als Start-Prompt: 28,9 % statt 1,2 % Wortfehler, teils leere Ausgabe.
- Whisper mit Beam-Search 5: kein Gewinn, 12 % langsamer. q8 statt q5 beim Turbo: wortgleich, 300 MB größer.
- Whisper bei Stille oder Rauschen: erfindet immer etwas („ترجمة نانسي قنقر“, eine Schleife von 46 Wörtern). Deshalb prüft
  die App vor der Erkennung die Lautstärke.
- Whisper über 30-s-Fenster hinaus: 3–4× langsamer und ungenauer. Daher stammt das Stückeln an der leisesten Stelle (`planChunks`).
- Allgemeine Modelle ohne Koran-Training (openai turbo): ähnliche Fehlerrate, aber echte Lautfehler (نفتعين statt نستعين).

Rohdaten, Tabellen und Umwandlungs-Skripte: Git-Geschichte, Stand `617c429` (`git show 617c429:koran-app/tools/model/REPORT.md`).

# Gedruckter Madina-Mushaf

`build.py` baut `src/quran/data/mushaf.json` (Text und Zeilen) und `pages.json` (Seitenanfänge). Nur nötig, wenn eine Quelle sich ändert.

| Quelle | Wofür |
|---|---|
| König-Fahd-Komplex, `quran-data-hafs-smart-devices-0.8.zip` (<https://qurancomplex.gov.sa/techquran/dev/>, SHA-256 `E0DB8D3C…75A05FFE`) | Schrift, Text, Seiten, erste und letzte Zeile jedes Verses |
| König-Fahd-Komplex, `quran-data-hafs-3.0.zip` (`kfgqpc_hafs_v30.json`) | Gegenprobe: derselbe Text lesbar (Unicode) |
| Quran.ws, <https://text.quran.ws/files/mushaf/hafs.json> (CC BY 4.0) | mit welchem Wort jede Zeile beginnt |

Das Skript bricht ab, wenn
- beide Ausgaben des Komplexes sich bei Seite, Zeile oder Wortzahl widersprechen,
- ein gedrucktes Wort für zwei verschiedene Wörter steht (21.269 Wörter geprüft),
- die Zeilenanfänge nicht zu `line_start`/`line_end` des Komplexes passen (alle 6.236 Verse),
- ein Zeichen in der Schrift fehlt oder die Schriftdatei verändert ist.

`src/quran/__tests__/mushaf.test.ts` prüft zusätzlich gegen unseren Tanzil-Text: Jedes Wort steht genau einmal auf genau einer Zeile.

## Gut zu wissen
- **Nicht die Unicode-Schrift (`kfgqpc_hafs_v30.ttf`) nehmen:** In WebKit (Safari) fehlen damit Vokalzeichen und Wörter sitzen auf verschiedenen Höhen.
- Der Komplex unterscheidet in 5 Versen das Pausenzeichen zwischen der Ausgabe von 2022 (hier benutzt) und 2026: 2:61, 4:141, 6:128, 9:39, 10:23. Buchstaben und Vokale sind gleich.
- In 12:11, 41:47 und 41:51 setzt der Komplex zwei Wörter ohne Leerzeichen; `SPLIT` trennt sie, damit Punkte und Verdecken je Wort stimmen.
- 25 Seiten beginnen ein bis sieben Verse anders als in der älteren Ausgabe bei Tanzil (121–123, 145, 532–534 und einzelne ab 565).

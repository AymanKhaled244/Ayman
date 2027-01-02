# Gestaltung „Papier und Grün“

Seit 31.12.2026. Ayman fand Safran und Schwarz („Rote Punkte“, 30.12.) hässlich und wollte wieder Grün und Beige, dazu ganz wenig Marine oder Rot. Von drei gezeigten Varianten hat er diese gewählt. **Kein Gelb, kein Schwarz.**

## Idee

Beiges Papier, tiefes Grün für Schrift und Knöpfe, wie ein gut gemachtes Buch. In den ältesten Koran-Handschriften setzten Lehrer farbige Punkte an den Text, damit man richtig rezitiert. Das tut die App auch: **Die Rückmeldung ist ein farbiger Punkt unter dem Wort.**

## Farben

| Rolle | Hell | Nacht |
|---|---|---|
| Seite | `#F6F0E3` | `#131B16` |
| Kopf und Leiste unten | `#E6DAC0` | `#1C2A22` |
| Grün: Suren-Namen, Hauptknopf, Auswahl | `#24483A` | Beige `#E4D5B2` |
| Salbei: zweite Knöpfe, klingendes Wort | `#CFDBC5` | `#2B4336` |
| Text | `#1E2A24` | `#EDE5D3` |
| Zweittext | `#565C4F` | `#A9B2A2` |
| Linie | `#D2C5A7` | `#304036` |
| richtig | `#2A6644` | `#8CCBA1` |
| falsch, Aufnahme (einziges Rot) | `#A83024` | `#F28C7D` |
| Aussprache prüfen (einziges Marineblau) | `#24406E` | `#AEC2EE` |
| ausgelassen | `#775013` | `#DFB56D` |

Rot, Marine und Ocker kommen nur als Rückmeldung vor (Rot auch am Aufnahme-Knopf), nie als Schmuck. Alle Texte haben mindestens 4,5 : 1, auch auf dem dunkleren Beige.

## Zeichen am Wort

Form und Farbe zusammen, damit es auch ohne Farbsehen geht: richtig = kleiner voller Punkt, falsch = volle Raute, Aussprache prüfen = offene Raute, ausgelassen = leerer Ring, nicht sicher = Strich.
Im Ergebnis steht dieselbe Reihe noch einmal, ein Zeichen je Wort, in Leserichtung.

## Schriften

- Mushaf-Seite: KFGQPC Hafs Smart, die Schrift des gedruckten Madina-Mushaf, unverändert. Große Schrift und einzelne Verse: Amiri Quran.
- Suren-Namen groß: Amiri Bold, dieselbe Hand wie der Koran-Text.
- Alles Lateinische: Albert Sans 400 und 600.

## Regeln

- Flächen statt Karten. Keine Schatten, keine Verläufe, keine Kacheln um Symbole, keine Pillen. Ecken 14 an Knöpfen, 11 im Umschalter.
- Hauptknopf grün, Text links, Symbol rechts. Weitere Aktionen als Zeile mit feiner Linie.
- Keine Dachzeilen über Überschriften, keine Emojis, keine Zierornamente am Koran-Text.
- Tippflächen mindestens 48. Bewegung nur, wenn sie etwas zeigt (Pegel, Rechnen).

## In der App

- Farben und Schriften nur aus `src/theme/tokens.ts`; die Testseite hat dieselben Werte oben in `tools/test-space/public/style.css`.
- Mushaf-Seite: `MushafPage`. 15 Zeilen mit genau den Wörtern des gedruckten Madina-Mushaf (Vorlage: Aymans Screenshot), jede Zeile füllt die ganze Breite. Die Schrift richtet sich nach der Breite, nicht nach der Höhe; kürzere Zeilen dürfen bis 18 % größer sein, damit die Abstände gleich bleiben. In der Mitte steht nur das kurze Ende einer Sure. Ab Schriftgröße über 1,0 bricht die Seite frei um und lässt sich scrollen (`MushafFlow`). Der gewählte Vers ist in `highlight` getönt, das klingende Wort in `accentSoft`.
- Leiste unter der Seite: 56 hoch, fünf Plätze mit Symbol und kleinem Wort (`BarAction`): Anhören, Verdecken, Aufnahme (rot, Mitte), Rezitator, Ausblenden. Ausgeblendet bleiben Sure und Juz klein oben und die Seitenzahl unten; ein Tipp darauf holt die Leiste zurück.
- Beim Rezitieren oder Anhören gehen Kopf und Leiste weg, es bleibt eine schmale Zeile mit Stopp oder Player. Die Tönung des gewählten Verses liegt hinter allen Zeilen, sonst schneidet sie Buchstaben der Nachbarzeile an.
- Ergebnis zuerst eingeklappt, damit die Punkte auf der Seite zu sehen bleiben.
- Zeichen am Wort: `WordDot`. In „Üben“ und „Auswendig“ steht jedes Wort für sich (`VerseText` mit `dots`), der Platz für den Punkt ist von Anfang an da, damit beim Rezitieren nichts springt. Verdeckte Wörter sind Linien wie im Lückentext.
- App-Symbol: das ب, mit dem der Koran beginnt, grün auf Beige, sein Punkt in Rot. Neu erzeugen mit `node tools/icon/build.mjs`.
- Nach der Aufnahme: `ReviewSheet`, nur die Fehler zum Nachhören und „Fertig“. Keine Punkte, keine Zählung, keine Vorschläge, wo es weitergeht.

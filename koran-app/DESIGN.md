# Gestaltung „Rote Punkte“

Seit 30.12.2026, ersetzt „Morgenlicht“. Anlass: Ayman wollte es komplett neu, ästhetisch und ohne KI-Look.

## Idee

In den ältesten Koran-Handschriften stand der Text in schwarzer Tinte, und Lehrer setzten farbige Punkte daran, damit man richtig rezitiert. Genau das tut diese App. Darum:
**Der Koran-Text bleibt schwarz, die Rückmeldung ist ein farbiger Punkt am Wort.** Der Aufnahme-Knopf ist der rote Punkt.

## Farben

| Rolle | Hell | Nacht |
|---|---|---|
| Seite | `#FFFFFF` | `#15120E` |
| Tinte (Text, Hauptknopf, Aufnahme-Leiste) | `#17130F` | `#F3EDE2` |
| Safran (die einzige große Farbfläche: Kopf) | `#F5BC24` | als Schrift und Zeichen auf dunklem Kopf |
| Zweittext | `#5F574D` | `#B3AA9C` |
| Linie | `#E4DFD7` | `#3A342C` |
| richtig | `#0E7347` | `#6FCF9B` |
| falsch, Aufnahme | `#CC2D1A` | `#FF7A66` |
| Aussprache prüfen | `#2747B5` | `#9DB4FF` |
| ausgelassen | `#8A5600` | `#E9B44C` |

Grün, Rot, Blau und Ocker kommen nur als Rückmeldung vor, nie als Schmuck. Alle Texte haben mindestens 4,5 : 1.

## Zeichen am Wort

Form und Farbe zusammen, damit es auch ohne Farbsehen geht: richtig = kleiner voller Punkt, falsch = volle Raute, Aussprache prüfen = offene Raute, ausgelassen = leerer Ring, nicht sicher = Strich.
Die Raute ist der Punkt der Rohrfeder. Im Ergebnis steht dieselbe Reihe noch einmal, ein Zeichen je Wort, in Leserichtung.

## Schriften

- Koran: Amiri Quran, sonst nichts.
- Arabische Suren-Namen groß: Reem Kufi 600 (an die frühe kufische Schrift angelehnt). Nie für Fließtext, dafür Amiri Quran.
- Alles Lateinische: Atkinson Hyperlegible Next 400 und 700, vom Braille Institute für gute Lesbarkeit entworfen, auch für Ältere.

## Regeln

- Flächen statt Karten. Keine Schatten, keine Verläufe, keine runden Kacheln um Symbole, keine Pillen. Ecken höchstens 6.
- Hauptknopf schwarz, Text links, Symbol rechts. Weitere Aktionen als Zeile mit feiner Linie.
- Keine Dachzeilen über Überschriften, keine Emojis, keine Zierornamente am Koran-Text.
- Tippflächen mindestens 48. Bewegung nur, wenn sie etwas zeigt (Pegel, Rechnen).

## In der App

- Farben und Schriften nur aus `src/theme/tokens.ts`. Die Leiste unten steht immer auf schwarzer Tinte (`InkTheme`), auch bei heller Darstellung.
- Zeichen am Wort: `WordDot`. In „Üben“ und „Auswendig“ steht jedes Wort für sich (`VerseText` mit `dots`), der Platz für den Punkt ist von Anfang an da, damit beim Rezitieren nichts springt. Verdeckte Wörter sind Linien wie im Lückentext.
- App-Symbol: das ب, mit dem der Koran beginnt, sein Punkt in Rot. Neu erzeugen mit `node tools/icon/build.mjs`.

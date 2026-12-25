# Design

## Welt
Ein Abend in der Moschee: petrolfarbener Himmel, darauf ein Kielbogen, geformt wie die Kuppel im Logo. Der Bogen ist der Fastentag: links Fajr, rechts Iftar, der helle Teil ist die Zeit zum Eintragen, die Sonne steht auf jetzt. Nachts sitzt eine Mondsichel auf der Spitze, wie auf der Kuppel im Logo. Derselbe Bogen rahmt das Logo beim ersten Besuch und zeigt jeden Platz.

## Farben (src/styles/base.css)
Die Werte stammen von der Vereinsseite vereinderzukunft.de: Petrol `--night` #082d2b, Türkis `--dome` #2fc3b5, Knopfgrün `--act` #0f726d, cremeweißes Papier `--bg` #fbfaf4, der Kopf-Verlauf `--sky`. Gold (`--need`, `--free`, `--lamp`) ist die einzige warme Farbe und heißt: hier fehlt jemand. Rot (`--bad`) nur für Fehler und Löschen. Die dunkle Ansicht schaltet sich ab Maghrib ein.

## Schrift
- Überschriften: Reem Kufi. Die Kufi-Form nimmt die Schriftbänder im Logo auf. Wortabstand leicht erhöht.
- Alles andere: Atkinson Hyperlegible Next, entwickelt für Menschen mit Sehschwäche. Grundgröße 18 px, nichts unter 16 px.

## Bausteine
- **Arkade:** ein Torbogen je Platz, Wand an Wand. Besetzte tragen den Anfangsbuchstaben, freie leuchten in Gold, der dunkle bist du. Daneben steht dasselbe als Text. Helfer und Orga-Team sehen dieselbe Arkade (`src/helper/niches.css`).
- **Zeilen:** Aufgaben liegen als Zeilen auf einem weißen Blatt mit weichen Ecken, getrennt durch feine Linien. Ein Blatt pro Liste, keine Karte pro Aufgabe. Am Computer wird daraus ein Dienstplan mit Spalten: was und wann, wer, Knopf.
- **Nichts doppelt:** Schließen alle Aufgaben zur selben Zeit, steht die Zeit nur im Kopf. Im Admin-Bereich steht die Zeit zum Eintragen einmal über der Liste. Warnsymbole nur in Meldungen, nie an jeder Zeile.
- **Muster:** Achtsterne und Kreuze, nur im Kopf, sehr schwach.
- **Sheet:** Dialog, am Handy unten angedockt. Nur wenn eine Entscheidung ansteht.
- Knöpfe rund wie auf der Vereinsseite, mindestens 48 px hoch. Status immer mit Symbol und Text.

## Bewegung
Ein Auftritt: Der Bogen zeichnet sich beim Öffnen. Sonst nur Zustandswechsel, 140 bis 400 ms, Knöpfe geben beim Drücken nach. `prefers-reduced-motion` schaltet alles ab.

## Logo
`logos/logo-rund.png`, rund freigestellt, unverzerrt, unverändert in der Farbe, auch in der dunklen Ansicht.

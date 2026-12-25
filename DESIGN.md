# Design

## Welt
Ein Abend in der Moschee: petrolfarbener Himmel, darauf ein Spitzbogen aus feiner Linie. Der Bogen ist der Fastentag: links Fajr, rechts Iftar, der helle Teil ist die Zeit zum Eintragen, die Sonne steht auf jetzt. Nachts sitzt eine Mondsichel auf der Spitze, wie auf der Kuppel im Logo.

## Farben (src/styles/base.css)
Alle Töne stammen aus dem Logo: Petrol `--night`, Türkis `--dome`, Grün `--act`. Bernstein (`--need`) ist die einzige warme Farbe und heißt: hier fehlt jemand. Rot (`--bad`) nur für Fehler und Löschen. Die dunkle Ansicht schaltet sich ab Maghrib ein.

## Schrift
- Überschriften: Reem Kufi. Die Kufi-Form nimmt die Schriftbänder im Logo auf. Wortabstand leicht erhöht.
- Alles andere: Atkinson Hyperlegible Next, entwickelt für Menschen mit Sehschwäche. Grundgröße 18 px, nichts unter 16 px.

## Bausteine
- **Nische:** ein Platz. Gefüllt heißt besetzt, leer heißt frei, ein Punkt heißt du. Daneben steht die Zahl als Text.
- **Blatt:** Aufgaben liegen als Zeilen mit Trennlinien auf einer Fläche, nicht als einzelne Karten.
- **Muster:** Mäander nach den Kufi-Bändern im Logo, nur im Kopf, sehr schwach.
- **Sheet:** Dialog, am Handy unten angedockt. Nur wenn eine Entscheidung ansteht.
- Knöpfe mindestens 48 px hoch. Status immer mit Symbol und Text.

## Bewegung
Nur Zustandswechsel, 180 bis 240 ms. `prefers-reduced-motion` schaltet alles ab.

## Logo
`logos/logo-rund.png`, rund freigestellt, unverzerrt, unverändert in der Farbe, auch in der dunklen Ansicht.

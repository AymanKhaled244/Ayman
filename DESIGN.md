# Design

## Welt
Ein Abend in der Moschee: petrolfarbener Himmel mit feinem Sternmuster, darunter helles Papier. Beim ersten Besuch steht das Logo in einem Kielbogen, geformt wie die Kuppel im Logo.

## Farben (src/styles/base.css)
Die Werte stammen von der Vereinsseite vereinderzukunft.de: Petrol `--night` #082d2b, Türkis `--dome` #2fc3b5, Knopfgrün `--act` #0f726d, cremeweißes Papier `--bg` #fbfaf4, der Kopf-Verlauf `--sky`. Gold (`--need`, `--free`, `--lamp`) ist die einzige warme Farbe und heißt: hier fehlt jemand. Rot (`--bad`) nur für Fehler und Löschen. Es gibt nur die helle Ansicht. Eine weitere Webseite kann die Farbwelt `beere` bekommen: dieselben Rollen, Petrol und Türkis werden zu Beere und Rosa, Gold und Logo bleiben.

## Schrift
- Überschriften: Reem Kufi. Die Kufi-Form nimmt die Schriftbänder im Logo auf. Wortabstand leicht erhöht.
- Alles andere: Atkinson Hyperlegible Next, entwickelt für Menschen mit Sehschwäche. Grundgröße 18 px, nichts unter 16 px.

## Bausteine
- **Karte:** eine Aufgabe an einem Tag: Titel mit „Eintragen“ rechts daneben, Zeit, ein Torbogen je Platz (besetzte tragen den Anfangsbuchstaben, der dunkle bist du), darunter in einer Zeile "3 von 5 Helfern" und der Status, dann die Namen untereinander. Kein Schatten, keine Trennlinien, nichts steht zweimal da: Das Datum steht nur in der Überschrift. Gold heißt, es fehlt jemand, Grün heißt voll, beides steht auch als Text da. Der eigene Eintrag steht zuerst, die Karte bekommt einen grünen Rand. Ab fünf Namen eingeklappt. Karten in einer Reihe sind gleich hoch. Helfer und Leitung sehen dieselben Teile (`src/ui/TaskParts.tsx`).
- **Wichtig:** das einzige kräftig gelbe Feld, immer vor den Aufgaben. Ohne Mitteilung nicht da.
- **Pinnwand:** weiße Zettel mit Reißzwecke, gerade und in Reihen, neueste zuerst.
- **Reihenfolge:** Wichtig, Aufgaben, Feedback, Fußzeile. Nichts steht doppelt.
- **Muster:** Achtsterne und Kreuze, nur im Kopf, sehr schwach.
- **Sheet:** Dialog, am Handy unten angedockt. Nur wenn eine Entscheidung ansteht.
- Knöpfe rund wie auf der Vereinsseite, mindestens 48 px hoch. Status immer mit Symbol und Text.

## Bewegung
Nur Zustandswechsel, 140 bis 400 ms, Knöpfe geben beim Drücken nach. `prefers-reduced-motion` schaltet alles ab.

## Logo
`logos/logo-rund.png`, rund freigestellt, unverzerrt, unverändert in der Farbe.

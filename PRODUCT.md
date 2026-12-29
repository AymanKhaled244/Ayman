# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
React, Vite, TypeScript, Firebase (Firestore, Auth, Hosting; Spark-Tarif). Vom Nutzer freigegeben.

## Users
- **Helfer** aller Altersgruppen, meist am Handy, ohne Account. Sie wollen in wenigen Sekunden sehen, wo heute jemand fehlt, und sich eintragen.
- **Leitung** des Vereins, mit einem eigenen Passwort je Webseite. Sie schreibt Mitteilungen, liest Feedback, plant den Ramadan, füllt Lücken und gibt den Tagesplan in WhatsApp weiter.

## Product Purpose
Der Moscheeverein in München verteilt damit die Ramadan-Aufgaben: Wer hilft wann wobei? Die Seite ist jedes Jahr wiederverwendbar. Erfolg heißt: Alle Plätze sind vor Asr besetzt.

## Positioning
Der Tag läuft nach den Gebetszeiten der eigenen Moschee: Eintragen geht von Fajr bis Asr.

## Operating Context
- Eintragen öffnet jeden Tag zu Fajr und schließt zu Asr. Nach einer Eintragung bietet die Seite an, dieselbe Aufgabe für die nächsten 3 oder 7 Tage mit zu übernehmen.
- Gebetszeiten stammen Minute für Minute aus dem Mawaqit-Kalender der Moschee (`src/lib/mawaqit.ts`).
- Referenz für die Idee: ramadan-helferplan.verein-der-zukunft.workers.dev

## Capabilities and Constraints
- Aufgaben zum Start: Parken 2, Ordner 10 ("Einteilung vor Ort"), Essen 6, Staubsaugen 2, Video 1, Aufpasser 2.
- Offen: Uhrzeiten der Aufgaben. Die Seite zeigt "Uhrzeit folgt", bis die Leitung sie einträgt.
- Kein App Check (Entscheidung des Nutzers), keine Cloud Functions, keine kostenpflichtigen Dienste, keine Tracker.
- Öffentlich: Wer die Adresse hat, gibt nur seinen Namen ein und ist drin. Gespeichert werden Vorname und erster Buchstabe des Nachnamens.
- Mehrere Webseiten aus einem Code, jede mit eigenem Bereich in der Datenbank. Keine verrät etwas über die andere, und jede Leitung kommt nur an ihre eigene.
- Feedback ist anonym, höchstens 100 Zeichen, ein Zettel alle 10 Minuten pro Gerät.
- Keine Verantwortlichen pro Aufgabe.
- Ganz auf Deutsch, Zeitzone Europe/Berlin.

## Brand Commitments
- Name in der Seite: "Verein der Zukunft". Im Impressum: "Verein der Zukunft e.V."
- Logo: `logos/logo-rund.png`, nicht verzerren, nicht umfärben. Farben der Seite stammen von vereinderzukunft.de.
- Ruhig und hochwertig: feine geometrische Muster, Bogenformen, dezente Mondsichel. Kein Kitsch.

## Evidence on Hand
Logo und Banner in `logos/`. Impressumsangaben auf vereinderzukunft.de/impressum.html. Keine Fotos, keine Zitate, keine Zahlen: nichts davon erfinden.

## Product Principles
1. Wer fehlt, sieht man zuerst.
2. Ein Tipp reicht zum Eintragen.
3. Der Server entscheidet, nie das Gerät.
4. Nichts geht verloren: Erzeugen überschreibt keine Einträge.

## Accessibility & Inclusion
Alle Altersgruppen: große Schrift, Knöpfe ab 44 px, starker Kontrast, Status nie nur über Farbe, ab 360 px Breite. Nur helle Ansicht.

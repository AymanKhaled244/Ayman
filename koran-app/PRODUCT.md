# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users

Muslime, die den Koran lesen, rezitieren und auswendig lernen, jung und alt, auch Ältere und Anfänger. Deutschsprachige Oberfläche. Meist allein mit dem Handy, laut rezitierend, oft morgens oder abends.

## Product Purpose

Die App hört beim Rezitieren zu und zeigt Wort für Wort, was ausgelassen, falsch oder anders ausgesprochen wurde. Dazu Lesen, Anhören und Auswendiglernen. Erfolg: Jemand rezitiert, versteht sofort, welche Stelle nicht stimmte, hört sie an und versucht es nochmal.

## Positioning

Die Erkennung läuft komplett auf dem Gerät, kostenlos und ohne Konto. Aufnahmen verlassen das Gerät nicht.

## Operating Context

- Zwei Oberflächen mit demselben Kern: die App (Expo / React Native) und eine Testseite im Browser (`tools/test-space`), über die Tester Aufnahmen schicken.
- Beim Rezitieren liegt das Handy oft vor einem. Man liest aus einer Armlänge und tippt kaum.
- Lernen heißt hier: einer Person vorlesen und an der Stelle verbessert werden.

## Capabilities and Constraints

- 114 Suren im Uthmani-Text (Tanzil). Der Text wird nie verändert. Seiten wie im gedruckten Madina-Mushaf (15 Zeilen, Schrift des König-Fahd-Komplexes); mit größerer Schrift (bis 2,0) freier Umbruch in Amiri Quran.
- Mushaf-Seiten zum Wischen: anhören, rezitieren mit Rückmeldung, ab dem gewählten Vers verdecken und abfragen.
- Wort-Zustände: richtig, falsch, Aussprache prüfen, ausgelassen, nicht sicher, noch nicht dran. Nie nur über Farbe unterscheidbar.
- Einmaliger Download der Spracherkennung, 352 MB.
- Prüft Tadschwid nicht. Fein falsche Buchstaben findet sie selten. Keine Genauigkeits-Versprechen.
- Niemals Werbung (Lizenz QML 1.1). Pflicht-Hinweis zur KI auf Deutsch und Arabisch vor der ersten Nutzung und in „Über die App“, Wortlaut unverändert, nie kleiner als normaler Text.

## Brand Commitments

- Endgültiger Name offen, Arbeitstitel „Koran-App“. Nicht „Tarteel“, kein Name, Logo oder Aussehen, das daran erinnert (kein Türkis/Petrol).
- Hell ist Standard, Dunkel und Automatisch wählbar.
- Ayman, 30.12.2026: komplett neu gestalten, „richtig ästhetisch“, kein KI-Look. Das bisherige „Morgenlicht“ (Pfirsich-Verlauf, weiße Schattenkarten, grüne Pillen) gilt damit als abgelöst.

## Evidence on Hand

- Echte Inhalte: Koran-Text, Suren-Namen arabisch und deutsch, 33 Rezitationen über MP3Quran.net und quran.com.
- Messwerte nur aus `tools/model/learner-test/README.md` und `tools/model/ears/README.md`. Keine Bewertungen, Nutzerzahlen oder Zitate vorhanden, keine erfinden.

## Product Principles

1. Der Koran-Text ist die Hauptsache, alles andere tritt zurück.
2. Rückmeldung wie von einem ruhigen Lehrer: genau an der Stelle, ohne Alarm.
3. Lieber eine Markierung weniger als ein richtiges Wort falsch angestrichen.
4. Bedienbar für Ältere: große Schrift, große Knöpfe, wenige Ebenen.
5. Ehrlich über das, was die App nicht kann.

## Accessibility & Inclusion

WCAG AA für Text, Tippflächen mindestens 48, Status immer mit Farbe und Form, Schriftgröße des Systems wird übernommen, Bewegung reduzierbar, Koran-Text von rechts nach links.
- Ayman, 31.12.2026: Safran und Schwarz gefallen ihm gar nicht („Gelb ist echt nicht gut“). Er will Grün und Beige mit ganz wenig Marine oder Rot; gewählt: beiger Kopf, grüne Koran-Schrift, grüne Knöpfe (siehe `DESIGN.md`).

# Koran-Lern-App – Design

Stand: 21.12.2026 · Arbeitstitel „Koran-App“ (endgültiger Name kommt später, **nicht** „Tarteel“)

## Wozu (Intent)

Eine App, mit der jeder Muslim, jung und alt, den Koran lernen und rezitieren kann. Die App hört beim Rezitieren zu und zeigt falsche oder fehlende Wörter. Kern-Versprechen: **gute Spracherkennung, komplett gratis, offline, privat.**
Geld ist zweitrangig. Erst Nutzer und Nutzen, Einnahmen (dezente Werbung) frühestens nach dem Start.

## Ziele

- **Version 1 muss nur auf dem iPhone 11 und neuer laufen.** Geschwindigkeit ist nicht kritisch (ein paar Sekunden Wartezeit sind okay), Genauigkeit zählt mehr.
- Android kommt danach (vergleichbare Geräte: ab ca. 2019, 4 GB RAM, Android 10+). Der Code wird so gebaut, dass Android später ohne Umbau dazukommt (Expo, keine iPhone-only-Bausteine, Modell leicht austauschbar).
- Sure/Vers auswählen, arabischen Text groß und gut lesbar anzeigen.
- Rezitation aufnehmen → Spracherkennung **auf dem Gerät** → Wörter vergleichen → falsch/fehlend markieren.
- Auswendiglern-Modus: Verse verdeckt, werden aufgedeckt, wenn richtig rezitiert.
- Bedienbar für Ältere: große Schrift (einstellbar), große Knöpfe, wenige Ebenen.
- Funktioniert ohne Internet, nachdem die App installiert ist.

## Nicht-Ziele (Version 1)

- Tajweed-Regeln bewerten (Madd, Ghunna …). Das Modell erkennt Wörter, nicht Aussprache-Feinheiten. → später.
- Konten, Login, Cloud-Sync.
- Übersetzungen, Tafsir, Audio-Rezitatoren abspielen. → später möglich.
- Andere Lesarten als Hafs.

## Anti-Ziele (Fehlschlag, auch wenn es technisch läuft)

- Werbung während des Lesens oder Rezitierens.
- Aufnahmen verlassen das Handy.
- Kernfunktionen hinter einer Bezahlschranke.
- Fehler im Koran-Text. Der Text wird nie verändert, nur angezeigt.
- Name, Logo oder Design, das wie Tarteel aussieht.

## Ansätze (betrachtet)

| Ansatz | Vorteil | Nachteil |
|---|---|---|
| **A) Spracherkennung auf dem Handy** ✅ gewählt | Für immer gratis bei beliebig vielen Nutzern, offline, privat | Technisch schwerer, App-Download größer (~60–80 MB Modell) |
| B) Eigener Server | Am Anfang einfacher | Kosten pro Minute, widerspricht „gratis für alle“ |
| C) Apple/Google-Spracherkennung | Am einfachsten | Versteht Koran-Arabisch schlecht |

Gewählt von Ayman: A, Geräte ab iPhone 11 bzw. Android-Äquivalent.

## Technik (Claudes Entscheidungen)

- **App-Gerüst:** Expo (React Native) mit TypeScript. Ein Code für iOS und Android.
- **Spracherkennung:** `whisper.rn` (whisper.cpp fürs Handy). Modell: Weil Geschwindigkeit nicht kritisch ist, wird zuerst ein **genaueres, größeres Modell (Whisper small, ca. 190 MB quantisiert)** auf dem iPhone 11 getestet, sofern eine Koran-Variante mit passender Lizenz (Apache-2.0/MIT, kein „nur Forschung“) existiert. Sicherer Plan B: `tarteel-ai/whisper-base-ar-quran` (Apache-2.0, Nennung in „Über die App“ nötig, ca. 60 MB). Das Modell ist eine austauschbare Einstellung, kein fester Bestandteil des Codes.
- **Koran-Text:** Tanzil Uthmani (CC-BY 3.0, darf nicht verändert werden, Quelle + Link zu tanzil.net in der App). Wird als Datei mit der App ausgeliefert.
- **Vergleich:** Erkannten Text und Soll-Text normalisieren (Harakat/Tashkeel entfernen, Alif-Formen vereinheitlichen), dann Wort für Wort abgleichen (Edit-Distanz). Ergebnis pro Wort: richtig / falsch / fehlt.
- **Speicher:** Lernfortschritt lokal auf dem Gerät (AsyncStorage/SQLite).
- **Testen auf Aymans iPhone:** Anfangs über die App „Expo Go“ (gratis). Sobald die Spracherkennung drin ist, braucht es einen eigenen App-Build. **Dafür ist der Apple Developer Account nötig (99 €/Jahr)**, über TestFlight.
- **Werbung:** Erst nach dem Store-Start, nur Banner im Hauptmenü/Sure-Liste.

## Ferien-Plan

| Ferien | Ziel | Fertig, wenn … |
|---|---|---|
| Weihnachten 2026/27 | Grundgerüst: Suren-Liste + Text lesen, große Schrift | Ayman liest Al-Fatiha in der App auf seinem iPhone |
| Fasching 2027 | Spracherkennung auf dem Gerät, ein Vers | Ayman rezitiert einen Vers und sieht den erkannten Text |
| Ostern 2027 | Wort-Vergleich mit Markierung + Auswendiglern-Modus | Falsche Wörter werden rot, verdeckte Verse decken sich auf |
| Pfingsten 2027 | Testphase: 10–20 Tester über TestFlight/Android, Fehler beheben | Feedback-Liste abgearbeitet |
| Sommer 2027 | Name, Logo, Store-Einträge, Veröffentlichung | App ist im App Store und Play Store |

## Offen / dem Bauenden überlassen

- Endgültiger Name + Logo (Aymans Aufgabe bis Pfingsten).
- Genaue Schwelle, ab wann ein Wort als „falsch“ gilt (wird mit echten Aufnahmen eingestellt).
- Ob Verse einzeln oder seitenweise (Mushaf-Seite) angezeigt werden. Start: versweise, weil es einfacher zu vergleichen ist.
- Android-Testgerät: Ayman hat nur ein iPhone. Android wird über Emulator getestet, echte Geräte ab Pfingsten über Tester.

## Quellen

- Modell: https://huggingface.co/tarteel-ai/whisper-base-ar-quran
- Text: https://tanzil.net/docs/tanzil_project

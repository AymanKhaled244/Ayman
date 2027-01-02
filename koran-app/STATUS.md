# STATUS – Koran-App

**Zuletzt aktualisiert:** 01.01.2027 (Weihnachtsferien)
**Code:** GitHub-Repo `AymanKhaled244/Ayman`, Branch `claude/koran-app-start`, Ordner `koran-app/`

## Wo wir stehen
- ✅ Bauplan: `docs/superpowers/specs/2026-12-21-koran-app-design.md`
- ✅ Koran-Text (Tanzil, 6236 Verse), deutsche Suren-Namen
- ✅ Spracherkennung auf dem Gerät (Aufnahme, Modell-Download, Buchstaben-Modell); auf einem echten Handy noch nie gelaufen
- ✅ Oberfläche: Suren-Liste, Lesen, Üben, Auswendig, Einstellungen, Über die App
- ✅ Live-Rückmeldung beim Rezitieren: rot + sanfter Ton + leichte Vibration, Klang bei fehlerfreiem Vers
- ✅ Vier Sprachmodelle zusammen (352 MB, ein Download): eins findet die Wörter, drei prüfen die Aussprache; Whisper ist entfernt. Eigene Kopie: huggingface.co/KoranApp/koran-app-models
- ✅ Neue Gestaltung „Papier und Grün“ (31.12., App und Testseite, hell und dunkel), von Ayman aus drei Varianten gewählt: Beige, tiefes Grün, unter jedem Wort ein farbiger Punkt. App-Symbol (grünes ب mit rotem Punkt) und Startbild passend. Regeln in `DESIGN.md`
- ✅ **Die echte App läuft am iPhone im Browser** (01.01., abends), mit Erkennung: https://koranapp-koran-test.static.hf.space, am besten über „Zum Home-Bildschirm“. Die alte Testseite ist ersetzt. Bauen und hochladen: `tools/web-app/README.md`. Aymans erster Test am iPhone fand vier Fehler, alle behoben und in Safaris Technik nachgeprüft: fehlende Symbole und Koran-Schrift, falscher Seitentitel, Verdecken ohne Wirkung, eigene Aufnahme nicht abspielbar. Am echten iPhone noch nicht bestätigt
- ✅ **Suren-Liste nach Juz oder Sure** mit Seitenzahl und Leiste 1 bis 30 am Rand (Vorlage: Aymans Screenshot der App „Ayah“, eigene Farben)
- ✅ **Vollbild:** Beim Rezitieren und Anhören verschwindet alles bis auf die Seite und einen Knopf
- ✅ **Verdecken (Abfragen):** Augen-Knopf neben der Aufnahme. Beim Aufsagen decken sich die Wörter einzeln auf, „Tipp“ hilft, ein verdeckter Vers lässt sich antippen und selbst bewerten
- ✅ **Punkte Wort für Wort:** im Mittel 0,45 statt 1,52 s nach dem Wort (17 Aufnahmen nachgestellt, 329 Wörter; zu Unrecht rot 1 statt 2). Langsame Handys brauchen länger
- ✅ **Mushaf-Seiten** (01.01., Aymans Wunsch): App und Testseite zeigen ganze Seiten (1 bis 604, Madina-Mushaf) statt einer Versliste, Wischen blättert, die Schrift passt sich an. „Lesen“ und „Üben“ sind eine Ansicht: Seite sehen, anhören oder aufnehmen. „Auswendig“ verdeckt seitenweise. Seit dem Abend **15 Zeilen wie im gedruckten Madina-Mushaf**, mit dessen Schrift und runden Versnummern (Aymans Vorlage)
- ✅ **Anhören** (01.01.): runder Knopf mit Ohr neben der Aufnahme. Läuft ab dem gewählten Vers bis zum Ende der Sure und blättert mit, das laufende Wort ist markiert. 33 Rezitationen von 32 Rezitatoren, darunter 9 große Ägypter und Yasser Ad-Dosari
  - Quelle: MP3Quran.net, Abdul Basit und einzelne Wörter von der Quran Foundation. Austauschbar mit einer Zeile (`src/audio/sources.ts`), Auswahl und Prüfung: `docs/audio-sources.md`
  - ✅ MP3Quran erlaubt die Nutzung ausdrücklich allen Besuchern und Entwicklern (Wortlaut in `docs/audio-sources.md`)
- ✅ Sprachmodell nicht im iCloud-Backup (Apple-Regel 2.23)
- ✅ Neue Erkennung in App und Testseite: bei Laien-Stimmen 1 % statt 12 % der richtigen Wörter zu Unrecht rot, 104 von 113 absichtlichen Fehlern erkannt – Details `tools/model/acoustic-test/README.md`
- ✅ Testseite öffentlich, ohne Anmeldung: https://koranapp-koran-test.static.hf.space (am iPhone und auf Android-Handys von ersten Testern benutzt) Stand 30.12. abends: Commit 4e89fdd mit vier Modellen (352 MB), Wörter färben sich schon beim Rezitieren (am iPhone ungetestet), Ton sauber umgewandelt, Aufnahme-Anfang im Zweifel zweimal gehört
- ✅ **Große Seiten, kleine Leiste** (01.01. abends, nach Aymans Screenshots aus Safari): jede Zeile auf voller Breite, größere Schrift, Leiste nur noch halb so hoch und mit „Ausblenden“ ganz wegzutippen
- ✅ **Nach der Aufnahme nur noch die Fehler** (02.01. mittags, Aymans Wunsch): keine Zählung, kein „Nochmal ab …“. Sofort nach dem Stopp die Liste mit „Du“ und „Richtig“, ein Knopf „Fertig“. Ohne Fehler geht es direkt zurück. Die Markierungen bleiben bis zur nächsten Aufnahme
- ✅ **Einmal rot bleibt rot**, auch wenn das Wort danach stimmt („zuerst falsch“). Gemessen: 20 von 4.535 Wörtern in 55 echten Aufnahmen, höchstens 10 davon fraglich
- ✅ **Vers nicht gewusst:** Während der Aufnahme gibt es beim Verdecken „Tipp“ und „Vers zeigen“ (zählt als Fehler). Nach dem Hängenbleiben und 5 s Stille zeigt die App von selbst die nächsten zwei Wörter, einmal je Pause (Aymans Wunsch: nicht den ganzen Vers)
- ✅ **Aufnahme endet nach 15 s Stille** von selbst
- ⚠️ **Töne am iPhone im Browser:** Ayman hörte keinen einzigen. Sie laufen jetzt durch dieselbe Verbindung wie das Mikrofon (`src/feedback/micTone.web.ts`), lauter als vorher. Am echten iPhone noch nicht bestätigt
- ✅ **Hängen bleiben** (02.01., Aymans Rückmeldung): Nach zwei vergeblichen Anläufen an derselben Stelle wird das Wort rot, auch ohne dass es weitergeht und auch wenn es danach stimmt. Gleiches gilt nach einem falschen Wort und 3 s Stille. An 52 echten Aufnahmen (4.364 Wörter) 4 Meldungen; drei davon nachgehört in der Mitschrift, alle echt. Lücke: „zweimal falsch, dann richtig“ wird nachgestellt in 5 von 8 Fällen erkannt
- ✅ **Mitlaufen hört nicht mehr auf:** Langsame Geräte hören kürzere Stücke statt für die ganze Sitzung abzuschalten, und nach langem Hängen findet der Abgleich wieder hinein. Übersprungene lange Verse (geprüft bis 2:282) fallen auf
- ✅ **Verdecken ohne Rätsel:** Gesagtes wird immer aufgedeckt. Blau = Aussprache prüfen, rot = falsch, Ring = ausgelassen. Nur ein ganz übersprungener Vers bleibt verdeckt, mit farbigen Strichen
- ✅ **Ton zu Beginn und Ende der Aufnahme**; die erste halbe Sekunde zählt nicht, weil das Mikrofon den Ton mithört
- ✅ **Sicherheit** (02.01., nach Aymans Video-Wunsch): Prüflauf `npm run sicherheit`, Abruf-Grenzen, Prüfsumme auch im Browser, Schutzregeln für die Web-Version, schwere Lücken in Bausteinen behoben. Was Ayman selbst einschaltet: `docs/sicherheit.md`
- ⚠️ **Vor dem Store:** eigener Unterschrift-Schlüssel. Die Test-App ist mit dem öffentlich bekannten Android-Testschlüssel unterschrieben
- ✅ **Android-App mit den neuen Mushaf-Seiten** gebaut (01.01. abends, 103 MB, Stand 80c772b). Im simulierten Handy geprüft: Seite, Verdecken, Aufdecken, Blättern vor und zurück. Das simulierte Handy ist sehr langsam und verschluckte einzelne Wischer; Blättern, Ton und Aufnahme müssen auf einem echten Handy bestätigt werden
- ⚠️ **iPhone-App noch nie gebaut.** Dafür braucht es einen Mac-Rechner: entweder einen kostenlosen von GitHub (Aymans Erlaubnis nötig) oder später Apples Entwickler-Konto (99 €/Jahr)
- ✅ Android-App (APK, 102 MB, kostenlos ohne Store) in Grün und Beige gebaut (31.12.); die wichtigsten Bildschirme liefen im simulierten Handy, Aufnahme und Erkennung dort nicht getestet; **auf einem echten Handy noch nie gelaufen**. Anleitung: `docs/android-bauen.md`
- ✅ Unabhängige Kontrolle der Erkennung abgeschlossen: kein schwerer Fehler offen, kleinere Punkte in `HANDOVER.md`
- ✅ Kleine Fehler im Wort: falsche Konsonanten, Vorsilben und Endungen werden rot, falsche Kurzvokale „Aussprache prüfen“; الٓمٓ usw. nie mehr falsch; ausgelassener Vers als eine Zeile
- ✅ Fehler behoben: In 2719 von 6236 Versen saßen Markierung und Wort-Ton auf dem falschen Wort; ein Test prüft jetzt alle Verse
- ✅ Eigene Aufnahmen speichern und später anhören: in der App (Einstellungen → „Meine Aufnahmen“, an) und auf der Testseite (Schalter, aus). Nur auf dem Gerät. Auf echten Handys noch ungetestet
- ✅ Eigene Fehler anhören: im Ergebnis „Du“ und „Richtig“ neben jeder markierten Stelle, in „Meine Aufnahmen“ direkt zum Fehler springen (App und Testseite, auf echten Handys noch ungetestet)
- ✅ Rückmeldungen der ersten Tester umgesetzt: falsche Endvokale, Vokale im Wort und ähnliche Buchstaben werden gefunden, Testseite rechnet mit zwei Kernen. Haken: Bei einer Laien-Gruppe sind 4,6 % der richtigen Wörter blau oder rot, Ziel war 1,5 %. Messung: Tabelle in `HANDOVER.md`, Abschnitt 5
- ✅ Übersprungener Vers wird beim Rezitieren gemeldet (Ton und Text „Vers 3 ausgelassen“), meist nach etwa 4 Sekunden; vorher oft gar nicht. Messung in `HANDOVER.md`, Abschnitt 5
- ✅ Aymans Test am iPhone (Al-Ikhlas, 29.12.): richtig gelesen → alles grün, zwei ausgelassene Wörter → gefunden, Auswertung in 1 Sekunde. „yūlid“ statt „yūlad“ wurde übersehen und wird jetzt gefunden
- ✅ Nur noch eine Bewertung: immer streng, keine Auswahl mehr. Bei Laien bekommen rund 5 von 100 richtigen Wörtern einen blauen Hinweis, rot 1 von 100
- ✅ Android-App mit den drei Modellen neu gebaut (29.12., 102 MB); noch nie gestartet, auch nicht im Emulator
- ✅ **Ausgelassene Stellen** in echten Rezitationen: 14 von 15 gefunden, 0,7 % der richtigen Wörter zu Unrecht rot oder „ausgelassen“ (2 Sprecher, 129 Minuten, `tools/model/learner-test/`)
- ⚠️ **Fein falsche Buchstaben findet die App kaum:** 3 von 35 (31 Lernende, von Prüfern markiert). An einem einzelnen Vers waren es 14 von 22 Aussprachefehlern. Das Nachtraining auf Kaggle (29./30.12.) hat daran nichts verbessert, nichts davon ist eingebaut. Dafür braucht es viele echte Aufnahmen mit markierten Fehlern
- ✅ Erste Fassung mit drei Sprachmodellen (226 MB, 29.12. mittags): 235 statt 170 von 288 eingesetzten Fehlern bei unbekannten Stimmen gefunden, gleich wenige Fehlalarme. Dafür darf die App nie Werbung zeigen
- ✅ Viertes Modell (kleines Muaalem, zusammen 352 MB) online seit 29.12. abends: an 807 sauber getrennten Aufnahmen weniger Fehlalarme bei fachlich geprüften Lernenden (36 statt 53 von 1.226), falsche lange Vokale 60 statt 34 von 82 gefunden, sonst etwa gleichauf. Zahlen: `tools/model/ears/README.md`
- ✅ Fahrplan bis zum Store, Entwürfe für Datenschutz, Impressum und Store-Texte: `docs/veroeffentlichung/` (keine Rechtsberatung). Pflicht-Hinweis zur KI kommt beim ersten Start; Testseite fragt keine Google-Server mehr
- ✅ **Aymans Test am iPhone (31.12.):** Al-Fatiha 29/29, Al-Ikhlas 15/15, absichtliches „kufwan“ gefunden. Design und Erkennung findet er gut. „wa-ḍ-ḍuḥā“ mit falschem ḍ: 24 von 24 künstlichen Fehlern gemeldet
- ✅ **Typische Fehler** (31.12.): „kufwan“ statt „kufuwan“ wird in 54 statt 15 von 66 echten Aufnahmen gefunden, „as-samad“, „sirāt“, „dāllīn“ und ähnliche deutlich öfter, fast ohne neue Fehlalarme. Immer nur ein blauer Hinweis. Nicht erkennbar: fehlende Verdopplung („iyāka“). Zahlen: `tools/model/ears/README.md`
- ⚠️ quran.com-Aufnahmen dürfen seit 28.12. ausdrücklich nicht zum Messen oder Trainieren von KI benutzt werden (nur Abspielen); alter Test gesperrt. Training nutzt everyayah.com, dort fehlt eine Lizenz: kein damit trainiertes Modell wird veröffentlicht
- ✅ 553 automatische Tests grün, darunter Aymans Aufnahmen (ohne Ton)
- 📄 Für einen neuen Chat: `HANDOVER.md`

## Entscheidungen von Ayman
- Genauigkeit vor Geschwindigkeit. Neue iPhones (14+) haben Vorrang, iPhone 11–13 nur „halbwegs benutzbar“.
- Fehler = rot + kurzer, sanfter Bass-Ton (nicht demotivierend).
- Gratis für alle, Geld später.
- Design: **„Papier und Grün“** (31.12.), kein Gelb, kein Schwarz, hell ist Standard, dunkel wählbar. Fehler-Ton: **1 (Holz-Tok)**.
- Neu gewünscht: Wort antippen → richtige Aussprache hören (wie quran.com), Rezitationen großer Scheichs anhören, dabei Wort für Wort mitlesen.

## Was Ayman tun muss
1. ~~Design~~ ✅ B  2. ~~Fehler-Ton~~ ✅ 1
3. ~~Hugging-Face-Konto~~ ✅ (KoranApp)
4. ~~Expo-Konto~~ ✅
5. **Als Nächstes:** Tester bitten, die neue Testseite zu probieren und je zwei Aufnahmen zu schicken (eine richtig, eine mit aufgeschriebenen Fehlern). Echte Fehler von Laien fehlen am meisten
6. Android-Handy ausleihen (ca. 1 GB frei), `koran-app.apk` aus dem Chat installieren, Al-Fatiha rezitieren, Sekunden bis zum Ergebnis stoppen, Modell nennen
7. **Erst wenn das überzeugt:** Apple-Developer-Konto (99 €/Jahr)

## Test-Ideen für Ayman (sobald die App auf dem Handy ist)
**Grundtest (10 Min.)**
- Al-Fatiha komplett richtig rezitieren → alles grün?
- Absichtlich ein Wort falsch sagen (z. B. „ar-rahim“ statt „ar-rahman“) → rot + Ton?
- Ein Wort weglassen → orange markiert?
- Nach Vers 3 aufhören → Rest bleibt neutral (nicht rot)?
- Nichts sagen / nur husten → „Nichts verstanden“ statt Fehler?

**Härtetest**
- Laute Umgebung (Küche, Straße), leise sprechen, schnell rezitieren, langsam mit langen Madd
- Lange Verse (Al-Baqara 2:255 Ayat al-Kursi, 2:282)
- Mehrere Verse am Stück (Al-Mulk 1–10)
- Andere Stimmen: Kind, ältere Person, Frau – Erkennung genauso gut?
- Älteres gegen neueres Handy: wie lange dauert die Auswertung?

**Hören & Mitlesen**
- Al-Mulk mit Alafasy abspielen → leuchtet immer das richtige Wort?
- Wort antippen in Lesen und nach einem Fehler in Üben
- Sperrbildschirm, Stummschalter, Kopfhörer: läuft der Ton weiter?
- Erst rezitieren, dann abspielen: klappt der Wechsel?

**Auswendig-Modus**
- Al-Ikhlas verdeckt rezitieren → Wörter decken sich auf, Vers wird „gelernt“?
- Tipp-Knopf, Fortschritt in der Suren-Liste

**Notieren:** Was war falsch markiert, obwohl richtig? (Wichtigster Fehler!) Screenshot + Sure/Vers aufschreiben.

## Nächste Schritte (Claude)
- Zweite Runde Rückmeldungen auswerten; danach entscheiden, ob ein kleiner Wortprüfer dazukommt (`HANDOVER.md`, Abschnitt 5)
- Aymans Test auf einem echten Android-Handy auswerten
- Aymans Test mit einer anderen Sure auswerten
- Danach: Web-Version der App mit Erkennung (vorgeschlagen), Impressum und Datenschutzerklärung vorbereiten

## Später nicht vergessen
- Name + Logo (nicht „Tarteel“)
- Dehnung (Madd) prüfen, eigene Funktion
- Auf echten Handys messen: Tempo, Akku, ob Ton verloren geht
- iPhone-Version über TestFlight

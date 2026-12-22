# STATUS – Koran-App

**Zuletzt aktualisiert:** 22.12.2026 (Weihnachtsferien)
**Code:** GitHub-Repo `AymanKhaled244/Ayman`, Branch `claude/koran-app-start`, Ordner `koran-app/`

## Wo wir stehen
- ✅ Bauplan: `docs/superpowers/specs/2026-12-21-koran-app-design.md`
- ✅ Koran-Text (Tanzil, 6236 Verse), deutsche Suren-Namen
- ✅ Wort-für-Wort-Abgleich (98 % Treffer auf echten Rezitationen)
- ✅ Spracherkennung auf dem Gerät (Aufnahme, Modell-Download, whisper.rn)
- ✅ Oberfläche: Suren-Liste, Lesen, Üben, Auswendig, Einstellungen, Über die App
- ✅ Live-Rückmeldung beim Rezitieren: rot + sanfter Ton + leichte Vibration, Klang bei fehlerfreiem Vers
- ✅ Bestes Sprachmodell gefunden (7 Koran-Modelle + große Modelle getestet, Bericht: `tools/model/REPORT.md`):
  - Neuere iPhones (6+ GB Speicher, ab iPhone 13 Pro/14): **Whisper Turbo Koran**, 574 MB, ca. 1 % Wortfehler im Test
  - iPhone 11/12/13: **Whisper Small Koran**, 264 MB, ca. 2 % Wortfehler – App wählt automatisch
  - Echte Fehlerrate bei normalen Nutzern wird höher sein (Testdaten waren teils Trainingsdaten)
- ✅ Sprachmodelle online: huggingface.co/KoranApp/koran-app-models (Download + Prüfsumme getestet)
- ✅ Design „Morgenlicht“ (hell + Nacht), eigenes App-Symbol + Startbildschirm
- ✅ Audio: Wort antippen → Aussprache; 7 Scheichs (Alafasy, Husary, Husary Lehr-Stil, Minshawi, Abdul Basit ×2, Sudais); Mitlesen Wort für Wort mit Auto-Scrollen; Vers wiederholen, Tempo 0,75–1,25×
  - Quelle: Quran Foundation (quran.com), Werbung erlaubt, Nennung Pflicht (in „Über die App“). Details: `docs/audio-sources.md`
  - Risiko: Schnittstelle für Mitlese-Zeiten ist „veraltet“ – fällt sie weg, laufen Audio + Wort antippen weiter, nur das Aufleuchten nicht
- ✅ Sprachmodell nicht im iCloud-Backup (Apple-Regel 2.23)
- ✅ Fehler-Test: 109 von 113 absichtlichen Fehlern erkannt (kleines Modell), 0 Fehlalarme in 42 richtigen Aufnahmen – Details `tools/model/error-test/README.md`
- ✅ Gleicher Test mit dem großen Modell: 105 von 113 erkannt, 0 Fehlalarme – beim Fehler-Finden nicht besser als das kleine
- ✅ 44 Koran-Stellen, die trotz richtiger Rezitation rot geworden wären (Mushaf-Schreibweise), auf 1 verringert
- ✅ Gratis-Testseite für die Spracherkennung online: huggingface.co/spaces/KoranApp/koran-test (in echtem Safari noch ungetestet)
- ✅ Neue Erkennung gegen falsche Fehler: bei Laien-Stimmen 1 % statt 12 % der richtigen Wörter rot; auf der Testseite als „Neu“, in der App noch nicht – Details `tools/model/acoustic-test/README.md`
- ✅ Kleine Fehler im Wort: falsche Konsonanten, Vorsilben und Endungen werden rot, falsche Kurzvokale „Vokal prüfen“; الٓمٓ usw. nie mehr falsch; ausgelassener Vers als eine Zeile (nur „Neu“ prüft Vokale)
- ✅ 466 automatische Tests grün, darunter beide Luqman-Aufnahmen (ohne Ton)
- 📄 Für einen neuen Chat: `HANDOVER.md`

## Entscheidungen von Ayman
- Genauigkeit vor Geschwindigkeit. Neue iPhones (14+) haben Vorrang, iPhone 11–13 nur „halbwegs benutzbar“.
- Fehler = rot + kurzer, sanfter Bass-Ton (nicht demotivierend).
- Gratis für alle, Geld später.
- Design: **B „Morgenlicht“**, hell ist Standard, dunkel wählbar. Fehler-Ton: **1 (Holz-Tok)**.
- Neu gewünscht: Wort antippen → richtige Aussprache hören (wie quran.com), Rezitationen großer Scheichs anhören, dabei Wort für Wort mitlesen.

## Was Ayman tun muss
1. ~~Design~~ ✅ B  2. ~~Fehler-Ton~~ ✅ 1
3. ~~Hugging-Face-Konto~~ ✅ (KoranApp)
4. ~~Expo-Konto~~ ✅
5. **Als Nächstes:** Spracherkennung auf der Gratis-Testseite mit eigener Stimme testen: huggingface.co/spaces/KoranApp/koran-test, Modell „Neu“ (dieselben 2 Seiten wie beim ersten Test)
6. **Erst wenn das überzeugt:** Apple-Developer-Konto (99 €/Jahr)

## Test-Ideen für Ayman (sobald die App auf dem iPhone ist)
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
- iPhone 11 vs. neueres iPhone: wie lange dauert die Auswertung?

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
- Aymans zweiten Test mit „Neu“ auswerten (Luqman 1–11 und eine andere Sure); überzeugt es, in die App einbauen
- Später, eigene Funktion: Dehnung (Madd) prüfen
- Danach: App aufs iPhone (TestFlight)

## Später nicht vergessen
- Name + Logo (nicht „Tarteel“)
- Android (Samsung) erst nach iPhone-Version
- Auf echtem iPhone messen: Wie schnell ist das große Modell? Evtl. Grenze für „genau/schnell“ anpassen
- Einstellung „Modell selbst wählen“ (genau/schnell)
- Code-Aufräumen: `npm run lint` meldet 20 Stilfehler (React-Regeln zu `ref` im Render), App läuft trotzdem

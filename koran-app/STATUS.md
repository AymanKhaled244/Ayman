# STATUS – Koran-App

**Zuletzt aktualisiert:** 21.12.2026 (Weihnachtsferien)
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
- ✅ 314 automatische Tests grün (inkl. echter Modell-Ergebnisse), iPhone-Paket baut fehlerfrei
- ⛔ Modell-Dateien noch nicht online: GitHub-Releases sind aus dieser Arbeitsumgebung gesperrt → Plan: Hugging Face (kostenlos, für Modelle gemacht). Dafür brauche ich ein Konto von dir.
- 🔄 In Arbeit: Design „Morgenlicht“ für die ganze App; Audio (Wort antippen, Scheich-Rezitationen, Mitlesen Wort für Wort) inkl. Prüfung, welche Quellen wir rechtlich nutzen dürfen

## Entscheidungen von Ayman
- Genauigkeit vor Geschwindigkeit. Neue iPhones (14+) haben Vorrang, iPhone 11–13 nur „halbwegs benutzbar“.
- Fehler = rot + kurzer, sanfter Bass-Ton (nicht demotivierend).
- Gratis für alle, Geld später.
- Design: **B „Morgenlicht“** (+ passender Nachtmodus). Fehler-Ton: **1 (Holz-Tok)**.
- Neu gewünscht: Wort antippen → richtige Aussprache hören (wie quran.com), Rezitationen großer Scheichs anhören, dabei Wort für Wort mitlesen.

## Was Ayman tun muss
1. ~~Design~~ ✅ B  2. ~~Fehler-Ton~~ ✅ 1
3. **Jetzt:** Hugging-Face-Konto anlegen (gratis), damit ich die Sprachmodelle hochladen kann – Anleitung im Chat
4. **Bald:** Apple-Developer-Konto (99 €/Jahr) – Anleitung folgt, sobald das Modell fertig ist
5. **Bald:** Expo-Konto (gratis) – Anleitung folgt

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

**Auswendig-Modus**
- Al-Ikhlas verdeckt rezitieren → Wörter decken sich auf, Vers wird „gelernt“?
- Tipp-Knopf, Fortschritt in der Suren-Liste

**Notieren:** Was war falsch markiert, obwohl richtig? (Wichtigster Fehler!) Screenshot + Sure/Vers aufschreiben.

## Nächste Schritte (Claude)
- Modelle auf Hugging Face hochladen (sobald Konto da), Link in `src/speech/modelConfig.ts` eintragen
- Gewählte Design-Richtung umsetzen
- Anleitung: App aufs iPhone (TestFlight)

## Später nicht vergessen
- Name + Logo (nicht „Tarteel“)
- Vor App-Store-Einreichung: Modell nicht im iCloud-Backup speichern (Apple-Regel 2.23)
- Android (Samsung) erst nach iPhone-Version
- Auf echtem iPhone messen: Wie schnell ist das große Modell? Evtl. Grenze für „genau/schnell“ anpassen
- Einstellung „Modell selbst wählen“ (genau/schnell)
- Code-Aufräumen: `npm run lint` meldet 26 Stilfehler (React-Regeln zu `ref` im Render), App läuft trotzdem

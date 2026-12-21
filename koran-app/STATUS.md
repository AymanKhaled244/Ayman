# STATUS – Koran-App

**Zuletzt aktualisiert:** 21.12.2026 (Weihnachtsferien)
**Code:** GitHub-Repo `AymanKhaled244/Ayman`, Branch `claude/koran-app-start`, Ordner `koran-app/`

## Wo wir stehen
- ✅ Bauplan: `docs/superpowers/specs/2026-12-21-koran-app-design.md`
- ✅ Koran-Text (Tanzil, 6236 Verse), deutsche Suren-Namen
- ✅ Wort-für-Wort-Abgleich (98 % Treffer auf echten Rezitationen)
- ✅ Spracherkennung auf dem Gerät (Aufnahme, Modell-Download, whisper.rn)
- ✅ Oberfläche: Suren-Liste, Lesen, Üben, Auswendig, Einstellungen, Über die App
- ✅ 233 automatische Tests grün, iPhone-Paket baut fehlerfrei
- 🔄 Läuft gerade: bestes Sprachmodell finden (auch große Modelle), Live-Rückmeldung beim Rezitieren mit sanftem Fehler-Ton, 3 Design-Richtungen zur Auswahl

## Entscheidungen von Ayman
- Genauigkeit vor Geschwindigkeit. Neue iPhones (14+) haben Vorrang, iPhone 11–13 nur „halbwegs benutzbar“.
- Fehler = rot + kurzer, sanfter Bass-Ton (nicht demotivierend).
- Gratis für alle, Geld später.

## Was Ayman tun muss
1. Design-Richtung auswählen (kommt gleich als Bilder)
2. Fehler-Ton auswählen (kommt als Audio-Dateien)
3. **Bald:** Apple-Developer-Konto (99 €/Jahr) – Anleitung folgt, sobald das Modell fertig ist
4. **Bald:** Expo-Konto (gratis) – Anleitung folgt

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
- Modell-Ergebnisse auswerten, bestes Modell hochladen (GitHub Release)
- Live-Rückmeldung + Fehler-Ton einbauen
- Gewählte Design-Richtung umsetzen
- Anleitung: App aufs iPhone (TestFlight)

## Später nicht vergessen
- Name + Logo (nicht „Tarteel“)
- Vor App-Store-Einreichung: Modell nicht im iCloud-Backup speichern (Apple-Regel 2.23)
- Android (Samsung) erst nach iPhone-Version

# Sicherheit

Grundlage: Video „Vibe Coding Has A Security Problem“ von Chris Raroque (Kapitel und seine veröffentlichte Prüfliste
<https://github.com/raroque/vibe-security-skill>, MIT; das gesprochene Transkript war nicht abrufbar), übertragen auf diese App.
Alles hier ist kostenlos.

**Vor jedem Veröffentlichen:** `npm run sicherheit`, für Android zusätzlich `npm run sicherheit -- app.apk` (`ANDROID_HOME` gesetzt).

## Aus dem Video, übertragen

| Im Video | Bei uns |
|---|---|
| **Datenbank-Regeln (RLS)** | Keine Datenbank, keine Konten. Aufnahmen, Fortschritt und Einstellungen liegen nur auf dem Gerät. Was es nicht gibt, kann niemand auslesen. |
| **Abruf-Grenzen, auch ohne KI** | Höchstens 30 Wortzeiten und 120 einzelne Wörter je Minute (`src/audio/requestLimit.ts`). Bittet der Dienst um eine Pause (429/503), halten wir sie ein. Das schützt vor eigenen Fehlern; gegen Angreifer schützen sich MP3Quran (600 je Minute und Anschluss) und Hugging Face selbst. |
| **Heikle Aufrufe aus der App** | Kein Schlüssel in der App, alle Dienste gehen ohne. Alle Antworten werden geprüft (Form, Größe, Adresse), Sprachmodelle per Prüfsumme, in der App und im Browser. |
| **Kostendeckel** | Kein Dienst kann etwas abbuchen, solange nirgends eine Karte hinterlegt ist. Die Erkennung rechnet auf dem Gerät: 10 oder 100.000 Nutzer kosten gleich viel, nämlich nichts. |
| **Geheimnisse im Code** | Prüflauf durchsucht alle Stände des Repos. `.env`, Schlüssel und Zertifikate sind in `.gitignore`. |
| **Web-Schutz** | Die Seite führt nur ihre eigenen Skripte aus und spricht nur mit sechs bekannten Adressen (CSP in `tools/web-app/build.mjs`). Andere Server erfahren nicht, von welcher Seite der Aufruf kommt. |
| **Handy-App** | Nur das Mikrofon als Recht, keine Cloud-Sicherung der Aufnahmen auf Android, keine unverschlüsselten Verbindungen, keine Protokolle in der fertigen App. Links in die App öffnen nur Sure und Vers, beides geprüft. |
| **Bekannte Lücken in Bausteinen** | Prüflauf fragt `npm audit`. Stand 02.01.2027: keine schweren; drei mittlere in Bau-Werkzeugen ohne verträgliches Update. |

Bewusst offen: Hugging Face erlaubt bei kostenlosen Seiten nicht alle Schutz-Kopfzeilen (z. B. gegen Einbetten in fremde Seiten). Ohne Konto und Bezahlung
gibt es dort nichts zu stehlen. Der Mikrofon-Zugriff fragt jede fremde Seite neu.

## Was Ayman macht (je 2 bis 5 Minuten, kostenlos)

1. **Zwei-Faktor-Anmeldung** bei E-Mail, GitHub und Hugging Face. Ersatz-Codes ausdrucken oder im Passwort-Manager speichern.
2. **GitHub:** Repo → Settings → Advanced Security → „Secret Protection“ mit „Push protection“ und „Dependabot alerts“ einschalten. Dann warnt GitHub selbst.
3. **Keine Karte hinterlegen** bei Hugging Face, Kaggle und Expo. Das ist der sicherste Kostendeckel.
4. **Schlüssel nie in den Chat** oder in eine Datei im Repo.

## Vor dem Store

- **Eigener Unterschrift-Schlüssel** statt des Testschlüssels, den jeder kennt. Google Play bewahrt den eigentlichen App-Schlüssel auf; verliert Ayman seinen
  Hochlade-Schlüssel, lässt er sich ersetzen. Datei und Passwort an zwei Orten sichern, nie im Repo.
- Prüflauf mit der fertigen App, ohne „ACHTUNG“.

## Falls später Konten, Freunde-Liste oder Bezahlung dazukommen

Dann gilt das Video Wort für Wort. Vorher hier nachlesen:
- Jede Tabelle sperren, dann einzeln erlauben: Nutzer sehen und ändern nur eigene Zeilen, auch beim Ändern und Löschen. Mit zwei Test-Konten ausprobieren.
- Preis, Abo und Rechte entscheidet immer der Server, nie die App.
- Grenzen je Nutzer und je Anschluss auf dem Server, gezählt an einer Stelle, die der Nutzer nicht ändern kann.
- Harter Kostendeckel und Warnung beim Anbieter, bevor der erste Nutzer kommt.
- Geheime Schlüssel nur auf dem Server; alles mit `EXPO_PUBLIC_` ist öffentlich. Anmelde-Token in `expo-secure-store`, nicht in AsyncStorage.

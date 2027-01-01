# Store-Texte (Entwurf)

Stand: 29.12.2026. Entwurf, keine Rechtsberatung. Vor dem Eintragen [NAME] ersetzen und mit der fertigen App vergleichen.

## 1. Name und Kurztexte

- **Name (höchstens 30 Zeichen, Google und Apple):** [NAME]. Nicht „Tarteel“ und nichts, was danach klingt. „Koran-App“ ist sehr allgemein und schwer zu finden.
- **Kurzbeschreibung (höchstens 80 Zeichen):**

> Koran lesen, hören und auswendig lernen. Mit Hinweisen zu deiner Rezitation.

(76 Zeichen)

- **Untertitel für Apple (höchstens 30 Zeichen):** Lesen, rezitieren, einprägen
- **Kategorie:** Bildung

## 2. Lange Beschreibung (höchstens 4.000 Zeichen)

[NAME] hilft dir, den Koran zu lesen, deine Rezitation zu üben und Verse auswendig zu lernen.

Du rezitierst, die App hört zu. Danach siehst du Wort für Wort, was gepasst hat, was gefehlt hat und wo du noch einmal hinhören solltest.

LESEN UND HÖREN
• Alle 114 Suren im arabischen Uthmani-Text
• Tippe auf ein Wort und höre seine Aussprache
• Sieben Rezitationen von fünf bekannten Rezitatoren
• Mitlesen: Das gerade gesprochene Wort leuchtet auf
• Verse wiederholen, Tempo von 0,75 bis 1,25

ÜBEN
• Hinweis bei ausgelassenen und falschen Wörtern
• Hinweis, wenn Buchstaben oder Vokale anders klingen
• Nach der Aufnahme: deine Stelle und die richtige Aussprache nacheinander anhören

AUSWENDIG LERNEN
• Verse verdecken und aus dem Kopf rezitieren
• Gelernte Verse werden gemerkt

DEINE STIMME BLEIBT BEI DIR
Die App wertet Aufnahmen auf deinem Handy aus und schickt sie nirgendwohin. Kein Konto, keine Werbung. Du kannst das Speichern der Aufnahmen ausschalten.

WAS DIE APP NICHT KANN
Die Erkennung macht Fehler. In unserem Test mit 159 Lernenden und einem Vers fand sie 14 von 22 Wörtern mit einem echten Aussprachefehler. 36 von 1.226 richtigen Wörtern markierte sie zu Unrecht. Bei anderen Versen und Stimmen kann das Ergebnis schlechter sein. Tadschwid und die genaue Länge der Dehnung prüft sie nicht.

WICHTIGER HINWEIS
Dieser Koranlehrer ist ein Modell künstlicher Intelligenz, das Fehler machen kann. Er dient ausschließlich als Unterstützung und darf nicht als verlässlich angesehen werden. Er ersetzt keinen fachkundigen, autorisierten Lehrer, denn der Koran wird ausschließlich durch mündliche Überlieferung (Mushafahah) weitergegeben.

هذا المعلّم القرآني نموذج ذكاء اصطناعي قد يخطئ؛ فهو للإعانة فقط ولا يُعتمد عليه، وليس بديلاً عن معلّمٍ مُتقِنٍ مُجاز؛ لأنّ القرآن لا يُؤخذ إلا بالمشافهة.

GUT ZU WISSEN
Zum Rezitieren lädt die App einmal etwa 352 MB, am besten im WLAN. Danach geht das Üben ohne Internet. Rezitationen und Wort-Aussprache brauchen Internet.

Koran-Text: Tanzil-Projekt. Rezitationen: MP3Quran.net, Quran Foundation (quran.com) und die in der App genannten Rezitatoren. Diese App ist unabhängig und kein offizielles Angebot der Quran Foundation.

(2163 Zeichen, gezählt mit dem Platzhalter [NAME])

**Woher die Zahlen kommen:** `tools/model/ears/README.md`, Abschnitt „Veröffentlicht am 29.12.2026 abends“, Zeilen „Fachleute“. Alle 159 lasen denselben Vers (5:109). Laut dieser Datei sind die Werte eher etwas zu günstig, weil Grenzen an diesen Aufnahmen gewählt wurden. Gemessen am Rechner, noch nicht auf einem Handy. Bei neuer Erkennung neu messen und hier ändern.

**Nicht schreiben:** „erkennt alle Fehler“, „ersetzt den Lehrer“ (die Lizenz verbietet es), „prüft Tadschwid“, „82 % erkannt“ (galt nur für künstlich eingesetzte Fehler).

## 3. Google: Fragen zur Datensicherheit

Grundlage: [Hilfe von Google](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en), geprüft am 29.12.2026. Was nur auf dem Gerät verarbeitet wird, muss nicht angegeben werden. Was die App an fremde Server schickt, zählt als „erhoben“, auch wenn du es nie siehst. Beim internen Test brauchst du das Formular noch nicht, beim geschlossenen schon.

| Frage | Antwort | Warum |
|---|---|---|
| Erhebt oder teilt die App Nutzerdaten? | **Ja** (vorsichtiger Weg) | Beim Abspielen geht die gewählte Sure oder das Wort an MP3Quran.net oder die Quran Foundation. quran.com nennt in seiner [Erklärung](https://quran.com/privacy) Protokolle mit IP-Adressen |
| Welche Art? | App-Aktivitäten → Andere Aktionen | Welche Sure oder welches Wort abgespielt wird. Passt am ehesten |
| Sprach- oder Tonaufnahmen? | **Nein** | Die Aufnahme verlässt das Handy nicht |
| Standort, Name, E-Mail, Geräte-Kennung, Absturzdaten? | Nein | Die App fragt nichts davon ab und schickt nichts davon |
| Nur kurz im Speicher verarbeitet? | Nein | Wir wissen nicht, wie lange die Server Zugriffe speichern |
| Weitergegeben? | Nein | Google nimmt Übertragungen aus, die der Nutzer selbst auslöst und erwartet |
| Pflicht oder freiwillig? | Freiwillig | Lesen und Üben gehen ohne Abspielen |
| Zweck? | App-Funktionen | |
| Verschlüsselt übertragen? | Ja | Alle Adressen beginnen mit `https` |
| Löschung beantragen möglich? | Nein | Du hast keine Daten. Auf dem Handy löscht jeder selbst |

„Keine Daten erhoben“ wäre nur vertretbar, wenn die Quran Foundation bestätigt, dass sie Abrufe nicht speichert. Bis dahin ist die vorsichtige Antwort sicherer.

### Weitere Angaben bei Google

| Punkt | Antwort |
|---|---|
| Werbung | Nein |
| Anmeldung nötig | Nein. Hinweis für die Prüfer: „Kein Konto nötig. Zum Testen Sure 112 öffnen, Üben wählen, die Spracherkennung laden (352 MB) und den Vers laut lesen.“ |
| Zielgruppe | Empfehlung: ab 13. Wer jüngere Kinder ankreuzt, muss Googles [Familien-Regeln](https://support.google.com/googleplay/android-developer/answer/9867159?hl=en) erfüllen. Dann keine kindlichen Bilder im Store |
| Altersfreigabe | Fragebogen ehrlich ausfüllen: keine Gewalt, kein Glücksspiel, kein Austausch zwischen Nutzern |
| Dienst im Hintergrund | Medienwiedergabe: „Der Nutzer startet eine Rezitation. Sie läuft bei gesperrtem Bildschirm weiter.“ Dazu das Video |
| Mikrofon | „Nur während einer Aufnahme, die der Nutzer startet. Auswertung auf dem Gerät.“ |
| Datenschutz-Adresse | [LINK], öffentlich und ohne Anmeldung, zusätzlich in der App |

## 4. Apple: Angaben zum Datenschutz

Grundlage: [Apples Erklärung](https://developer.apple.com/app-store/app-privacy-details/), geprüft am 29.12.2026.

- **Audiodaten:** nicht angeben, Verarbeitung nur auf dem Gerät.
- **Nutzungsdaten → Andere Nutzungsdaten:** angeben. Zweck App-Funktion, nicht mit der Person verknüpft, kein Tracking. Gleicher vorsichtiger Grund wie bei Google.
- **Mikrofon-Text** (schon in `app.json`): „Die App hört deiner Rezitation zu, um Fehler zu erkennen. Die Aufnahme bleibt auf deinem Handy.“ Vorschlag: „auf deinem Gerät“, weil die App auch auf dem iPad läuft.
- **Händler-Angabe für die EU:** Als Hobby ohne Einnahmen vermutlich „kein Händler“, [entscheiden musst du](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/). Bei Einnahmen neu prüfen.
- **Preis nicht** in Name, Untertitel oder Bilder schreiben (Regel 2.3.7).

## 5. Bilder

Die Bilder in `docs/screenshots/morgenlicht/` sind vom 22.12. und zeigen noch die alte Gestaltung. Neue Bilder aus der fertigen App auf einem Handy machen, damit sie zum heutigen Stand passen.

| Nr. | Bildschirm | Text über dem Bild |
|---|---|---|
| 1 | Ergebnis mit einem markierten Wort | Sieh, wo du noch einmal hinhören solltest |
| 2 | Lesen, Al-Fatiha | Lies den Koran in Ruhe |
| 3 | Aufnahme läuft | Rezitiere, die App hört zu |
| 4 | Anhören mit leuchtendem Wort | Hör zu und lies Wort für Wort mit |
| 5 | „Du“ und „Richtig“ im Ergebnis | Vergleiche dich mit der richtigen Aussprache |
| 6 | Auswendig mit verdeckten Wörtern | Lerne Verse auswendig |
| 7 | Suren-Liste mit Fortschritt | Behalte deinen Fortschritt im Blick |
| 8 | „Über die App“ mit KI-Hinweis | Eine Hilfe, kein Ersatz für deinen Lehrer |

**Größen**
- [Google](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en): 2 bis 8 Handy-Bilder, je Seite 320 bis 3.840 Punkte, 9:16. Dazu Symbol 512 × 512 und Titelbild 1024 × 500. Unser Symbol hat 1024 × 1024 und muss verkleinert werden, das Titelbild fehlt.
- [Apple](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/): 1 bis 10 Bilder, zum Beispiel 1290 × 2796 oder 1179 × 2556, ohne Transparenz. iPad-Bilder nur, wenn die App eigens fürs iPad gemacht ist, das ist sie nicht (`supportsTablet: false`). Ab April 2027 verlangt Apple bei neueren Fassungen auch Bilder für das iPhone Duo.

Arabischer Text auf den Bildern muss vollständig und unverändert sein, bitte jemanden mit Koran-Wissen drüberschauen lassen.

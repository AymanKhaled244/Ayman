# HANDOVER – Koran-App

Stand: 22.12.2026. Alles Wichtige, um in einem neuen Chat ohne Vorwissen weiterzuarbeiten.
Aktueller Stand und To-dos stehen zusätzlich in `STATUS.md` (immer aktuell halten).

---

## Für Ayman: so startest du den neuen Chat

1. Neuen Chat in Claude Code öffnen und das gewünschte Modell auswählen.
2. Repository **AymanKhaled244/Ayman** auswählen.
3. Umgebung **„Ayman“** auswählen, **nicht** „Default“. Nur dort sind deine Schlüssel für Hugging Face und Expo hinterlegt.
4. Diese Nachricht einfügen:

> Wechsle auf den Branch `claude/koran-app-start` und lies zuerst `koran-app/HANDOVER.md`, dann `koran-app/STATUS.md` und `koran-app/AGENTS.md`. Arbeite genau dort weiter, auf demselben Branch.

5. Im alten Chat dann nichts mehr in Auftrag geben. Zwei Chats gleichzeitig am selben Code überschreiben sich gegenseitig.

---

## 1. Worum es geht

Eine App zum Koran-Lernen: Man rezitiert, die App hört zu und zeigt Wort für Wort, was richtig, falsch oder ausgelassen war. Zielgruppe: Muslime, jung und alt. iPhone zuerst, Android (Samsung) später.

**Ayman:** 18–19, macht gerade Abitur, hat null Programmiererfahrung und ein iPhone, keinen Mac.

**So will Ayman arbeiten:**
- Claude schreibt den kompletten Code. Ayman bekommt nur Aufgaben, die nur Ayman machen kann (Konten, am Handy testen, Aufnahmen).
- Alles erklären wie einem Anfänger: welcher Knopf, wo klicken. Keine Fachbegriffe ohne Erklärung.
- Deutsch, kurz, direkt und ehrlich, keine Floskeln, immer mit klaren nächsten Schritten.
- `STATUS.md` aktuell halten: wo wir stehen, was kommt, was Ayman tun muss.

## 2. Entscheidungen von Ayman (nicht neu diskutieren)

- Erkennung läuft **auf dem Handy**, gratis für alle. Lernen zuerst, Geld später (Werbung, aber nie während der Rezitation).
- **Genauigkeit vor Geschwindigkeit.** Neue iPhones haben Vorrang, iPhone 11–13 nur „halbwegs benutzbar“.
- Design **B „Morgenlicht“**, **hell ist Standard**, dunkel wählbar. Ayman findet es „echt gelungen“, also nicht umbauen.
- Fehler sind **rot**, dazu Ton **1 (Holz-Tok)**, sanft und nicht demotivierend.
- Wort antippen → Aussprache hören. Rezitationen großer Scheichs mit Mitlesen Wort für Wort.
- **Kein Geld ausgeben, bevor bewiesen ist, dass die Erkennung funktioniert.** Das Apple-Konto (99 €/Jahr) kommt erst danach.
- Name darf nicht „Tarteel“ sein, und die App darf nicht so aussehen. Endgültiger Name ist offen („KoranApp“ ist der Arbeitstitel).

## 3. Was fertig ist

| Bereich | Stand |
|---|---|
| Suren-Liste, Lesen, Üben, Auswendig, Einstellungen, Über die App | fertig |
| Design Morgenlicht hell und dunkel, Symbol, Startbild | fertig |
| Aufnahme, Modell-Download, Erkennung, Live-Rückmeldung mit Ton und Vibration | programmiert, **nie auf einem echten iPhone gelaufen** |
| Wort-Audio, 7 Rezitatoren, Mitlesen | fertig, im Browser mit echtem Ton getestet |
| Sprachmodelle | online: huggingface.co/KoranApp/koran-app-models |
| Testversion in Expo Go (ohne Spracherkennung) | lief bei Ayman auf dem iPhone |
| Gratis-Testseite für die Spracherkennung | online, siehe Abschnitt 5 |

## 4. Technik in Kürze

- Expo SDK 58, React Native 0.88, TypeScript, Expo Router (`src/app`). `ios/` und `android/` nie von Hand anlegen. Vor Expo-Code `AGENTS.md` lesen.
- `src/quran` Text (Tanzil, **nie verändern**, nicht NFC-normalisieren; arabische Test-Texte als `\u`-Escapes) · `src/recitation` Abgleich, Einstieg `evaluateRecitation` · `src/speech` Aufnahme, Modell, whisper.rn · `src/audio` Rezitationen · `src/state` · `src/theme` · `modules/recording-haptics` eigenes Swift-Modul (Vibration bei Aufnahme, iCloud-Backup-Ausnahme).
- **Zwei Modelle**, Wahl nach Arbeitsspeicher in `src/speech/modelConfig.ts`: ab 5,5 GB *whisper-turbo-quran* (574 MB), sonst *whisper-small-ar-quran* (264 MB). Neue Modell-Datei = neuer Dateiname.
- Regeln aus dem Modelltest (`tools/model/REPORT.md`): **kein Start-Prompt** (mit dem erwarteten Vers als Prompt 29 % Fehler), Greedy statt Beam, Segmente mit Leerzeichen verbinden, Aufnahmen über 28 s an Pausen teilen.
- Al-Fatiha am Stück: Die Modelle verschlucken oft die Basmala. Sie wird dann neutral gezeigt, nicht als Fehler.
- Audio-Quellen und Pflicht-Nennung: `docs/audio-sources.md`. Zeitdaten höchstens 7 Tage speichern und nie ins Repo legen.

**Prüfen** (in `koran-app/`): `npm install`, `npx tsc --noEmit -p .`, `npx jest` (466 Tests grün), `npx expo-doctor`. `npm run lint` meldet 20 bekannte React-Regel-Fehler in `RecordButton`, `useRecitationSession` und `recorder`; sie stören die App nicht.

**Zugänge und Stolpersteine:**
- Hugging Face und Expo sind über die Umgebung „Ayman“ angemeldet; der Schlüssel wird unterwegs eingesetzt. Programme brauchen nur einen Platzhalter, z. B. `EXPO_TOKEN=proxy-injected`. Echte Schlüssel nie in Chat oder Repo (**das Repo ist öffentlich**).
- GitHub-Releases sind in dieser Umgebung gesperrt, deshalb liegen die Modelle bei Hugging Face.
- Push: `git -c push.negotiate=true push origin claude/koran-app-start`. Der Standard-Branch des Repos ist ein anderer.
- Nicht im Repo, also im neuen Chat weg: `tools/model/work/` (gebautes whisper.cpp, Test-Audio, Rohmodelle). Neu erzeugen: `tools/model/README.md`.

**Testversion für Expo Go neu starten** (Ayman schreibt dann „Testversion neu starten“):
```
cd koran-app && EXPO_TOKEN=proxy-injected CI=0 npx expo start --go --tunnel --port 8081
```
In der Ausgabe steht `https://c-….on.expo.app`. Ayman bekommt denselben Link mit `exp://` statt `https://` und öffnet ihn in Safari. Er ändert sich bei jedem Start und gilt nur, solange der Chat aktiv ist.

## 5. Woran gerade gearbeitet wird

<!-- STAND-ANFANG -->
**Gratis-Testseite für die Spracherkennung** (`tools/test-space/README.md`): online unter https://huggingface.co/spaces/KoranApp/koran-test, privat, Ayman muss in Safari bei Hugging Face angemeldet sein. Die Erkennung läuft als WebAssembly **im Browser des iPhones** (Server-Spaces kosten bei Hugging Face Geld), mit denselben Modellen und derselben Auswertung wie die App. Am iPad kam sie zuerst ohne Design und Programm an (Safari + privater Space → 401 für Nebendateien); seitdem steckt alles in einer Datei, in Chromium im nachgestellten iframe durchgetestet. **Aufnahme in echtem Safari noch unbestätigt.** Unklar: Mikrofon in Safari (Hugging Face erlaubt es im iframe), Tempo, Speicher beim großen Modell. Langsam: kleines Modell hier 50–70 s pro Vers, großes mehrere Minuten; das sagt nichts über das Tempo der App.
Offene Frage an Ayman: Seite auf „öffentlich“ stellen? Dann geht die direkte Adresse mit mehreren Rechenkernen und ohne Anmeldung. Nach Änderungen an `src/recitation`: `npm run deploy`.

**Neue Erkennung (wichtigster Punkt).** Ayman hat getestet: Richtige Wörter wurden immer wieder rot. An Laien-Aufnahmen nachgestellt: Die bisherige Erkennung macht dort 12 % der richtigen Wörter rot. Der neue Ansatz in `src/recitation/acoustic` prüft den erwarteten Vers direkt am Ton und kommt auf 1 %. Preis: Ähnlich klingende Verwechslungen findet er seltener (etwa 7 von 10). Seit dem Luqman-Test prüft ein „zweiter Blick“ (`wordCheck.ts`, `recheck.ts`) auch Vorsilben, Endungen und Kurzvokale; neue Stufen `vowel` („Vokal prüfen“) und `unsure` (Muqatta'at). Dehnung (Madd) ist bewusst noch nicht gebaut. Zahlen, Vorbehalte und widerlegte Ideen: `tools/model/acoustic-test/README.md`. Auf der Testseite als „Neu“ voreingestellt, **in der App noch nicht eingebaut**. Reihenfolge: 1. Ayman bestätigt es mit eigener Stimme. 2. Einbau in die App (onnxruntime-react-native oder CoreML, ungeprüft; Live-Rückmeldung neu denken; Lizenz-Nennung in „Über die App“). 3. Falls es nicht reicht: Modell mit Laien-Stimmen nachtrainieren, das kostet Grafikkarten-Zeit und braucht Aymans Zustimmung.

**Fehler-Test** (`tools/model/error-test/README.md`): 113 Clips mit absichtlichem Fehler. Kleines Modell: 109 erkannt, kein Fehlalarm in 42 richtigen Clips. Neue Regel in `src/recitation/differentWord.ts` erkennt ähnliche, aber falsche Wörter (vorher 16, jetzt 27 von 29). Voller Turbo-Lauf: 105 von 113 erkannt, ebenfalls kein Fehlalarm. Turbo bemerkt Fehler also nicht besser, markierte aber im Modelltest seltener richtige Wörter rot (3 statt 8 von 1488). **Offen:** ob das kleine, viel schnellere Modell für alle iPhones reicht. Das entscheiden erst Aufnahmen mit normalen Stimmen, bis dahin die Modellwahl nicht ändern.
<!-- STAND-ENDE -->

## 6. Nächste Schritte

1. Ayman testet die Testseite mit eigener Stimme: richtig rezitieren, ein Wort auslassen, ein Wort falsch sagen. Auffälligkeiten mit Sure und Vers notieren.
2. Schwächen gezielt beheben. Wichtigster Fehler ist, wenn **richtige** Wörter rot werden.
3. Überzeugt die Erkennung: Ayman holt das Apple-Developer-Konto, dann EAS-Build und TestFlight. Erst dort lassen sich Live-Rückmeldung, Tempo und Ton am Sperrbildschirm prüfen.
4. Danach: Name, Einstellung „genau/schnell“, Fortschrittsseite, Android.

## 7. Ehrliche Risiken

- Auf einem echten iPhone ist die Erkennung noch nie gelaufen. Tempo (geschätzt 1–4 s pro Vers ab iPhone 14) und Live-Modus sind unbewiesen.
- Die Fehlerraten im Modelltest (1 % und 2,3 %) sind zu optimistisch: Profi-Rezitatoren, die vermutlich auch in den Trainingsdaten waren. Kinder, Frauen, Anfänger und laute Räume sind ungetestet.
- Tadschwid und Vokalfehler erkennt die App nicht, nur Wörter.
- Die Schnittstelle für die Mitlese-Zeiten ist bei quran.com als veraltet markiert. Fällt sie weg, fehlt nur das Aufleuchten.

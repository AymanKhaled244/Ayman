# HANDOVER – Koran-App

Stand: 29.12.2026. Alles Wichtige, um in einem neuen Chat ohne Vorwissen weiterzuarbeiten.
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

Eine App zum Koran-Lernen: Man rezitiert, die App hört zu und zeigt Wort für Wort, was richtig, falsch oder ausgelassen war. Zielgruppe: Muslime, jung und alt. Android zuerst, weil es dort ohne Store und ohne Geld geht; iPhone, sobald sich das Apple-Konto lohnt.

**Ayman:** 18–19, macht gerade Abitur, hat null Programmiererfahrung und iPhone und iPad, keinen Mac.

**So will Ayman arbeiten:**
- Claude schreibt den kompletten Code. Ayman bekommt nur Aufgaben, die nur Ayman machen kann (Konten, am Handy testen, Aufnahmen).
- Alles erklären wie einem Anfänger: welcher Knopf, wo klicken. Keine Fachbegriffe ohne Erklärung.
- Deutsch, kurz, direkt und ehrlich, keine Floskeln, immer mit klaren nächsten Schritten.
- `STATUS.md` aktuell halten: wo wir stehen, was kommt, was Ayman tun muss.

## 2. Entscheidungen von Ayman (nicht neu diskutieren)

- Erkennung läuft **auf dem Handy**, gratis für alle. Lernen zuerst, Geld später. **Nie Werbung** (Lizenz seit 29.12.2026); erlaubt sind Spenden und Bezahlfunktionen mit kostenlosem Weg für alle, die nicht zahlen können.
- **Genauigkeit vor Geschwindigkeit.** Neue iPhones haben Vorrang, iPhone 11–13 nur „halbwegs benutzbar“.
- Design **„Papier und Grün“** seit 31.12.2026, von Ayman aus drei Varianten gewählt. Gelb und Schwarz lehnt er ab. Regeln in `DESIGN.md`, Zielgruppe in `PRODUCT.md`. **Hell ist Standard**, dunkel wählbar.
- Fehler sind **rot**, dazu Ton **1 (Holz-Tok)**, sanft und nicht demotivierend.
- Wort antippen → Aussprache hören. Rezitationen großer Scheichs mit Mitlesen Wort für Wort.
- **Kein Geld ausgeben, bevor bewiesen ist, dass die Erkennung funktioniert.** Das Apple-Konto (99 €/Jahr) kommt erst danach.
- Name darf nicht „Tarteel“ sein, und die App darf nicht so aussehen. Endgültiger Name ist offen („KoranApp“ ist der Arbeitstitel).

## 3. Was fertig ist

| Bereich | Stand |
|---|---|
| Suren-Liste, Mushaf-Seiten (`src/quran/mushaf.ts`, `pages.ts`, `src/components/MushafPage.tsx`, große Schrift `MushafFlow.tsx`, Daten `tools/mushaf/`), Auswendig, Einstellungen, Über die App | fertig |
| Design „Papier und Grün“ hell und dunkel, Symbol, Startbild (`tools/icon/build.mjs`) | fertig, im Browser und im Android-Emulator geprüft, auf echten Handys noch nicht |
| Aufnahme, Modell-Download, Erkennung, Live-Rückmeldung mit Ton und Vibration | programmiert, **nie auf einem echten Handy als App gelaufen** |
| Wort-Audio, 33 Rezitationen, durchlaufendes Anhören mit Umblättern | fertig, im Browser mit echtem Ton getestet, als App auf keinem Handy |
| Sprachmodell | online: huggingface.co/KoranApp/koran-app-models |
| Testversion in Expo Go (ohne Spracherkennung) | lief bei Ayman auf dem iPhone |
| App im Browser mit Erkennung (für das iPhone) | online, `tools/web-app/README.md`; die alte Testseite wird nicht mehr hochgeladen |

## 4. Technik in Kürze

- Expo SDK 58, React Native 0.88, TypeScript, Expo Router (`src/app`). `ios/` und `android/` nie von Hand anlegen. Vor Expo-Code `AGENTS.md` lesen.
- `src/quran` Text (Tanzil, **nie verändern**, nicht NFC-normalisieren; arabische Test-Texte als `\u`-Escapes); Verse für die Anzeige immer mit `getVerseWords` in Wörter teilen, nie mit `split(' ')` (sonst verrutschen Markierungen) · `src/recitation/acoustic` Erkennung, Einstieg `recognize.ts` (App und Testseite benutzen dieselbe Funktion) · `src/recitation/liveAligner.ts` Live-Anzeige · `src/speech` Aufnahme, Modell-Download, `letterModel.ts` · `src/audio` Rezitationen · `src/state` · `src/theme` · `modules/quran-ear` eigenes Modul: Modell rechnen (Android, iOS), Aufnahme (Android) · `modules/recording-haptics` Swift-Modul (Vibration bei Aufnahme, iCloud-Backup-Ausnahme).
- **Vier Modelle** (352 MB, ein Download, online seit 29.12. abends, Commit 373fee1): Aussprache-Modelle siehe `tools/model/ears/README.md`. Hauptmodell `quran-letters-int8-v1.onnx` (174 MB), unveränderte Kopie von mrmuminov/quran-fastconformer-ctc-ar auf NVIDIA-Basis, beide CC BY 4.0 und **beide müssen in „Über die App“ genannt werden**. Es liefert alle 40 ms, wie wahrscheinlich jeder Buchstabe ist; der erwartete Vers wird direkt daran geprüft. Neue Modell-Datei = neuer Dateiname in `src/speech/modelConfig.ts`.
- Whisper („Genau“/„Schnell“) ist seit 22.12.2026 entfernt; alter Stand: Commit `617c429`.
- Audio-Quellen und Pflicht-Nennung: `docs/audio-sources.md`. Quelle wechseln: `SOURCE_ORDER` in `src/audio/sources.ts`. Zeitdaten nie ins Repo legen; Speicherdauer je Quelle steht dort.

**Prüfen** (in `koran-app/`): `npm install`, `npx tsc --noEmit -p .`, `npx jest --testTimeout=20000` (511 Tests), `npx eslint src modules tools` (0 Fehler; alte Ordner `tools/test-space/wasm` und `tools/model/work` ausnehmen, falls vorhanden), `npx expo-doctor`.

**Zugänge und Stolpersteine:**
- Hugging Face und Expo sind über die Umgebung „Ayman“ angemeldet; der Schlüssel wird unterwegs eingesetzt. Programme brauchen nur einen Platzhalter, z. B. `EXPO_TOKEN=proxy-injected`. Echte Schlüssel nie in Chat oder Repo (**das Repo ist öffentlich**).
- GitHub-Releases sind in dieser Umgebung gesperrt, deshalb liegen die Modelle bei Hugging Face.
- Push: `git -c push.negotiate=true push origin claude/koran-app-start`. Der Standard-Branch des Repos ist ein anderer.
- Nicht im Repo, also im neuen Chat weg: Modell-Datei, Aymans Aufnahmen, Android-SDK. Aufnahmen und Ton nie ins Repo legen.

**Testversion für Expo Go neu starten** (Ayman schreibt dann „Testversion neu starten“):
```
cd koran-app && EXPO_TOKEN=proxy-injected CI=0 npx expo start --go --tunnel --port 8081
```
In der Ausgabe steht `https://c-….on.expo.app`. Ayman bekommt denselben Link mit `exp://` statt `https://` und öffnet ihn in Safari. Er ändert sich bei jedem Start und gilt nur, solange der Chat aktiv ist.

## 5. Woran gerade gearbeitet wird

<!-- STAND-ANFANG -->
**Testseite** (`tools/test-space/README.md`): seit 22.12.2026 **öffentlich** (Aymans Entscheidung), https://koranapp-koran-test.static.hf.space, ohne Anmeldung. Gleiches Modell und gleiche Auswertung wie die App, rechnet im Browser. Läuft bei Testern auf iPhone, iPad und Android. Nach Änderungen an `src/recitation`: `npm run deploy`, danach mit `e2e.mjs` prüfen.

**Erkennung.** Laien-Aufnahmen: rund 1 % der richtigen Wörter werden rot (Whisper: 12 %). Aymans Luqman-Aufnahmen: 114 von 115 richtig (7:13 ist ein echter Versprecher); in der Fehler-Aufnahme werden alle absichtlichen Fehler gefunden, die Schwellen wurden aber **an genau dieser Aufnahme eingestellt**. Ähnlich klingende Verwechslungen: 22 von 29. Stufen `vowel` („Aussprache prüfen“) und `unsure` (Muqatta'at). Dehnung (Madd) ist bewusst nicht gebaut. Live werden nur grobe Fehler sofort gemeldet, feine erst nach dem Stopp. Zahlen und Vorbehalte: `tools/model/acoustic-test/README.md`.

**Typische Fehler (31.12.):** `typical.ts` macht die App bei bekannten Lernfehlern mutiger (kufwan, yalad, ṣ wie s, ḍ wie d …), nur als blauer Hinweis. Ayman nennt solche Fehler gern selbst: neue Stellen dort in `PLACES`/`CONFUSED` eintragen, vorher an bestätigt richtigen Lesern prüfen. Zahlen und Datenquellen: `tools/model/ears/README.md`, „Typische Fehler“.

**Beobachtet:** Ist der Rechner überlastet, geht Ton verloren (1,2 s von 122 s), und ein richtiges Wort wird „ausgelassen“. Auf langsamen Handys prüfen.

**Android-App:** zuletzt am 30.12.2026 abends gebaut (Commit 0437c67, vier Modelle, `docs/android-bauen.md`), Ayman hat sie im Chat bekommen; diese Fassung wurde noch nirgends gestartet. Die Fassung vom 24.12.: Im Emulator ohne Absturz: Modell laden, Aufnahme, Ergebnis, Moduswechsel. Nie auf einem echten Handy. Signiert mit dem **öffentlichen** Debug-Schlüssel der Expo-Vorlage: nur für wenige Bekannte, vor breiter Verteilung eigener Schlüssel (dann Neuinstallation, Lernstand weg). Der Rechenaufwand steigt mit den Fehlern: 13 s Rezitation mit zwei Fehlern brauchten 7 Modellaufrufe. Kurze Wörter, die nur teilweise verschluckt sind, können als richtig durchgehen.
**Eigene Aufnahmen** (`src/recordings`, `tools/test-space/public/recordings.js`): nur auf dem Gerät, App an, Webseite aus (Tester sollen nichts hinterlassen). Kein Konto, kein Server. iPhone nur über die Webseite, weil das Apple-Konto fehlt.
**Hör dich an** (24.12.2026, App und Testseite, nie als App auf einem echten Handy): Im Ergebnis hat jede markierte Stelle „Du“ (eigene Aufnahme mit rund einem Wort davor und danach) und „Richtig“. `originalTime.ts` rechnet Rahmen in Zeiten der Aufnahme um (`result.times`), `src/state/ownClips.ts` wählt den Ausschnitt, `useOwnAudio.ts` (App) und `places.js` (Testseite) spielen ihn. Ohne Speichern bleibt die Datei bis zum Verlassen des Ergebnisses im Cache; Reste räumt der nächste App-Start weg.

**Rückmeldungen der ersten Tester** (24.12.2026). Am häufigsten: falsche Endvokale blieben grün. Ursache: Niemand prüfte sie, und das Modell schreibt im ganzen Vers den bekannten Text hin. Lösung, der „dritte Blick“ (`soundLook.ts`, `soundCheck.ts`): Jedes grüne Wort wird ohne Nachbarn gehört, Verdächtige zusammen mit dem nächsten Wort. Fast alles davon ist nur ein Hinweis (blau, „Aussprache prüfen“). Dazu:
- `repair.ts`: In langen Stücken zerfällt das Modell manchmal zu Buchstabensalat (Tester: Basmala rot, obwohl richtig). Solche Stellen werden satzweise neu gehört, ohne Blick auf den Soll-Text.
- `readings.ts`: Stellen mit zwei richtigen Lesungen (30:54, ص mit kleinem س).
- Nicht geprüft: Endvokal vor einer Pause, Tanwin gegen Kurzvokal, wo er im nächsten Buchstaben aufgeht. Ab etwa 2 Minuten Ton bleiben die unverdächtigsten Wörter ohne dritten Blick.
- Testseite: zwei Kerne, wenn der Browser sie freigibt; nach einem Absturz eine Woche lang einer. `?kerne=1` zum Vergleichen, Rechenzeit unter „Technische Details“.

**Abschlussmessung** an 1.493 zurückgehaltenen Clips, ein einziger Lauf (Stand c0fd5c1, vorher e9fb0e8). Danach nicht mehr eingestellt; wer an diesen Clips Schwellen dreht, verbraucht den Test.

| Gefunden (rot oder blau) | vorher | Normal | Streng |
|---|---|---|---|
| Endvokal, Profi-Schnitt (74) | 0 | 70 | 70 |
| Endvokal, ganze kurze Suren (18) | 0 | 13 | 13 |
| Endvokal, Laien, Soll-Text geändert (117) | 1 | 73 | 82 |
| Vokal innen, Profi-Schnitt (49) | 18 | 44 | 45 |
| Vokal innen, Laien, Soll-Text geändert (124) | 48 | 86 | 97 |
| Vokal innen, echte Fehler in Sure 112 (7) | 0 | 2 | 3 |
| kufwan statt kufuwan, echt (40) | 0 | 25 | 30 |
| ähnlicher Buchstabe, Profi-Schnitt (44) | 17 | 30 | 36 |
| ähnlicher Buchstabe, synthetische Stimmen (114) | 9 | 24 | 32 |
| vom Prüfer markierte echte Fehler (7) | 0 | 0 | 0 |

| Richtiges zu Unrecht markiert | vorher | Normal | Streng |
|---|---|---|---|
| Laien, RetaSy (965) | 10 | **44 (4,6 %)** | 76 (7,9 %) |
| Laien, Sure 112 (443) | 3 | 10 (2,3 %) | 13 (2,9 %) |
| Laien, 5:109 (608) | 0 | 3 (0,5 %) | 4 (0,7 %) |
| Laien, sobolev (194) | 0 | 4 (2 %) | 7 (4 %) |
| Profis (765) | 0 | 1 (0,1 %) | 1 (0,1 %) |

**Ziel verfehlt:** Normal sollte bei Laien höchstens 1,5 % markieren, Streng 4 %. Fast alles Zusätzliche ist blau, rot blieb gleich (RetaSy 11 statt 10). Ob RetaSy-Sprecher dort teils wirklich ungenau lasen, ist ungeklärt. Gerechneter Ton 2,30 statt 1,75 × Aufnahmelänge. Vor einem Start im Store müssen die Fehlalarme bei Laien runter; dafür braucht es neue Laien-Aufnahmen zum Einstellen, nicht diese Clips.

**Kandidat für die nächste Runde:** Wortprüfer von Tilawa (MIT, v5 2,3 MB, v6 13,7 MB). Zusammen mit dem dritten Blick fand er an Profi-Schnitten mehr (Endvokal 93 statt 82 %, Buchstaben 84 statt 43 %), v6 hatte bei Laien die wenigsten Fehlalarme. Noch nicht eingebaut: Der Vorteil war bei gleichem Fehlalarm nicht eindeutig, und er braucht ein zweites Modell in App und Testseite.

**Ausgelassene Verse (24.12., Commit e5ea31c).** Meldung aus dem Test: Nach einem übersprungenen Vers kam nicht gleich ein Hinweis. Ursache: Die lange Dehnung am Versende galt als Aussetzer des Modells, der fehlende Vers blieb unmarkiert, live und oft auch nach dem Stopp. Jetzt: Grenze 3,2 s; live wird die Lücke nochmal angehört, bevor „ausgelassen“ kommt (`LiveAligner.confirmMissing`); ein ganzer Vers braucht nur einen Zwischenstand; Text „Vers 3 ausgelassen“ über dem Knopf. Gemessen an sechs Profi-Lesern (je ein Vers herausgeschnitten, 78 Fälle, live): 5 stumm, sonst Hinweis nach 1,5 bis 10,5 s, im Mittel gut 4 s. Vorher 9 von 71 stumm. Nach dem Stopp, Fatiha, 4 Leser: 1 von 12 nicht markiert, vorher 6. Live-Fehlalarm in 4 von 55 fehlerfreien Aufnahmen, keiner davon neu. Drei der Leser waren zuerst zurückgehalten, dann aber für die letzte Änderung mit angesehen. Laien-Aufnahmen mit ausgelassenem Vers und die Rechenzeit auf einem echten Handy sind ungemessen.

**Nur noch eine Bewertung, die strenge** (Aymans Entscheidung, 29.12.): Auswahl „Genauigkeit“ ist aus App und Testseite entfernt, die Grenzen von „Streng“ gelten immer. Preis, gemessen an 258 Laien-Clips (896 gehörte Wörter): blaue Hinweise 7,4 statt 3,8 %, rot gleich (1,0 %).

**Rückmeldung 29.12. abends** (An-Nasr und Quraisch, Testseite f2a37e8; fünf Aufnahmen erhalten, liegen nur lokal, nicht ins Repo):
- An-Nasr 21:58, laut Ayman richtig gelesen: naṣru blau („naṣra“) und wa-l-fatḥ „ausgelassen“, beides zu Unrecht. Mit der Aufnahme nachgestellt: naṣru lag an der alten Auswertung und ist in 373fee1 weg; wa-l-fatḥ „ausgelassen“ kam von der Ton-Umwandlung im Browser (alles über 8 kHz klappte in die Sprache) und von „bismillah“, das das Buchstaben-Modell am Anfang hinschreibt. Behoben in 87563c5: `src/speech/resample.ts`, zweiter Versuch mit Stille davor in `recognize.ts` (immer mit Stille wäre schlechter: RetaSy „richtig“ 61 statt 34 von 261 markiert).
- An-Nasr 21:59: fī (V. 2) und innahū (V. 3) wirklich ausgelassen und gefunden. jēʾa (Imala, Khalaf ʿan Hamza) statt jāʾa nicht gefunden: Lange Vokale wurden nur auf „zu kurz“ geprüft, 4-fache Dehnungen gar nicht. Neu in `ears.ts`: `other` (anderer langer Vokal, auch Imala). Zählt nur, wenn alle drei Aussprache-Modelle zustimmen. Online seit 373fee1, jēʾa wird in der Testaufnahme gefunden. Im Training (`corrupt`) fehlte dieser Fehler auch, ist ergänzt.
- Quraisch 22:04: ausgelassenes min (V. 4) und fehlendes m in īlāfihim (V. 2) gefunden; li-īlāfi (V. 1) blau „li-ilāfi“, laut Ayman richtig gelesen.
- „Du“ blieb am iPhone nach weiteren Aufnahmen stumm oder fehlte: vermutlich der alte Ton-Ausgang; jetzt nach jeder Aufnahme ein frischer. Am iPhone noch nicht bestätigt.

**Rückmeldung 30.12.** (erstes echtes Android-Handy mit Browser, Al-Fatiha 29 von 29 richtig; Aufnahmen Fatiha und Ikhlas eines Testers per WhatsApp: 29/29 und 15/15, kein Fehlalarm; eine weitere Fatiha 17:41, laut Ayman richtig: 29/29, aber Muaalem und Tajweed-v2 hören dort d/t statt ḍ in 7:7 und 7:8 und s statt ṣ in 6:1, Tilawa nicht, ungeklärt):
- „Aufnahme verschicken“ tat nichts: Fehler beim Teilen wurden verschluckt. Jetzt WAV auf Android, sonst Download mit Hinweis (a019552). Auf dem Gerät noch nicht bestätigt.
- Seite lief beim Rezitieren nicht mit: scrollte nur beim Verswechsel, und nach zwei langsamen Schritten war Live bis zum Neuladen aus. Jetzt läuft sie mit dem gelesenen Wort mit (4e89fdd). In der App ebenso (`longVerseScroll`), dort noch nie auf einem Gerät gesehen.

**yulid / yūlid in 112:3** (Aymans Aufnahme, 29.12.): yūlid blieb grün, obwohl das Modell es im ganzen Vers hingeschrieben hatte; gezählt wurde nur das einzeln gehörte, undeutliche Wort. Neue Regel in `soundLook.ts` (`WHOLE_SURE`): Steht der falsche Laut schon im ganzen Vers klar da, genügt es, dass das einzelne Wort nicht klar dagegen spricht. Unabhängige Kontrolle: 0 zusätzliche Hinweise in 896 richtigen Laien-Wörtern (höchster Wert dort 4,9, Grenze 6), eingebaute Fehler bei 8 Profis 44 statt 40 von 48. Ein falscher Hinweis auf dem Nachbarwort eines echten Fehlers. Die Aufnahme, an der die Regel entstand, ist kein unabhängiger Beleg; es fehlen weitere echte Fehler von Laien.
Dazu behoben: Sehr kurze Aufnahmen, in denen jedes Wort nur einen Vokal-Hinweis hatte, endeten mit „nichts verstanden“.
Der Test zu „Luqman mit Fehlern“ läuft nur noch mit der Fassung aus dem Browser. Die Datei-Fassung passte nicht mehr zu den strengen Grenzen und der Originalton lag hier nicht vor; wer ihn hat, kann sie mit `record-fixture.mjs` neu erzeugen.
Android-App (APK) mit allem gebaut am 29.12. (Commit f2a37e8), noch nicht gestartet.

**Test einer Bekannten (29.12., Suren 112 bis 114):** qul → qal, scharr → sarr, ghasiq → chasiq zu Unrecht blau; im ganzen Vers stand jeweils das richtige Wort. Seitdem zählt der ganze Vers mit (`WHOLE_AGAINST` in `soundLook.ts`). Gemessen: blaue Hinweise an richtigen Laien-Wörtern 66 → 44 von rund 896 (dieselben 258 Clips wie oben, also zum zweiten Mal benutzt), Profis 31 → 14 von 2920; dafür 128 statt 148 von 360 eingesetzten Fehlern gefunden. Ungeklärt: Im Roh-Text stand waqafa statt waqaba und ʿuqdi statt ʿuqadi, die App blieb grün; ohne die Aufnahme nicht nachstellbar. Dunkles statt helles a (waswās) kann das Modell nicht unterscheiden.

**Wichtigster Befund: Bei kleinen Lautfehlern in kurzen, bekannten Suren ist unser Modell die Grenze.** 360 eingesetzte Fehler (8 Profis, Suren 1, 109, 112–114, auch schnell und mit Handy-Klang): nur rund 40 % gefunden. Besserer Kandidat: `obadx/muaalem-fastconformer-base-v1` (120 MB int8, LiteRT, schreibt Laute statt Buchstaben, auf Aussprachefehler ausgelegt, sehr schnell). Freie Mitschrift ohne jede Einstellung: Vokale 150 statt 90 von 197, Endungen 49 statt 25 von 69, Buchstaben gleich (33 von 94), aber zu viele Markierungen bei Laien (81 von 224, ein Teil davon wohl echte Ungenauigkeiten wie t statt d). Erste Versuche, beide Modelle zu verbinden, fanden mehr bei weniger Fehlalarm an Profis; ein Teil der Wörter war dabei noch ohne Wert. **Lizenz QML 1.1:** kommerziell erlaubt, aber **keinerlei Werbung in der ganzen App**, bezahlte Funktionen nur mit kostenlosem Weg für alle, die nicht zahlen können, Pflicht-Hinweis (KI kann irren, ersetzt keinen Lehrer) auf Deutsch und Arabisch, Nutzung nach islamischem Recht. Entscheidung liegt bei Ayman, vorher nicht einbauen. Nur lokal gemessen. Ältere Fassung `muaalem-model-v3_1` steht unter MIT, ist aber 2,4 GB groß.

**Drei Modelle, ein Urteil (29.12.).** Aymans Entscheidungen: beste Kombination, Größe zweitrangig, Lizenz QML 1.1 akzeptiert (**die App zeigt nie Werbung**; Pflicht-Hinweis DE+AR vor der ersten Nutzung und in „Über die App“). Buchstaben-Modell + Tilawa v6 + Tajweed-v2, zusammen 226 MB. Eingesetzte Fehler bei unbekannten Stimmen: 235 statt 170 von 288 gefunden, Fehlalarme gleich. Alles in `tools/model/ears/README.md`, Code `verdict.ts`, `ears.ts`, `ctc.ts`, `earModels.ts`, `earFeatures.ts`. Ältere Absätze oben beschreiben den Stand mit einem Modell; die Schwellen in `soundLook.ts` gelten nur noch, wenn die Aussprache-Modelle nicht laden.

**Echte Lernende (29.12.):** Die 82 % gelten nur für eingesetzte Fehler. Bei 159 echten Lernenden findet die App 12 von 22 Fehlern (vor der Prüfung der Vokallänge 7). Gründe, Zahlen und der nächste Schritt (Training auf Kaggle) in `tools/model/ears/README.md`, Abschnitt „Echte Lernende“.

**Nachtrainieren ist doch möglich** (frühere Aussage „für 0 € nicht realistisch“ war zu streng): mrmuminov veröffentlicht Gewichte (`model.safetensors`, 437 MB) und Trainingscode unter CC BY 4.0, Kaggle bietet laut mehreren Quellen rund 30 h GPU je Woche gratis (Konto mit Telefonnummer). Grund für die Schwäche: trainiert nur auf 28 Profi-Lesern mit fehlerfreiem Text, deshalb schreibt es lieber den bekannten Vers als das Gehörte. Idee: Wörter aus Rezitationen neu mischen, sodass der Text nicht mehr vorhersagbar ist, dazu Laien-Aufnahmen mit Einverständnis. Nicht verwenden: IqraEval-Daten (CC BY-NC, nicht für eine App, die Geld verdient). RetaSy ist seit Dezember 2026 CC BY 4.0 und darf benutzt werden. Erfolg ist nicht sicher; erst ein kleiner Versuch.

**Zu klären:** Die Wort-Aussprache von quran.com zu 1:6 (Wort 2 und 3) klingt für das Modell am Ende nach -i statt -a. Jemand mit Koran-Wissen muss hineinhören. Datensatz QuranMB (1.642 Clips mit echten Fehlern): Etiketten erst nach Annahme von Bedingungen auf Hugging Face, entscheidet Ayman.

**Offen aus der Abschlussprüfung** (an 94876d2, nichts davon schwer):
- Sehr bekannte kurze Suren: Das Modell ergänzt aus dem Gedächtnis. 14 von 72 ersetzten Wörtern blieben grün, 12 davon in Sure 112 (künstlich geschnittener Profi-Ton).
- Falsches allerletztes Wort: wird oft nur „offen“, in Aymans Fehler-Aufnahme direkt nach dem Wort geschnitten 0 von 4 rot.
- `earlier` in `alignAcoustic.ts`: Wer einen Vers zu früh beginnt und das erste Wort auslässt oder falsch sagt, bekommt es etwas häufiger grün (künstlich 28 statt 22 von rund 880). Idee, nicht ausprobiert: nur gelten lassen, wenn im früheren Durchgang auch ein Nachbarwort richtig war.
- `alignWithoutSwallowing`: ein Fall, in dem ein ausgelassenes Wort dadurch grün wird (6:0, wenn 6:0 und 6:1 fehlen).
- Wiederholen einer Stelle: 3 von 24 zusammengeschnittenen Aufnahmen haben ein falsches rotes Wort, live kommen vereinzelt Fehl-Töne (6:4, 9:4 bis 9:7).
- Ohne Test: `s.to > from` in `forgiveCuts()` und `MIN_GAP_LETTERS` in `recognize.ts`.
<!-- STAND-ENDE -->

## 6. Nächste Schritte

1. Ayman testet die APK auf einem geliehenen Android-Handy (Modell, Sekunden bis zum Ergebnis, Screenshots).
2. Ayman testet auf der Testseite am iPhone eine andere Sure mit fünf aufgeschriebenen Fehlern (Screenshot, Liste, Sekunden).
3. Im Januar etwa 10 Tester, darunter Frauen und jemand, der den Koran gut kann und mithört. Vorgegebene Verse, abgesprochene Fehler.
4. Apple-Konto (99 €) erst, wenn höchstens 1 % der richtigen Wörter rot werden, mindestens 85 % der Fehler erkannt werden und 5 von 10 Testern nach einer Woche wiederkommen (Vorschlag, Ayman hat noch nicht zugestimmt).
5. Vorgeschlagen: Web-Version der ganzen App mit Erkennung, für den iPhone-Startbildschirm. Vor größerer Verbreitung Impressum und Datenschutzerklärung.
6. Später: Name, Madd, Fortschrittsseite. Ramadan beginnt um den 8. Februar 2027, guter Zeitpunkt für einen größeren Start.

## 7. Ehrliche Risiken

- Als App ist die Erkennung noch nie auf einem echten Handy gelaufen. Tempo, Mikrofon, Akku und Live-Modus sind unbewiesen.
- Kaum fremde Stimmen: Kinder, Frauen, Anfänger, laute Räume und weitere Suren sind ungetestet.
- Bei 1 % Fehlalarm und wenigen echten Fehlern ist ein großer Teil der roten Wörter zu Unrecht rot. Texte in der App dürfen nicht sicherer klingen, als die Erkennung ist.
- Tadschwid und Dehnung prüft die App nicht.
- Die Schnittstelle für Wortzeiten ist bei quran.com als veraltet markiert (betrifft Abdul Basit). Fällt sie weg, fehlt dort nur das Aufleuchten.

## Sicherheit
Vor jedem Veröffentlichen `npm run sicherheit` (mit APK: `-- app.apk`). Neue Adressen an drei Stellen eintragen: `tools/security/check.mjs`, CSP in `tools/web-app/build.mjs`, Datenschutzerklärung. Die CSP verbietet zur Laufzeit erzeugte Skripte; nach Änderungen daran Aufnahme, Anhören und „Du“ im Browser testen. Mehr: `docs/sicherheit.md`.

## Hängen bleiben (02.01.2027)
`src/recitation/tries.ts` zählt vergebliche Anläufe am ganzen Weg durch den Ton (`AcousticResult.path`), live über `LiveAligner`/`updateLiveFeedback`, nach dem Stopp mit `markStuck`. Ein ganzer übersprungener Vers kostet im Abgleich fest 20 (`omitVerse`); bei 12 gingen Tests mit echten Aufnahmen kaputt. Gemessen an nurlingo-Aufnahmen (46 harmlose Wiederholungen sind dort beschriftet), 52 von 162 ausgewertet.


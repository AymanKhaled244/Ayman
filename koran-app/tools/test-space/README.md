# Testseite für die Spracherkennung (kostenlos, im Browser)

Mit dieser Seite kann man die Koran-Erkennung der App **ohne Apple-Entwicklerkonto** am iPhone
ausprobieren: Sure und Vers wählen, Sprachmodell einmal laden, „Aufnahme starten“, rezitieren,
„Stopp“. Danach sind die Wörter wie in der App im Modus „Üben“ markiert: grün = richtig,
rot = falsch („Gehört: … statt …“), blau = „Vokal prüfen“ (nur „Neu“), bernsteinfarben = ausgelassen,
gestrichelt ohne Farbe = nicht sicher erkannt (zählt nicht als Fehler).

Voreingestellt ist **„Neu“** (174 MB): Buchstaben-Modell plus Abgleich direkt am Ton (`src/recitation/acoustic`,
Zahlen in `../model/acoustic-test/README.md`). In der App ist das noch nicht eingebaut. „Genau“ und „Schnell“
sind die bisherige Erkennung und benutzen **dieselbe Technik wie die App**:

| | App | Testseite |
|---|---|---|
| Erkennung | whisper.cpp (whisper.rn) auf dem iPhone | whisper.cpp v1.9.6 als WebAssembly im Browser des iPhones |
| Modelle | `quran-turbo-q5_0-v1.bin` (Genau), `quran-small-q8_0-v1.bin` (Schnell) | dieselben Dateien, von [KoranApp/koran-app-models](https://huggingface.co/KoranApp/koran-app-models) |
| Einstellungen | Sprache ar, greedy, kein Prompt, Temperatur-Fallback, kein Flash-Attention | gleich (siehe `wasm/binding.cpp`) |
| Aufnahmen > 28 s | an der leisesten Stelle gestückelt (`planChunks`) | derselbe Code aus `src/speech/pcm.ts` |
| zu leise / Stille | „Ich habe nichts verstanden.“ (`TOO_QUIET_RMS`, `nothingRecognized`) | derselbe Code |
| Abgleich | `evaluateRecitation` aus `src/recitation` | derselbe Code, aus `src/` gebündelt |

Die Aufnahme verlässt das Gerät nicht – wie in der App. Nur die Modelle werden einmalig von
Hugging Face geladen (Genau 574 MB, Schnell 264 MB) und danach im Browser gespeichert.

Unterschiede zur App: Im Browser rechnet whisper.cpp ohne Grafikchip (die App nutzt Metal) und
langsamer als in der App. Ein langsames Ergebnis hier heißt also nicht, dass die App langsam ist –
es geht hier um die **Genauigkeit**. Das iPhone nimmt im Browser als AAC auf (die App als WAV);
die Seite wandelt die Aufnahme vor der Erkennung in 16 kHz mono um, genau das Format der App.

## Für Ayman: so öffnest du die Seite am iPhone

1. In Safari bei huggingface.co angemeldet sein (Konto „KoranApp“).
2. https://huggingface.co/spaces/KoranApp/koran-test öffnen.
3. „Neu“ ausgewählt lassen und **„Laden“** tippen (einmalig, am besten im WLAN).
4. Sure und Vers wählen, roten bzw. grünen Knopf tippen, Mikrofon erlauben, rezitieren, „Stopp“.

Der Space ist **privat** (nur mit deinem Konto sichtbar). Deshalb läuft die Seite eingebettet in
huggingface.co, und dort kann der Browser nur einen Rechenkern nutzen – das genaue Modell braucht dann
pro Vers eher Minuten. Wird der Space auf „öffentlich“ gestellt (Space → Settings → „Make public“),
geht auch die direkte Adresse https://koranapp-koran-test.static.hf.space mit mehreren Rechenkernen.

**Warum alles in `index.html` steckt:** Im eingebetteten Fenster lehnte Hugging Face am iPad (Safari) jede
nachgeladene Datei des privaten Space mit 401 ab; die Seite erschien ohne Design und Programm (22.12.2026).
`build.mjs` bettet deshalb CSS, Programm, Worker und WebAssembly (Ein-Thread) ein. Nichts davon wieder
auslagern. Nachstellen: `IFRAME=1 node e2e.mjs …`.

Daten gibt die Seite in keinem Fall preis: Es gibt keinen Server, der etwas empfängt.

## Für Entwickler

Alles liegt in diesem Ordner; die Seite ist rein statisch (Hugging Face „static“ Space, kostenlos).

```
cd koran-app/tools/test-space
npm install                 # einmalig (esbuild)
npm run build               # dist/ aus dem AKTUELLEN App-Code bauen (src/ → dist/logic.js)
npm run deploy              # baut und lädt dist/ in den Space KoranApp/koran-test
```

`npm run deploy` braucht Python mit `huggingface_hub` und ein Token mit Schreibrecht
(`hf auth login` oder `HF_TOKEN=…`). Nach einer Änderung am Abgleich (`src/recitation`), am
Koran-Text oder am Stückeln genügt dieser eine Befehl.

| Datei | Zweck |
|---|---|
| `logic.ts` | Einstieg fürs Bündel: exportiert nur App-Code (`@/quran`, `@/recitation`, `@/speech/pcm`, …) |
| `build.mjs` | bündelt `logic.ts` mit esbuild (`@/` → `src/`, native Module als leere Platzhalter), kopiert Seite + WASM nach `dist/`; erzeugt zusätzlich `dist/app/logic.cjs` für Node-Werkzeuge (z. B. `tools/model/error-test`) |
| `public/` | Seite (`index.html`, `app.js`, `style.css`) `worker.js` (whisper, wird an die Emscripten-Datei angehängt), `letter-worker.js` (Buchstaben-Modell mit ONNX Runtime) und `model-blob.js` (Download und Zwischenspeicher für beide) |
| `wasm/binding.cpp`, `wasm/build-wasm.sh` | whisper.cpp → WebAssembly (mit/ohne Threads); Ergebnis liegt fertig in `wasm/out/` |
| `space-card.md` | wird zur `README.md` des Spaces (inkl. COOP/COEP-Kopfzeilen für Threads) |
| `deploy.py` | Hochladen (privat, `space_sdk="static"`) |
| `serve.mjs`, `e2e.mjs` | Test am Rechner: `node serve.mjs 7862 <ordner-mit-modellen>` und `node e2e.mjs "http://127.0.0.1:7862/?modellquelle=lokal" clip.wav 1 2 neu [bild.png]` (Chromium mit eingespielter WAV als Mikrofon; für „Neu“ `model_int8.onnx` in den Modell-Ordner legen) |

WebAssembly neu bauen (nur bei neuer whisper.cpp-Version oder Änderung an `binding.cpp`):
Emscripten installieren (`emsdk install latest && emsdk activate latest`, `source emsdk_env.sh`),
dann `wasm/build-wasm.sh` (Version mit `WHISPER_TAG=…`).

Warum kein Server? Hugging Face verlangt für Docker-/Gradio-Spaces inzwischen ein PRO-Abo
(„Payment Required“); nur statische Spaces sind gratis. Deshalb rechnet der Browser selbst.

Koran-Text: Tanzil-Projekt (Uthmani 1.1), CC BY 3.0, unverändert (`TANZIL-LICENSE.txt` liegt im Space).

# Testseite für die Spracherkennung (kostenlos, im Browser)

Mit dieser Seite kann man die Koran-Erkennung der App im Browser ausprobieren, ohne die App zu installieren:
Sure und Vers wählen, Sprachmodell einmal laden, „Aufnahme starten“, rezitieren, „Stopp“. Danach sind die Wörter
wie in der App im Modus „Üben“ markiert: grün = richtig, rot = falsch („Gehört: … statt …“), blau = „Aussprache prüfen“,
bernsteinfarben = ausgelassen, gestrichelt ohne Farbe = nicht sicher erkannt (zählt nicht als Fehler).

Modell und Auswertung sind dieselben wie in der App: das Buchstaben-Modell
[quran-fastconformer-ctc-ar](https://huggingface.co/mrmuminov/quran-fastconformer-ctc-ar) (174 MB), die Aussprache-Modelle (`../model/ears/README.md`) und der Code aus
`src/`, hier mit ONNX Runtime als WebAssembly. Zahlen dazu: `../model/acoustic-test/README.md`.

Die Aufnahme verlässt das Gerät nicht – wie in der App. Nur das Modell wird einmalig von Hugging Face geladen
und danach im Browser gespeichert. Früher geladene Modelle dieser Seite (Whisper, bis 840 MB) löscht sie dabei.

Unterschiede zur App: Der Browser rechnet mit WebAssembly, das Tempo sagt also nichts über die App. Außerdem filtert
er das Mikrofon und nimmt komprimiert auf (iPhone: AAC); die Seite wandelt die Aufnahme in 16 kHz mono um.

**Zwei Kerne statt einem:** Das erlaubt der Browser nur mit den drei `custom_headers` in `space-card.md`
(Safari kennt `credentialless` nicht, deshalb `require-corp`). Fremde Dateien brauchen dann CORS; Modell,
Schriften und Wort-Audio haben das. Eingebettet auf huggingface.co/spaces/… gilt die Freigabe nicht, dort rechnet ein Kern:
Testern immer den direkten Link geben. Was gerade gilt, steht unter „Technische Details“ bei „Kerne“;
`?kerne=1` bis `?kerne=4` zum Vergleichen.
Gemessen am Rechner (46 s Fatiha): 12 s mit einem Kern, 8 s mit zwei. Sind alle Kerne schon ausgelastet, sind zwei
langsamer als einer. Auf echten Handys noch nicht gemessen.

**Vorarbeit (aus):** Mit `?vorarbeit=1` hört die Seite ab etwa 32 s Aufnahme fertige Stücke schon an, während man
noch rezitiert. Die Auswertung übernimmt davon nur, was Sample für Sample gleich ist. Auf einem ausgelasteten
Rechner ging der Aufnahme dabei aber Ton verloren (0,1 bis 0,6 s statt 0,1 s). Erst einschalten, wenn „Verlorener Ton“
auf echten Handys mit und ohne Vorarbeit gleich ist.

**Markieren während der Aufnahme:** Wie in der App färben sich die Wörter schon beim Rezitieren (richtig, falsch,
ausgelassen), mit demselben Code (`LiveTranscriber`, `LiveAligner`, `updateLiveFeedback` aus `src/`), etwa alle 2,5 s.
Das ist nur eine Anzeige: Die Auswertung nach dem Stopp fängt von vorn an und ersetzt sie. Aussprache (blau) kommt erst
dann. Der Ton dafür kommt direkt vom Mikrofon (AudioWorklet an der Pegelanzeige), nicht aus der Aufnahme. Es schaltet
sich ab, wenn zwei Schritte hintereinander länger als 3 s rechnen oder das Modell scheitert (dann bis zum Neuladen), und
bleibt im Sparmodus nach einem Absturz ganz aus. Beim Stopp wartet die Auswertung höchstens auf den einen Modell-Aufruf,
der gerade läuft. `?live=0` schaltet es zum Vergleichen aus; „Live markiert“ und „Verlorener Ton“ stehen unter
„Technische Details“. Am Rechner ging dabei nicht mehr Ton verloren als ohne; auf echten Handys noch nicht gemessen.

**Nachlauf:** Nach „Stopp“ nimmt die Seite noch 0,5 s auf, sonst fehlt das Ende des letzten Worts.

## Für Ayman: so öffnest du die Seite am iPhone

1. In Safari https://koranapp-koran-test.static.hf.space öffnen (keine Anmeldung nötig).
2. **„Laden“** tippen (einmalig, am besten im WLAN).
3. Sure und Vers wählen, grünen Knopf tippen, Mikrofon erlauben, rezitieren, „Stopp“.

Der Space ist seit 22.12.2026 **öffentlich**: Jeder mit dem Link kann die Seite benutzen.

**Warum alles in `index.html` steckt:** Im eingebetteten Fenster lehnte Hugging Face am iPad (Safari) jede
nachgeladene Datei des damals privaten Space mit 401 ab; die Seite erschien ohne Design und Programm (22.12.2026).
`build.mjs` bettet deshalb CSS, Programm, Worker und WebAssembly ein. Nichts davon wieder
auslagern. Nachstellen: `IFRAME=1 node e2e.mjs …`.

Daten gibt die Seite in keinem Fall preis: Es gibt keinen Server, der etwas empfängt.

## Für Entwickler

Alles liegt in diesem Ordner; die Seite ist rein statisch (Hugging Face „static“ Space, kostenlos).

```
cd koran-app/tools/test-space
npm install                 # einmalig (esbuild)
npm run build               # dist/ aus dem AKTUELLEN App-Code (src/) bauen
npm run deploy              # baut und lädt dist/ in den Space KoranApp/koran-test
```

`npm run deploy` braucht Python mit `huggingface_hub` und ein Token mit Schreibrecht
(`hf auth login` oder `HF_TOKEN=…`). Nach einer Änderung am Abgleich (`src/recitation`), am
Koran-Text oder am Stückeln genügt dieser eine Befehl.

| Datei | Zweck |
|---|---|
| `logic.ts` | Einstieg fürs Bündel: exportiert nur App-Code aus `src/` |
| `build.mjs` | bündelt `logic.ts` mit esbuild (`@/` → `src/`) und bettet alles in `dist/index.html` ein; erzeugt zusätzlich `dist/app/logic.cjs` für Node-Werkzeuge (`tools/model`) |
| `public/` | Seite (`index.html`, `app.js`, `style.css`), `letter-worker.js` (Modell mit ONNX Runtime) und `model-bytes.js` (Download und Zwischenspeicher), `places.js` (markierte Stellen anhören: „Du“ und „Richtig“), `recordings.js` (eigene Aufnahmen auf dem Gerät, standardmäßig aus) |
| `space-card.md` | wird zur `README.md` des Spaces |
| `deploy.py` | Hochladen (statischer Space; die Sichtbarkeit bleibt, wie sie ist) |
| `serve.mjs`, `e2e.mjs` | Test am Rechner: `node serve.mjs 7862 <ordner-mit-modellen>` und `node e2e.mjs "http://127.0.0.1:7862/?modellquelle=lokal" clip.wav 1 2 [bild.png]` (Chromium mit eingespielter WAV als Mikrofon, am besten 48 kHz; `model_int8.onnx` in den Modell-Ordner legen) |

Warum kein Server? Hugging Face verlangt für Docker-/Gradio-Spaces inzwischen ein PRO-Abo
(„Payment Required“); nur statische Spaces sind gratis. Deshalb rechnet der Browser selbst.

Koran-Text: Tanzil-Projekt (Uthmani 1.1), CC BY 3.0, unverändert (`TANZIL-LICENSE.txt` liegt im Space).

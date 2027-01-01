# Die App im Browser

Dieselbe App wie auf Android, mit Erkennung, für das iPhone ohne Apple-Konto: <https://koranapp-koran-test.static.hf.space>

- **Auf dem iPhone:** Link in Safari öffnen, Teilen → „Zum Home-Bildschirm“, dann vom Symbol starten. So läuft sie im Vollbild.
- **Bauen:** `node tools/web-app/build.mjs` (vorher einmal `npm install` in `tools/test-space`, von dort kommen ONNX Runtime und esbuild).
- **Testen:** `node tools/web-app/serve.mjs 7870 <modell-ordner>`, dann `http://127.0.0.1:7870/?modellquelle=lokal`.
- **Hochladen:** `HF_TOKEN=… python3 tools/test-space/deploy.py tools/web-app/dist`

Nur diese Dateien unterscheiden sich von der Handy-App: `src/speech/*.web.ts`, `src/speech/web/`, `src/audio/player.web.ts`, `src/recordings/store.web.ts`.
Die frühere Testseite (`tools/test-space`) wird nicht mehr hochgeladen; ihr Bündel `dist/app/logic.cjs` brauchen die Messwerkzeuge weiter.

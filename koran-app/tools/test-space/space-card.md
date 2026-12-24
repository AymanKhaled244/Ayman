---
title: Koran-App Testseite
emoji: 🎙️
colorFrom: green
colorTo: yellow
sdk: static
pinned: false
license: other
short_description: Koran-Rezitation testen – gleiche Erkennung wie die App
custom_headers:
  cross-origin-embedder-policy: require-corp
  cross-origin-opener-policy: same-origin
  cross-origin-resource-policy: cross-origin
---

# Koran-App · Testseite

Kostenlose Testseite für die Spracherkennung der Koran-App: Sure und Vers wählen,
Sprachmodell einmal laden, „Aufnahme starten“, rezitieren, „Stopp“ – danach zeigt die Seite
jedes Wort grün (richtig), rot (falsch), blau (Aussprache prüfen) oder bernsteinfarben (ausgelassen),
genau wie die App im Modus „Üben“.

Die Erkennung läuft direkt im Browser (WebAssembly) – die Aufnahme verlässt das Gerät nicht,
genau wie in der echten App.

- Erkennung: [mrmuminov/quran-fastconformer-ctc-ar](https://huggingface.co/mrmuminov/quran-fastconformer-ctc-ar)
  (unverändert, CC BY 4.0), aufbauend auf NVIDIA `stt_ar_fastconformer_hybrid_large_pcd_v1.0` (CC BY 4.0), mit ONNX Runtime Web (MIT).
- Abgleich, Koran-Text und Stückeln: unverändert aus dem App-Quelltext gebündelt.
- Koran-Text: [Tanzil-Projekt](https://tanzil.net) (Uthmani 1.1), CC BY 3.0, unverändert – siehe `TANZIL-LICENSE.txt`.

Quelltext und Anleitung: `koran-app/tools/test-space/` im App-Repository.

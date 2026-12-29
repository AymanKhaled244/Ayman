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
- Aussprache: kleines [Muaalem](https://huggingface.co/obadx/muaalem-fastconformer-base-v1) (Quran Muaalem License 1.1), [HisnLabs Tajweed v2](https://huggingface.co/Hisnlabs/tajweed-v2)
  (Apache-2.0, gelernt von Muaalem v3.2, Quran Muaalem License 1.1) und [Tilawa v6](https://huggingface.co/Abdelkareem/tilawa-v6-litert) (MIT), umgewandelt und verkleinert.
- Die Erkennung ist künstliche Intelligenz, kann sich irren und ersetzt keinen Lehrer.
- Abgleich, Koran-Text und Stückeln: unverändert aus dem App-Quelltext gebündelt.
- Koran-Text: [Tanzil-Projekt](https://tanzil.net) (Uthmani 1.1), CC BY 3.0, unverändert – siehe `TANZIL-LICENSE.txt`.

Quelltext und Anleitung: `koran-app/tools/test-space/` im App-Repository.

# Lizenzen und Quellen

Diese App nutzt Inhalte und Werkzeuge anderer. Danke an alle, die sie frei zur Verfügung stellen.

## Koran-Text

- **Quelle:** Tanzil-Projekt, Uthmani-Text (Version 1.1) – <https://tanzil.net>
- **Lizenz:** Creative Commons Namensnennung 3.0 (CC BY 3.0)
- Der Text wird **unverändert** angezeigt. Wie im Mushaf steht die Basmala über jeder Sure (außer Sure 9) und nicht in Vers 1; dafür wird die von Tanzil vor Vers 1 gesetzte Basmala dort weggelassen.
- Der Copyright-Hinweis von Tanzil liegt wörtlich in `src/quran/data/TANZIL-LICENSE.txt`.
- Aktuelle Fassungen und Korrekturen: <https://tanzil.net/updates/>

## Schriften

- **Amiri Quran** (Koran-Text) von Khaled Hosny – <https://github.com/aliftype/amiri>
- **Noto Kufi Arabic**, **Bricolage Grotesque**, **Figtree** (Oberfläche) – über Google Fonts, <https://fonts.google.com>
- **Lizenz:** alle SIL Open Font License 1.1 (OFL-1.1)
- **Material Symbols** (Symbole auf Android) von Google – <https://github.com/google/material-design-icons>, Apache License 2.0

## Spracherkennung

Die App lädt das Modell beim ersten Einrichten einmalig herunter. Verwendet wird die
verkleinerte (int8-)Fassung von mrmuminov, unverändert. Geladen wird sie aus der eigenen Kopie
<https://huggingface.co/KoranApp/koran-app-models> (`quran-letters-int8-v1.onnx`).

- **quran-fastconformer-ctc-ar** von mrmuminov – <https://huggingface.co/mrmuminov/quran-fastconformer-ctc-ar>
  - Lizenz: Creative Commons Namensnennung 4.0 (CC BY 4.0)
  - Datei: `onnx/model_int8.onnx`, Fassung `8610befc93003013c54570f3c0b5319111dc0d35`
- **stt_ar_fastconformer_hybrid_large_pcd_v1.0** von NVIDIA (Grundlage des Modells) –
  <https://huggingface.co/nvidia/stt_ar_fastconformer_hybrid_large_pcd_v1.0>
  - Lizenz: Creative Commons Namensnennung 4.0 (CC BY 4.0)
- **ONNX Runtime** von Microsoft (führt das Modell auf dem Gerät aus) – <https://github.com/microsoft/onnxruntime>
  - Lizenz: MIT

CC BY 4.0: <https://creativecommons.org/licenses/by/4.0/>

## Rezitationen und Wort-Aussprache

Pflicht-Hinweis laut Quran Foundation: Quran Foundation **und** die Rezitatoren werden genannt
(in der App unter „Über die App“ → „Quellen und Lizenzen“).

- **Audio:** Quran Foundation (QuranicAudio, quran.com) – <https://quran.foundation>
  - Ganze Suren von `download.quranicaudio.com`, Wort-Aussprache von `audio.qurancdn.com`.
  - Die Aufnahmen werden **gestreamt, nicht kopiert** und nicht verändert.
- **Rezitatoren:** Mishary Rashid Alafasy, Mahmoud Khalil Al-Husary (Murattal und Muallim),
  Mohamed Siddiq Al-Minshawi, Abdul Basit Abdus-Samad, Abdur-Rahman As-Sudais
- **Zeitmarken zum Mitlesen:** quran.com (`api.qurancdn.com`); auf dem Gerät höchstens 7 Tage
  gespeichert, beim App-Start wird Älteres gelöscht.
- **Bedingungen:** <https://api-docs.quran.foundation/legal/developer-terms/> – Details: `docs/audio-sources.md`

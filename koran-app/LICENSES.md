# Lizenzen und Quellen

Diese App nutzt Inhalte und Werkzeuge anderer. Danke an alle, die sie frei zur Verfügung stellen.

## Koran-Text

- **Quelle:** Tanzil-Projekt, Uthmani-Text (Version 1.1) – <https://tanzil.net>
- **Lizenz:** Creative Commons Namensnennung 3.0 (CC BY 3.0)
- Der Text wird **unverändert** angezeigt. Wie im Mushaf steht die Basmala über jeder Sure (außer Sure 9) und nicht in Vers 1; dafür wird die von Tanzil vor Vers 1 gesetzte Basmala dort weggelassen.
- Der Copyright-Hinweis von Tanzil liegt wörtlich in `src/quran/data/TANZIL-LICENSE.txt`.
- Aktuelle Fassungen und Korrekturen: <https://tanzil.net/updates/>

## Schriften

- **KFGQPC Hafs Smart 0.8** (Mushaf-Seiten) vom König-Fahd-Komplex, Medina – <https://qurancomplex.gov.sa/techquran/dev/>. Eigene Lizenz, Wortlaut in `assets/fonts/LICENSE-KFGQPC.txt`: kostenlos benutzen, kopieren und weitergeben erlaubt; **nicht verkaufen, nicht verändern, nicht umwandeln**. Die Datei liegt deshalb unverändert im Repo (kein Verkleinern, kein WOFF). Vor einer kostenpflichtigen Fassung der App beim Komplex nachfragen.
- **Amiri Quran** (Koran-Text bei großer Schrift, einzelne Verse) von Khaled Hosny – <https://github.com/aliftype/amiri>
- **Amiri**, **Albert Sans** (Oberfläche) – über Google Fonts, <https://fonts.google.com>
- **Lizenz:** Amiri Quran, Amiri und Albert Sans SIL Open Font License 1.1 (OFL-1.1)
- **Material Symbols** (Symbole auf Android) von Google – <https://github.com/google/material-design-icons>, Apache License 2.0

## Spracherkennung

Die App lädt vier Modelle beim ersten Einrichten einmalig herunter, alle aus der eigenen Kopie
<https://huggingface.co/KoranApp/koran-app-models>.

**Buchstaben-Modell** (`quran-letters-int8-v1.onnx`): die verkleinerte (int8-)Fassung von mrmuminov, unverändert.

- **quran-fastconformer-ctc-ar** von mrmuminov – <https://huggingface.co/mrmuminov/quran-fastconformer-ctc-ar>
  - Lizenz: Creative Commons Namensnennung 4.0 (CC BY 4.0)
  - Datei: `onnx/model_int8.onnx`, Fassung `8610befc93003013c54570f3c0b5319111dc0d35`
- **stt_ar_fastconformer_hybrid_large_pcd_v1.0** von NVIDIA (Grundlage des Modells) –
  <https://huggingface.co/nvidia/stt_ar_fastconformer_hybrid_large_pcd_v1.0>
  - Lizenz: Creative Commons Namensnennung 4.0 (CC BY 4.0)
- **ONNX Runtime** von Microsoft (führt das Modell auf dem Gerät aus) – <https://github.com/microsoft/onnxruntime>
  - Lizenz: MIT

CC BY 4.0: <https://creativecommons.org/licenses/by/4.0/>

**Aussprache-Modelle** (für diese App geändert; Lizenztexte liegen bei den Modellen):

- **Muaalem FastConformer base v1** von obadx – <https://huggingface.co/obadx/muaalem-fastconformer-base-v1>
  - Lizenz: [Quran Muaalem License 1.1](https://huggingface.co/obadx/muaalem-fastconformer-base-v1/blob/main/LICENSE)
  - Datei `ears-muaalem-int8-v1.onnx`; geändert: nach ONNX umgewandelt (nur Laut-Ausgabe, ganze Aufnahme auf einmal) und auf int8 gerundet
- **Tilawa v6** von yazinsai – <https://github.com/yazinsai/tilawa>
  - Lizenz: MIT
  - Datei `ears-tilawa-int8-v1.onnx`; geändert: hört die ganze Aufnahme in einem Aufruf
- **HisnLabs Tajweed v2** – <https://huggingface.co/Hisnlabs/tajweed-v2>
  - Lizenz: Apache License 2.0; gelernt von **Muaalem v3.2** (obadx), deshalb gilt auch die
    [Quran Muaalem License 1.1](https://huggingface.co/obadx/muaalem-model-v3_2/blob/main/LICENSE)
  - Datei `ears-tajweed-int8-v1.onnx`; geändert: neu nach ONNX exportiert und auf int8 gerundet
- **quran-transcript** von obadx (Lautschrift des Korans) – <https://github.com/obadx/quran-transcript>, MIT

Pflicht-Hinweis laut Quran Muaalem License 1.1, Abschnitt 2.1 (in der App beim Einrichten und unter „Über die App“):

> Dieser Koranlehrer ist ein Modell künstlicher Intelligenz, das Fehler machen kann. Er dient ausschließlich als Unterstützung und darf nicht als verlässlich angesehen werden. Er ersetzt keinen fachkundigen, autorisierten Lehrer, denn der Koran wird ausschließlich durch mündliche Überlieferung (Mushafahah) weitergegeben.
>
> هذا المعلّم القرآني نموذج ذكاء اصطناعي قد يخطئ؛ فهو للإعانة فقط ولا يُعتمد عليه، وليس بديلاً عن معلّمٍ مُتقِنٍ مُجاز؛ لأنّ القرآن لا يُؤخذ إلا بالمشافهة.

## Seiteneinteilung des Mushaf

- König-Fahd-Komplex, Entwickler-Dateien „Hafs Smart“ 0.8 – <https://qurancomplex.gov.sa/techquran/dev/>, ausdrücklich für Apps bereitgestellt. Übernommen: Text der Seiten, Seitenanfänge (`mushaf.json`, `pages.json`).
- Quran.ws, quran-text, CC BY 4.0 – <https://github.com/quran-ws/quran-text>. Übernommen: mit welchem Wort jede Zeile beginnt.
- Tanzil-Projekt, Quran Metadata 1.0, CC BY 3.0 – <https://tanzil.net/docs/quran_metadata>. Übernommen: 30 Juz-Anfänge (`juz.json`).

## Rezitationen und Wort-Aussprache

Pflicht-Hinweis laut Quran Foundation: Quran Foundation **und** die Rezitatoren werden genannt
(in der App unter „Über die App“ → „Quellen und Lizenzen“).

- **Rezitationen und Wortzeiten:** MP3Quran.net – <https://mp3quran.net> (Erlaubnis für alle Besucher und Entwickler: <https://www.mp3quran.net/eng/privacy>, Wortlaut in `docs/audio-sources.md`)
- **Einzelne Rezitationen und Wort-Aussprache:** Quran Foundation (QuranicAudio, quran.com) – <https://quran.foundation>
  - Ganze Suren von `download.quranicaudio.com`, Wort-Aussprache von `audio.qurancdn.com`.
  - Die Aufnahmen werden **gestreamt, nicht kopiert** und nicht verändert.
- **Rezitatoren:** vollständige Liste in `src/audio/reciters.ts`, in der App unter „Über die App“.
- **Wortzeiten:** auf dem Gerät höchstens 30 Tage gespeichert (Quran Foundation: 7 Tage), beim App-Start wird Älteres gelöscht.
- **Bedingungen:** <https://api-docs.quran.foundation/legal/developer-terms/> – Details: `docs/audio-sources.md`

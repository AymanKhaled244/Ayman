# Lizenzen und Quellen

Diese App nutzt Inhalte und Werkzeuge anderer. Danke an alle, die sie frei zur Verfügung stellen.

## Koran-Text

- **Quelle:** Tanzil-Projekt, Uthmani-Text (Version 1.1) – <https://tanzil.net>
- **Lizenz:** Creative Commons Namensnennung 3.0 (CC BY 3.0)
- Der Text wird **unverändert** angezeigt. Wie im Mushaf steht die Basmala über jeder Sure (außer Sure 9) und nicht in Vers 1; dafür wird die von Tanzil vor Vers 1 gesetzte Basmala dort weggelassen.
- Der Copyright-Hinweis von Tanzil liegt wörtlich in `src/quran/data/TANZIL-LICENSE.txt`.
- Aktuelle Fassungen und Korrekturen: <https://tanzil.net/updates/>

## Schrift

- **Amiri Quran** von Khaled Hosny – <https://github.com/aliftype/amiri>
- **Lizenz:** SIL Open Font License 1.1 (OFL-1.1)

## Spracherkennungs-Modell

Die App lädt beim ersten Start eines von zwei Modellen (je nach iPhone). Beide wurden
ins ggml-Format für whisper.cpp umgewandelt und quantisiert (q5_0 bzw. q8_0), sonst
unverändert. Auswahl und Messwerte: `tools/model/REPORT.md`.

- **whisper-turbo-quran** von Tarık İsmet Alkan – <https://huggingface.co/baristiran/whisper-turbo-quran>
  - Lizenz: Apache-2.0 – Basis: OpenAI Whisper large-v3-turbo (MIT)
  - Datei in der App: `quran-turbo-q5_0-v1.bin`, SHA-256 `fa0f8952dd2c9439ac2fad2edb4d9112cb15f200c6d2773944e24740275e56d1`
- **whisper-small-ar-quran-mix-norm** von deepdml – <https://huggingface.co/deepdml/whisper-small-ar-quran-mix-norm>
  - Lizenz: Apache-2.0 – Basis: OpenAI Whisper small (MIT)
  - Datei in der App: `quran-small-q8_0-v1.bin`, SHA-256 `c78565da1a3c7747f80ecb744acde6a59c17ca63f47c066cdb434a1b18cdf89c`
- **whisper.cpp / whisper.rn** – MIT

Apache-2.0: <https://www.apache.org/licenses/LICENSE-2.0>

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

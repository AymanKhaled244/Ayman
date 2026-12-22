---
title: Koran-App Testseite
emoji: 🎙️
colorFrom: green
colorTo: yellow
sdk: docker
app_port: 7860
pinned: false
license: other
short_description: Koran-Rezitation testen – gleiche Erkennung wie die App
---

# Koran-App · Testseite

Kostenlose Testseite für die Spracherkennung der Koran-App: Sure und Vers wählen,
„Aufnahme starten“, rezitieren, „Stopp“ – danach zeigt die Seite jedes Wort grün (richtig),
rot (falsch) oder gelb-braun (ausgelassen), genau wie die App im Modus „Üben“.

**Am iPhone direkt öffnen:** https://koranapp-koran-test.hf.space
(in Safari, eingeloggt bei huggingface.co; das Mikrofon muss erlaubt werden).

Testseite: Die Aufnahme wird zur Auswertung an den Server geschickt und sofort gelöscht.
In der echten App bleibt alles auf dem iPhone.

- Erkennung: whisper.cpp v1.9.6 mit den Koran-Modellen der App
  (`quran-turbo-q5_0-v1.bin` = „Genau“, `quran-small-q8_0-v1.bin` = „Schnell“, aus
  [KoranApp/koran-app-models](https://huggingface.co/KoranApp/koran-app-models), Apache-2.0).
- Abgleich, Koran-Text und Filter: unverändert aus dem App-Quelltext gebündelt.
- Koran-Text: [Tanzil-Projekt](https://tanzil.net) (Uthmani 1.1), CC BY 3.0, unverändert – siehe `TANZIL-LICENSE.txt`.

Quelltext und Anleitung: `koran-app/tools/test-space/` im App-Repository.

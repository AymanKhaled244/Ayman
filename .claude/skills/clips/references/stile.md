# Stile

Jeder Stil ist eine Datei in `styles/<name>.json`. Im Plan steht er oben: `"style": "gelehrte"`.

| Stil | Look | Wofür |
|---|---|---|
| `gelehrte` | Gesicht groß im oberen Drittel, Verlauf ins Schwarze, ganze Sätze in Serifenschrift mit Leuchtrand, Name mit Mikro | Vorträge, Unterrichte, übersetzte Clips |
| `erinnerung` | Vollbild, eine kleine kursive Zeile, Wörter blenden einzeln ein, Auf- und Abblende | kurze Mahnungen, persönliche Ansprache |
| `standard` | große Wörter in Weiß/Gelb, Hook-Karte, harte Kürzung | Podcasts, Interviews, Business |

**Auswahl:** Nennt der Nutzer einen Stil, gilt der. Sonst `gelehrte` für Vorträge und Unterrichte, `standard` für alles andere.

## Regeln für `gelehrte` und `erinnerung`

- Es gibt keine Hook-Karte. Der erste gesprochene Satz **ist** der Hook, er muss allein stark sein („Wir beschimpfen und beleidigen nicht!"). Das Feld `hook` entfällt.
- Pausen bleiben, sie geben den Worten Gewicht. `cuts` nur für echte Abschweifungen.
- Eine Aussage pro Clip, 20 bis 60 Sekunden.
- `speaker` (im Plan oben oder pro Clip): Name so, wie ihn Nutzer, Dateiname, Videotitel oder das Video selbst nennen. Nie anhand des Gesichts raten. Unbekannt: weglassen und nachfragen.
- Keine Musik empfehlen. Der Stil lebt von der Stimme, und bei religiösen Inhalten lehnen viele Zuschauer Musik ab.

## `subtitles`: Übersetzung und saubere Sätze

Pflicht, wenn die Sprache weder Deutsch noch Englisch ist. Bei `gelehrte` immer schreiben, auch ohne Übersetzung, sonst brechen gesprochene Sätze unschön um.

```json
"subtitles": [
  {"start": 0.0, "end": 2.2, "text": "Wir beschimpfen und beleidigen nicht!"},
  {"start": 2.2, "end": 9.0, "text": "Ich rufe jeden Muslim auf, das Schimpfen zu lassen."}
]
```

- Zeiten in Sekunden im Original, aus `words.json`. Lückenlos über den Clip.
- Ein Block ist ein Gedanke: 1 bis 4 Zeilen, unter 18 Zeichen pro Sekunde.
- Zielsprache: was der Nutzer nennt, sonst Deutsch.

## Genauigkeit bei religiösen Inhalten

Ein falsches Wort legt hier jemandem etwas in den Mund oder verändert eine religiöse Aussage. Deshalb:

- Sinngemäß richtig vor schön. Nichts zuspitzen, nichts weglassen, was die Aussage einschränkt. Bedingungen und Ausnahmen bleiben drin.
- Whisper verhört sich bei Arabisch, besonders bei Dialekt, Koranversen und Hadithen. Ergibt ein Wort keinen Sinn, nicht raten, sondern die Stelle dem Nutzer mit Zeit melden.
- Koranverse nicht selbst übersetzen: Vers bestimmen, eine anerkannte Übersetzung nehmen, Sure und Vers angeben. Ist der Vers nicht sicher erkannt oder die Übersetzung nicht nachgeschlagen, den Clip als „nicht geprüft" melden. Dasselbe gilt für Quelle und Wortlaut von Hadithen.
- Nie mitten in einem Vers, Hadith oder einer Rechtsaussage schneiden.
- `output/<slug>-gegenlesen.txt` stellt Original und Untertitel gegenüber. Immer mitschicken und sagen, dass jemand mit guten Arabischkenntnissen vor dem Posten drüberlesen soll.

## Neuen Stil aus Vorlagen bauen

Der Nutzer schickt Clips, deren Look er will:

1. `C vorlage <clip.mp4>` für jeden Clip. Gibt Gesichtsgröße, Schnitte und Lautheit aus und legt Bilder in `clips/_vorlagen/` ab. Alle ansehen.
2. Clips mit gleichem Look zusammenfassen, jeder Look wird ein Stil. Unterschiede nicht mischen.
3. Die ähnlichste Datei in `styles/` kopieren und anpassen. `captions`: `wort` (gelb mitlaufend), `block` (ganze Sätze) oder `aufbau` (Wort für Wort einblenden). Positionen in Pixeln auf 1080x1920.
4. Schrift: freie Kandidaten (OFL) mit demselben Text neben die Vorlage rendern und Buchstaben vergleichen. TTF und Lizenz nach `assets/fonts/`.
5. Testclip rendern, Standbild neben die Vorlage legen, nachbessern, bis es passt.

Nur die Machart übernehmen, nie Logos, Wasserzeichen, Accountnamen oder Bildmaterial der Vorlage. Vorlagen sind keine Quelle für neue Clips.

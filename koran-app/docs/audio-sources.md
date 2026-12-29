# Audio-Quellen: Rezitationen, Wort-Aussprache, Zeitmarken

Stand: 22.12.2026. Geprüft aus dem Entwicklungs-Container (Zugriff über Proxy).

## Kurz

| Was | Quelle | Adresse | Schlüssel nötig? |
|---|---|---|---|
| Ganze Suren (7 Rezitationen) | QuranicAudio (Quran Foundation) | `https://download.quranicaudio.com/qdc/<scheich>/<stil>/<sure>.mp3` | nein |
| Aussprache einzelner Wörter | quran.com (Quran Foundation) | `https://audio.qurancdn.com/wbw/SSS_VVV_NNN.mp3` | nein |
| Zeitmarken je Vers und Wort | quran.com, alte API | `https://api.qurancdn.com/api/qdc/audio/reciters/<id>/audio_files?chapter=<n>&segments=true` | nein (noch) |

Die App **streamt** alles direkt von diesen Servern. Es wird **kein Audio ins Repo gelegt** und nichts
auf eigenen Servern bereitgestellt. Zeitmarken werden auf dem Gerät höchstens **7 Tage** zwischengespeichert.

## Rezitatoren in der App

Alle mit Wort-Zeitmarken für jede Sure, alle 114 Dateien auf dem CDN vorhanden (geprüft):

| App-ID | Scheich | Stil | quran.com-ID |
|---|---|---|---|
| `alafasy` (Standard) | Mishary Rashid Alafasy | Murattal | 7 |
| `husary` | Mahmoud Khalil Al-Husary | Murattal | 6 |
| `husary-muallim` | Mahmoud Khalil Al-Husary | Muallim (Lehr-Rezitation, sehr langsam) | 12 |
| `minshawi` | Mohamed Siddiq Al-Minshawi | Murattal | 9 |
| `abdulbasit` | Abdul Basit Abdus-Samad | Murattal | 2 |
| `abdulbasit-mujawwad` | Abdul Basit Abdus-Samad | Mujawwad | 1 |
| `sudais` | Abdur-Rahman As-Sudais | Murattal | 3 |

**Nicht aufgenommen:** Sa'ud Ash-Shuraim (ID 10) – die API nennt Dateien, aber 99 von 114 Suren
liefern 404. Weitere mit Zeitmarken wären möglich: Abu Bakr Ash-Shatri (4), Hani Ar-Rifai (5),
Yasser Ad-Dussary (97), Khalifa At-Tunaiji (161).

## Nutzungsbedingungen (Quran Foundation, „Developer Terms“, Stand 28.12.2026)

Quelle: <https://api-docs.quran.foundation/legal/developer-terms/>

- Kostenlos; Apps dürfen auch **Werbung** zeigen.
- **Namensnennung Pflicht:** bei Rezitationen „Quran Foundation **und** den Rezitator“ nennen
  → Text steht in `src/audio/credits.ts` (für „Über die App“).
- Audio von den Audio-Servern der Quran Foundation gilt als deren Inhalt, **auch ohne API**.
  Streamen ist erlaubt; **nicht** auf eigenen Servern neu anbieten.
- Inhalte **höchstens 1 Woche speichern** (Ausnahme: Offline-Downloads, die der Nutzer selbst
  auslöst, im privaten App-Speicher). → Zeitmarken-Cache: 7 Tage, danach neu laden/löschen.
- **Keine Rohdaten in ein öffentliches Repo** („in a public source-code repository … is
  redistribution“). → Wir legen weder Audio noch Zeitmarken ins Repo. Im Repo liegt nur
  `src/audio/data/wordMapExceptions.json`: 4 Verse mit Wortzahlen und Index-Zuordnung
  (abgeleitete Fakten, kein Text, keine Zeiten). Risiko gering.
- **Nicht zum Trainieren, Nachtrainieren oder Messen von KI-Modellen** (3.1 Nr. 4, seit 28.12.2026 ausdrücklich, ohne Ausnahmen; gilt für alles von
  quranicaudio.com, download.quranicaudio.com, verses.quran.com, verses.quran.foundation und audio.qurancdn.com). Trainiert haben wir damit nie. Gemessen haben wir
  damit früher (mindestens `tools/model/error-test`, eine Prüfung einzelner Wort-Töne); das ist seit 29.12.2026 gesperrt.

## Wichtigstes Risiko: Die schlüsselfreie API ist „deprecated“

- Die alten Endpunkte `api.quran.com/api/v4` und `api.qurancdn.com` senden seit **01.12.2026**
  einen `Deprecation`-Header. Laut Migrationsseite bleiben sie während der Umstellung online,
  **ein Abschalttermin ist nicht angekündigt**.
- Nachfolger: `apis.quran.foundation/content/api/v4` mit **OAuth2 Client Credentials**. Die
  Doku sagt ausdrücklich: Zugangsdaten gehören auf einen **eigenen Server**, nicht in eine
  Mobil-App. Ein Schlüssel im (öffentlichen) Repo kommt nicht in Frage.
- **Was passiert, wenn die alte API abgeschaltet wird?** Die App baut die Audio-Adressen selbst
  (fest in `src/audio/reciters.ts`) – Rezitationen und Wort-Aussprache laufen also weiter. Nur
  das **Mitlesen** (Wort-Hervorhebung) und das Springen zu einem Vers fallen weg; die App zeigt
  dann „Mitlesen ist für diese Sure gerade nicht verfügbar. Die Rezitation läuft trotzdem.“
- **Später, falls nötig:** kleiner eigener Proxy (z. B. Cloudflare Worker) mit Developer-Console-
  Zugang, der die Zeitmarken-Anfrage weiterreicht. In der App ändert sich dann nur
  `TIMING_API_BASE` in `src/audio/urls.ts`.
- Ob die Audio-CDNs (`download.quranicaudio.com`, `audio.qurancdn.com`) von der Umstellung
  betroffen sind, sagt die Migrationsseite nicht. Sie brauchen heute keinen Schlüssel.

## Geprüfte Alternativen

- **QUL – Quranic Universal Library** (<https://qul.tarteel.ai>): bietet Zeitmarken zum
  Herunterladen, aber nur mit Konto, und die geprüfte Ressource (Sudais) steht unter
  „Copyright, personal use“. → Nicht zum Einbauen in eine öffentliche App geeignet.
- **everyayah.com** (`https://everyayah.com/data/Alafasy_128kbps/001001.mp3`): Vers-für-Vers-Dateien,
  erreichbar, aber **keine Wort-Zeitmarken** und auf der Seite **keine Lizenz** (29.12.2026 nachgesehen; auch die Karte von `tarteel-ai/everyayah` nennt
  die Rechte an den Aufnahmen „not documented“). Nicht in der App. `tools/model/ears/train/train.py` übt damit: **Ein damit trainiertes Modell erst veröffentlichen,
  wenn Ayman das Risiko kennt und zustimmt.**
- **alquran.cloud / cdn.islamic.network**: erreichbar, Vers-Audio, keine Wort-Zeitmarken.

## Erreichbarkeit aus dem Container (22.12.2026)

| Host | Ergebnis |
|---|---|
| api.quran.com, api.qurancdn.com | 200 (mit Deprecation-Header) |
| audio.qurancdn.com, download.quranicaudio.com | 200 (Range-Anfragen 206) |
| qul.tarteel.ai, everyayah.com, quranicaudio.com, cdn.islamic.network, api.alquran.cloud | 200 |
| apis.quran.foundation, prelive-api.quran.foundation | nicht erreicht (Proxy/kein Zugang) |

Node-`fetch` braucht hinter dem Proxy `NODE_USE_ENV_PROXY=1`.

## Wort-Zählung und Datei-Nummern (Fallstricke)

- **Wortzahl:** App (Tanzil) 77 433 Wörter, quran.com 77 429. Nur **4 Verse** passen nicht 1:1:
  2:181, 8:6, 13:37 (quran.com schreibt „بَعْدَ مَا“ als ein Wort) und 37:130 („إِلْ يَاسِينَ“).
  Alle anderen 6232 Verse stimmen Wort für Wort überein (geprüft über die Buchstaben-Gerüste,
  nicht nur die Anzahl). Werkzeug: `tools/audio/compare-word-counts.mjs`.
- **Datei-Nummern der Wort-Audios:** Die `audio_url` der Wörter in der API zählt Pausenzeichen
  (ۚ ۖ ۛ ۞ …) mit und zeigt in vielen Versen auf Dateien, die es nicht gibt (z. B. 2:2 → 404).
  Auf dem CDN liegen pro Vers fortlaufend 001…N (N = Wortzahl bei quran.com) – geprüft für **alle
  6236 Verse** mit `tools/audio/check-wbw-files.mjs`. Die App rechnet daher selbst:
  Datei = Position des Wortes bei quran.com.
- **Zeitmarken:** enthalten vereinzelt Müll-Einträge (`[1]` ohne Zeiten), Wiederholungen (der
  Scheich wiederholt Wörter) und bei Husary-Muallim/Abdul Basit einige überlappende Verse. Die App
  filtert das; im Zweifel wird nur der Vers hervorgehoben, nie ein falsches Wort.
  Prüfung mit echten Daten: `tools/audio/verify-timing.test.ts`.

## Datenschutz

Beim Anhören sehen die Server der Quran Foundation die IP-Adresse und welche Sure/welches Wort
abgerufen wird. Keine Konten, keine Stimme, keine Kennung. Text für die App:
`AUDIO_PRIVACY_NOTE` in `src/audio/credits.ts`.

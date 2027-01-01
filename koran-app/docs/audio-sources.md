# Audio-Quellen: Rezitationen, Wort-Aussprache, Zeitmarken

Stand: 01.01.2027. Geprüft aus dem Entwicklungs-Container (Zugriff über Proxy).

## Kurz

| Was | Quelle | Schlüssel nötig? |
|---|---|---|
| Ganze Suren und Wortzeiten (32 von 33 Rezitationen) | **MP3Quran.net**, API v4 (<https://docs.mp3quran.net>) | nein |
| Abdul Basit, Ausweich-Quelle für 8 weitere | Quran Foundation (QuranicAudio, quran.com) | nein (noch) |
| Aussprache einzelner Wörter | quran.com: `https://audio.qurancdn.com/wbw/SSS_VVV_NNN.mp3` | nein |

Die App **streamt** alles direkt von diesen Servern. Es wird **kein Audio und keine Zeitdaten ins Repo gelegt** und nichts auf eigenen Servern bereitgestellt.

## Quelle wechseln

Alles steht in `src/audio/sources.ts`. Jede Quelle ist ein Baustein mit derselben Form (`RecitationSource`): Adresse der Tondatei, Adresse der
Wortzeiten, Lesen der Antwort, Wortzählung, Regeln für den Zwischenspeicher. Player, Markierung und Testseite kennen nur diese Form.

- **Quran.com bevorzugen:** in `SOURCE_ORDER` die beiden Einträge tauschen. Wer dort fehlt, kommt weiter von mp3quran.
- **Neue Quelle:** einen Baustein ergänzen und bei den Rezitatoren (`reciters.ts`, `refs`) eintragen, wo sie zu finden sind.

## MP3Quran.net (geprüft 01.01.2027)

- Basis `https://api.mp3quran.net/v4`, kostenlos, nur lesen, 600 Abrufe je Minute und IP. Der Code einer Rezitation (`mahmoud-husary/r1`) ist dauerhaft.
- Wortzeiten: `/recitations/{code}/surahs/{n}/word-timings` → `[Vers, Wort, Start ms, Ende ms, Vorkommen]`. Wiederholte Wörter kommen mehrfach vor.
  Einträge aus `estimated` sind geraten, die App markiert sie nicht.
- Ton: `https://cdn.mp3quran.net/audio/{code}/{001…114}.mp3`, Springen möglich (Range).
- **Pflicht laut Doku:** neben den Zeiten darauf hinweisen, dass sie automatisch entstehen und falsch sein können → `TIMING_NOTE` in `credits.ts`, sichtbar beim Abspielen.
- **Zwischenspeicher:** 1 Tag ohne Nachfrage, bis 7 Tage sofort benutzen und im Hintergrund mit ETag nachfragen, ohne Internet höchstens 30 Tage.
  Höchstens 40 Suren bleiben auf dem Handy. Quran Foundation weiterhin höchstens 7 Tage.
- **Erlaubnis:** Auf <https://www.mp3quran.net/eng/privacy> (gelesen 01.01.2027) steht wörtlich: „Copyrights: All rights are available to everyone, and we allow
  any visitor or developer to copy any material or use any link on the websites.“ Arabisch ebenso: „الحقوق: جميع الحقوق متاحة للجميع و يحق لأي زائر أو مطور
  استخدام اي مادة أو رابط من الموقع“. Das ist die Erlaubnis des Betreibers. Ob jeder Rezitator oder Verlag ihm alle Rechte gegeben hat, steht dort nicht;
  dieses Restrisiko gibt es bei jeder Quelle, auch bei der Quran Foundation („non-infringement“ ausgeschlossen).
- Wortzählung: am ganzen Text verglichen, nur 15:7 weicht ab („law mā“ ist dort ein Wort) → `MP3QURAN_WORDS` in `wordMap.ts`.

### Auswahl der Rezitatoren

239 Hafs-Rezitationen, 166 mit allen 114 Suren, 157 davon mit Wortzeiten für alle. Je Rezitator **eine** Aufnahme; einzige Ausnahme ist Husarys
Lehr-Rezitation. Geprüft für jeden in der Liste: alle 114 Dateien da und gleich groß wie die Datei, zu der die Zeiten gehören, höchstens 13 von 77.432
Wörtern ohne Zeit, und die Zeiten mit unserer eigenen Erkennung nachgemessen:

- Suren 93 und 112, 55 Wörter je Rezitator: überall innerhalb von 75 ms.
- Letzter Vers von 2, 18 und 36 (dort wäre ein Versatz am größten): 2.257 von 2.260 Wörtern innerhalb von 150 ms.

| Nicht dabei | Grund |
|---|---|
| Ahmad Al-Masarawi | 7:206 um 0,8 s verschoben, die Datei ist eine andere |
| Abdul Basit bei mp3quran | nur 32 kbit/s, deshalb von quran.com (192 kbit/s) |
| Muhammad Jibreel, Sayed Ramadan, Raad Al-Kurdi, Abdullah Buaijan, Khalid Al-Qahtani | 61 bis 99 Wörter oder ganze Verse ohne Zeit |
| Abdulmohsen Al-Qasim | Dateigrößen passen nicht zu den Zeiten |
| Saber Abdul-Hakam, Khalifa At-Tunaiji, Ibrahim Al-Akhdar u. a. | schwächerer Ton (48 bis 96 kbit/s), weniger bekannt |
| Idris Abkar, Muhammad Al-Luhaidan | nicht alle 114 Suren |

Ahmad Al-Ajmi, Sure 24: am Ende um 1,2 s verschoben, dort markiert die App nur den Vers (`versesOnly`). Yasser Ad-Dosari hat bei mp3quran nur eine
Rezitation, keine Beta; bei quran.com liegt dieselbe Aufnahme. Maher Al-Muaiqly und Ali Al-Hudhaify gibt es dort nur mit 64 kbit/s (gesprochen gut verständlich).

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
  (Muster in `src/audio/sources.ts`) – Rezitationen und Wort-Aussprache laufen also weiter. Nur
  das **Mitlesen** (Wort-Hervorhebung) und das Springen zu einem Vers fallen weg; die App zeigt
  dann „Mitlesen ist für diese Sure gerade nicht verfügbar. Die Rezitation läuft trotzdem.“
- **Später, falls nötig:** kleiner eigener Proxy (z. B. Cloudflare Worker) mit Developer-Console-
  Zugang, der die Zeitmarken-Anfrage weiterreicht. In der App ändert sich dann nur
  die Adresse im Baustein `quranCom` in `src/audio/sources.ts`.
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

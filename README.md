# Ramadan-Helferplan

Web-App vom Verein der Zukunft in München: Wer hilft im Ramadan wann wobei? Helfer tragen sich am Handy ein, das Orga-Team plant unter `/admin`.

Anleitung für den Verein: [docs/ANLEITUNG.md](docs/ANLEITUNG.md)

## Start

Node.js ab 22, für die Emulatoren zusätzlich Java 21.

```bash
npm install
npm run emulators                 # Firestore, Auth und Hosting lokal
npm run dev -- --mode emulator    # zweites Terminal, nutzt die Emulatoren
```

## Tests

```bash
npm run test:unit    # Zeiten, Gebetszeiten, Texte
npm run test:rules   # Security Rules im Emulator, mit Angriffen
npm run test:e2e     # Playwright gegen Emulatoren und Hosting mit CSP
npm test             # alles nacheinander
```

`test:rules` und `test:e2e` nutzen dieselben Ports. Starte sie nacheinander und beende vorher `npm run emulators`.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `firestore.rules` | Alle Rechte. Der Server entscheidet, das Frontend zeigt nur an. |
| `src/lib/` | Zeiten, Gebetszeiten, Tagesplätze, Zugriff auf Firebase |
| `src/helper/` | Ansicht für Helfer |
| `src/admin/` | Admin-Bereich |
| `src/legal/` | Impressum und Datenschutz mit Platzhaltern |
| `src/ui/`, `src/styles/` | Gemeinsame Bausteine und Farben |
| `public/` | Icons, Manifest, Service Worker |
| `online-stellen.mjs` | Einrichtung und Hochladen in einem Schritt |
| `firebase.json` | Datenbankstandort, Anmeldearten, Hosting mit CSP und Headern. `firebase.test.json` erlaubt zusätzlich die Emulatoren. |

Jede Aufgabe hat pro Datum ein Dokument `shifts/{datum}_{aufgabe}` mit eigenen Plätzen. Beim erneuten Erzeugen bleibt `people` unberührt.

Das Repo ist öffentlich. Committe keine Schlüssel, Codes, Sicherungen oder Namen. Die öffentliche Firebase-Konfiguration legt `online-stellen.mjs` beim Hochladen als `firebase-config.json` neben die Seite.

## Deployment

`node online-stellen.mjs` in der Google Cloud Shell richtet Firebase beim ersten Mal ein und spielt danach neue Versionen ein. Die Zeile zum Einfügen steht in der [Anleitung, Teil B](docs/ANLEITUNG.md#teil-b-einmalige-einrichtung).

Logo und Name gehören dem Verein der Zukunft e.V.

// Macht aus einem Build mehrere Webseiten. Jede bekommt ihren Namen und ihre eigene Datei firebase-config.json,
// darin steht, zu welchem Bereich der Datenbank sie gehört. Der Programmcode ist überall derselbe und kennt nur sich selbst.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

const NAME = 'Verein der Zukunft'
/** Farbe der Handyleiste und des Startbilds. Alle anderen Farben stehen in src/styles/base.css. */
export const LOOKS = { '': { bar: '#082d2b', page: '#fbfaf4' }, beere: { bar: '#3f0f29', page: '#fdf8f9' } }

export function makeSite(build, out, { area, name, people, look = '' }, sdk) {
  rmSync(out, { recursive: true, force: true })
  cpSync(build, out, { recursive: true })
  for (const file of ['index.html', 'manifest.webmanifest']) {
    // Als Funktion eingesetzt, damit ein $ im Namen nichts anrichtet. Anführungszeichen und spitze Klammern sind schon ausgeschlossen.
    const text = readFileSync(`${out}/${file}`, 'utf8').replaceAll(`Helferplan | ${NAME}`, () => `Helferplan | ${name}`).replaceAll(`vom ${NAME} in München`, () => `| ${name}`).replaceAll('#082d2b', LOOKS[look].bar).replaceAll('#fbfaf4', LOOKS[look].page)
    writeFileSync(`${out}/${file}`, text)
  }
  writeFileSync(`${out}/firebase-config.json`, JSON.stringify({ ...sdk, site: { area, name, people, look } }))
}

/** Dieselben Regeln, Weiterleitungen und Sicherheits-Header für jede Seite */
export function hosting(sites) {
  const { hosting: base } = JSON.parse(readFileSync('firebase.json', 'utf8'))
  return sites.map(({ site, folder }) => ({ ...base, site, public: folder }))
}

// Für die Tests: node seiten.mjs baut zwei Seiten und die Konfiguration für den Emulator.
if (process.argv[1]?.endsWith('seiten.mjs')) {
  const sdk = { projectId: 'demo-helferplan', apiKey: 'demo', appId: 'demo' }
  makeSite('dist-test/build', 'dist-test/haupt', { area: 'haupt', name: NAME, people: 'Helfern' }, sdk)
  makeSite('dist-test/build', 'dist-test/zwei', { area: 'x7k2m9q4w8e1r5t3', name: 'Zweite Seite', people: 'Helferinnen', look: 'beere' }, sdk)
  const config = JSON.parse(readFileSync('firebase.json', 'utf8'))
  config.hosting = hosting([{ site: 'demo-haupt', folder: 'dist-test/haupt' }, { site: 'demo-zwei', folder: 'dist-test/zwei' }])
  for (const h of config.hosting) for (const x of h.headers[0].headers) {
    if (x.key === 'Content-Security-Policy') x.value = x.value.replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:8080 http://127.0.0.1:9099")
  }
  config.hosting.forEach((h) => { h.headers[0].headers = h.headers[0].headers.filter((x) => x.key !== 'Strict-Transport-Security') })
  config.emulators = { firestore: { port: 8080 }, auth: { port: 9099 }, hosting: { port: 5000 }, ui: { enabled: false }, singleProjectMode: true }
  writeFileSync('firebase.test.json', JSON.stringify(config, null, 2))
}

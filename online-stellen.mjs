#!/usr/bin/env node
// Stellt den Helferplan online. Beim ersten Mal legt das Skript alles in Firebase an, danach spielt es nur die neue Fassung ein.
// Gedacht für die Google Cloud Shell (shell.cloud.google.com), dort ist alles Nötige schon installiert.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const NOTE = '.projekt' // merkt sich die Projekt-ID, liegt nicht in Git
const say = (text) => console.log(`\n== ${text}`)
const stop = (text) => { console.error(`\nAbgebrochen: ${text}`); process.exit(1) }
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: 'inherit' })
const read = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const ask = (question) => execFileSync('bash', ['-c', 'read -r -p "$0 " x; printf %s "$x"', question], { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] }).trim()

const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 22 || (major === 22 && minor < 12)) stop(`Node.js ${process.versions.node} ist zu alt, nötig ist 22.12 oder neuer. In der Cloud Shell hilft: nvm install 22`)
try { read('gcloud', '--version') } catch { stop('Öffne dafür die Google Cloud Shell: https://shell.cloud.google.com') }

let project = existsSync(NOTE) ? readFileSync(NOTE, 'utf8').trim() : ''
if (!project) {
  project = ask('Wie heißt die Projekt-ID aus Firebase?')
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)) stop('Das ist keine Projekt-ID. Sie steht in Firebase unter dem Projektnamen, zum Beispiel helferplan-vdz.')
}
const firebase = (...args) => run('npx', 'firebase', ...args, '--project', project)
const firebaseJson = (...args) => JSON.parse(read('npx', 'firebase', ...args, '--project', project, '--json')).result

say('Pakete installieren')
run('npm', 'ci', '--no-audit', '--no-fund')

say('Verbindung zu Firebase prüfen')
let apps
try {
  apps = firebaseJson('apps:list', 'WEB')
} catch {
  console.log('Firebase braucht noch deine Anmeldung. Beantworte die zwei Fragen mit n, öffne dann den Link und füge den Code hier ein.')
  run('npx', 'firebase', 'login', '--no-localhost')
  try { apps = firebaseJson('apps:list', 'WEB') } catch { stop(`Ich komme nicht an das Projekt "${project}". Prüfe die Projekt-ID und ob du mit dem richtigen Google-Konto angemeldet bist.`) }
}
writeFileSync(NOTE, project + '\n')
if (!apps.length) {
  firebase('apps:create', 'WEB', 'Helferplan')
  apps = firebaseJson('apps:list', 'WEB')
}

say('Seite bauen')
run('npm', 'run', 'build')
// Diese Angaben sind öffentlich, jeder Browser bekommt sie. Den Schutz übernehmen die Regeln in firestore.rules.
writeFileSync('dist/firebase-config.json', JSON.stringify(firebaseJson('apps:sdkconfig', 'WEB', apps[0].appId).sdkConfig))

say('Datenbank, Anmeldung, Regeln und Seite hochladen')
firebase('deploy')

say('Admin prüfen')
const emulator = process.env.FIRESTORE_EMULATOR_HOST
const admins = `${emulator ? `http://${emulator}` : 'https://firestore.googleapis.com'}/v1/projects/${project}/databases/(default)/documents/admins`
const headers = { authorization: `Bearer ${read('gcloud', 'auth', 'print-access-token')}`, 'x-goog-user-project': project, 'content-type': 'application/json' }
async function firestore(url, options) {
  const r = await fetch(url, { headers, ...options })
  if (!r.ok) stop(`Die Seite ist online, aber der Admin fehlt noch (Fehler ${r.status}). Starte das Skript noch einmal.`)
  return r.json()
}
if (!(await firestore(admins)).documents?.length) {
  const mail = ask('Mit welcher E-Mail-Adresse soll sich der erste Admin anmelden?').toLowerCase()
  if (!/^[^@/\s]+@[^@/\s]+\.[^@/\s]+$/.test(mail)) stop('Das ist keine E-Mail-Adresse. Starte das Skript noch einmal.')
  await firestore(`${admins}/${encodeURIComponent(mail)}`, { method: 'PATCH', body: JSON.stringify({ fields: { added: { booleanValue: true } } }) })
}

say('Fertig')
console.log(`Helfer:     https://${project}.web.app\nOrga-Team:  https://${project}.web.app/admin`)

#!/usr/bin/env node
// Stellt den Helferplan online. Beim ersten Mal legt das Skript alles in Firebase an, danach spielt es nur die neue Fassung ein.
// Gedacht für die Google Cloud Shell (shell.cloud.google.com), dort ist alles Nötige schon installiert.
//
//   node online-stellen.mjs                         neue Fassung einspielen
//   node online-stellen.mjs --passwort              neues Passwort für die Leitung
//   node online-stellen.mjs --einspielen=DATEI      eine Sicherung zurückspielen
//   node online-stellen.mjs --adresse=meine-zweite-seite --name="Name der Seite" --kurz=Kurzname --menschen=Helferinnen --farbe=beere
//                                                   einmalig: eine weitere Webseite anlegen
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { parseArgs } from 'node:util'
import { LOOKS, hosting, makeSite } from './seiten.mjs'
import { convert, isOld } from './umzug.mjs'

const NOTE = '.projekt' // merkt sich die Projekt-ID, liegt nicht in Git
const say = (text) => console.log(`\n== ${text}`)
const stop = (text) => { console.error(`\nAbgebrochen: ${text}`); process.exit(1) }
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: 'inherit' })
const read = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const ask = (question, hidden = false) => {
  const text = execFileSync('bash', ['-c', `read -r ${hidden ? '-s' : ''} -p "$0 " x; printf %s "$x"`, question], { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] })
  if (hidden) console.log('')
  return text.trim()
}

const { values: arg } = parseArgs({ options: { passwort: { type: 'boolean' }, einspielen: { type: 'string' }, adresse: { type: 'string' }, name: { type: 'string' }, kurz: { type: 'string' }, knopf: { type: 'string' }, menschen: { type: 'string' }, farbe: { type: 'string' } } })
for (const k of ['name', 'kurz', 'knopf', 'menschen']) if (arg[k] !== undefined && !/^[\p{L}\d .'’-]{2,60}$/u.test(arg[k])) stop(`--${k} darf nur Buchstaben, Ziffern und Leerzeichen enthalten.`)
if (arg.adresse !== undefined && !/^[a-z0-9][a-z0-9-]{4,28}[a-z0-9]$/.test(arg.adresse)) stop('--adresse darf nur kleine Buchstaben, Ziffern und Bindestriche enthalten, 6 bis 30 Zeichen.')
if (arg.farbe !== undefined && !(arg.farbe in LOOKS)) stop('--farbe kennt nur beere.')
if (arg.adresse && !arg.name) stop('Zu --adresse gehört auch --name="Name der Seite".')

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

// ---------- Datenbank direkt ansprechen, mit den Rechten des angemeldeten Google-Kontos ----------

const { FIRESTORE_EMULATOR_HOST: dbTest, FIREBASE_AUTH_EMULATOR_HOST: authTest } = process.env
const root = `projects/${project}/databases/(default)/documents`
const DB = `${dbTest ? `http://${dbTest}` : 'https://firestore.googleapis.com'}/v1/`
const AUTH = `${authTest ? `http://${authTest}/identitytoolkit.googleapis.com` : 'https://identitytoolkit.googleapis.com'}/v1/projects/${project}/accounts`
const headers = () => ({ authorization: `Bearer ${read('gcloud', 'auth', 'print-access-token')}`, 'x-goog-user-project': project, 'content-type': 'application/json' })
let auth = headers()
async function call(url, method = 'GET', body, allow = []) {
  const r = await fetch(url, { method, headers: auth, ...(body ? { body: JSON.stringify(body) } : {}) })
  const data = await r.json().catch(() => ({}))
  if (!r.ok && !allow.includes(r.status)) throw new Error(`${method} ${url.replace(/\?.*/, '').split('/').slice(-3).join('/')}: ${r.status} ${data.error?.message ?? ''}`)
  return { ok: r.ok, status: r.status, data }
}
const url = (path) => `${DB}${root}/${path.split('/').map(encodeURIComponent).join('/')}`

/** Alle Dokumente, auch die in den Bereichen der einzelnen Webseiten */
async function readAll(parent = '') {
  const base = parent ? url(parent) : `${DB}${root}`
  const ids = []
  for (let token = ''; ;) {
    const { data } = await call(`${base}:listCollectionIds`, 'POST', { pageSize: 100, ...(token ? { pageToken: token } : {}) })
    ids.push(...(data.collectionIds ?? []))
    if (!(token = data.nextPageToken)) break
  }
  const docs = []
  for (const id of ids) {
    for (let token = ''; ;) {
      const { data } = await call(`${base}/${encodeURIComponent(id)}?pageSize=300${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`)
      for (const d of data.documents ?? []) docs.push({ path: d.name.slice(d.name.indexOf('/documents/') + 11), fields: d.fields ?? {} })
      if (!(token = data.nextPageToken)) break
    }
  }
  if (!parent) for (const area of docs.filter((d) => /^areas\/[^/]+$/.test(d.path))) docs.push(...await readAll(area.path))
  return docs
}
async function each(list, work) {
  const rest = [...list]
  await Promise.all(Array.from({ length: 8 }, async () => { for (let x; (x = rest.shift());) await work(x) }))
}
const put = (d) => call(url(d.path), 'PATCH', { fields: d.fields })
const text = (v) => ({ stringValue: v })

async function backUp() {
  const docs = await readAll()
  if (!docs.length) return docs
  const dir = `${homedir()}/helferplan-sicherungen`
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const file = `${dir}/${project}-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.json`
  writeFileSync(file, JSON.stringify({ project, documents: docs }), { mode: 0o600 })
  if (JSON.parse(readFileSync(file, 'utf8')).documents.length !== docs.length) stop('Die Sicherung ließ sich nicht zurücklesen. Es wurde nichts verändert.')
  console.log(`${docs.length} Dokumente gesichert: ${file}`)
  return docs
}

say('Datenbank sichern')
let docs = []
try {
  // 404 heißt: Das Projekt ist neu und hat noch keine Datenbank.
  const probe = await call(`${DB}${root}:listCollectionIds`, 'POST', { pageSize: 1 }, [404])
  docs = probe.status === 404 ? [] : await backUp()
  if (!docs.length) console.log('Noch keine Daten vorhanden.')
} catch (e) {
  stop(`Die Sicherung hat nicht geklappt, deshalb habe ich nichts verändert. (${e.message})`)
}

if (arg.einspielen) {
  const saved = JSON.parse(readFileSync(arg.einspielen, 'utf8'))
  if (saved.project !== project) stop('Diese Sicherung gehört zu einem anderen Projekt.')
  say(`${saved.documents.length} Dokumente zurückspielen`)
  await each(saved.documents, put)
  say('Fertig')
  process.exit(0)
}

// ---------- Webseiten ----------

const area = (d) => ({ id: d.path.split('/')[1], ...Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, v.stringValue ?? Number(v.integerValue)])) })
const sites = docs.filter((d) => /^areas\/[^/]+$/.test(d.path)).map(area).sort((a, b) => a.order - b.order)
if (!sites.length) sites.push({ id: 'haupt', order: 0, site: project, label: 'Männer', name: 'Verein der Zukunft', people: 'Helfern', url: `https://${project}.web.app` })
// So hieß die erste Seite bis zum 29.12.2026.
if (sites[0].label === 'Hauptseite') sites[0].label = 'Männer'
if (arg.adresse) {
  let s = sites.find((x) => x.site === arg.adresse)
  if (!s) {
    say('Weitere Adresse anlegen')
    const have = firebaseJson('hosting:sites:list').sites.map((x) => x.name.split('/').pop())
    if (!have.includes(arg.adresse)) {
      try { firebase('hosting:sites:create', arg.adresse, '--non-interactive') } catch { stop(`Die Adresse ${arg.adresse}.web.app geht nicht, wahrscheinlich ist sie vergeben. Nimm eine andere. An deiner Seite wurde nichts verändert.`) }
    }
    sites.push(s = { id: randomBytes(10).toString('hex'), order: sites.length, site: arg.adresse, url: `https://${arg.adresse}.web.app` })
  }
  Object.assign(s, { name: arg.name, label: arg.kurz ?? arg.knopf ?? s.label ?? arg.name, people: arg.menschen ?? s.people ?? 'Helfern', look: arg.farbe ?? s.look ?? '' })
}

say('Seite bauen')
run('npm', 'run', 'build')
// Diese Angaben sind öffentlich, jeder Browser bekommt sie. Den Schutz übernehmen die Regeln in firestore.rules.
const sdk = firebaseJson('apps:sdkconfig', 'WEB', apps[0].appId).sdkConfig
sites.forEach((s) => makeSite('dist', `dist-seiten/${s.site}`, { area: s.id, name: s.name, people: s.people, look: s.look }, sdk))
writeFileSync('firebase.deploy.json', JSON.stringify({ ...JSON.parse(readFileSync('firebase.json', 'utf8')), hosting: hosting(sites.map((s) => ({ site: s.site, folder: `dist-seiten/${s.site}` }))) }, null, 2))

// Jede Webseite hat ihre eigene Leitung mit eigenem Passwort. Die Passwörter vor dem Hochladen fragen: Danach soll nichts mehr warten.
auth = headers()
const mailOf = (s) => `leitung${s.id === 'haupt' ? '' : `-${s.id}`}@${project}.web.app`
const account = async (s) => (await call(`${AUTH}:lookup`, 'POST', { email: [mailOf(s)] }, [400, 404])).data.users?.[0]?.localId
const admins = docs.filter((d) => d.path.startsWith('admins/')).map((d) => ({ uid: d.path.slice(7), area: d.fields.area?.stringValue }))
// Bis zum 29.12.2026 gab es eine gemeinsame Leitung ohne Bereich. Sie wird die Leitung der ersten Seite und behält ihr Passwort.
const splitting = admins.length > 0 && admins.every((a) => !a.area)
let asked = false
for (const s of sites) {
  s.uid = await account(s).catch(() => undefined)
  const known = s.uid && admins.some((a) => a.uid === s.uid)
  if (known && !arg.passwort) continue
  say(`Passwort für die Leitung: ${s.label}`)
  if (!asked) console.log('Mindestens 12 Zeichen, am besten vier zufällige Wörter. Beim Tippen siehst du nichts, das ist normal.')
  asked = true
  for (;;) {
    const password = ask(known ? 'Neues Passwort (nur Enter lässt das alte):' : 'Neues Passwort:', true)
    if (!password && known) break
    if (!password) stop('Kein Passwort eingegeben. An deiner Seite wurde nichts verändert.')
    if (password.length < 12) { console.log('Zu kurz, es müssen mindestens 12 Zeichen sein.'); continue }
    if (ask('Noch einmal zur Kontrolle:', true) === password) { s.password = password; break }
    console.log('Die beiden stimmen nicht überein. Noch mal von vorn.')
  }
}

say('Datenbank, Anmeldung, Regeln und Seite hochladen')
firebase('deploy', '--config', 'firebase.deploy.json')
auth = headers()

const again = 'Starte dasselbe noch einmal, es macht dort weiter, wo es aufgehört hat.'
try {
  await each(sites, (s) => put({ path: `areas/${s.id}`, fields: { order: { integerValue: String(s.order) }, site: text(s.site), label: text(s.label), name: text(s.name), people: text(s.people), look: text(s.look ?? ''), url: text(s.url) } }))

  if (docs.some(isOld)) {
    say('Bisherige Einträge übernehmen')
    // Seit der Sicherung kann noch jemand etwas eingetragen haben. Ab jetzt sperren die neuen Regeln die alte Stelle.
    const before = await readAll()
    const wanted = convert(before)
    await each(wanted, async (d) => {
      // Nur anlegen, nie überschreiben: 409 heißt, ein früherer Versuch hat es schon übernommen.
      const r = await call(`${url(d.path)}?currentDocument.exists=false`, 'PATCH', { fields: d.fields }, [400, 409])
      if (!r.ok && !/exist/i.test(r.data.error?.message ?? '')) throw new Error(r.data.error?.message)
    })
    const now = new Map((await readAll()).map((d) => [d.path, d]))
    const lost = wanted.filter((d) => !now.has(d.path))
    if (lost.length) throw new Error(`${lost.length} Dokumente fehlen am neuen Platz, das Alte bleibt deshalb stehen.`)
    const names = (list) => list.reduce((n, d) => n + Object.keys(d.fields.people?.mapValue?.fields ?? {}).length, 0)
    await each(before.filter(isOld), (d) => call(url(d.path), 'DELETE'))
    console.log(`Übernommen: ${wanted.filter((d) => d.path.includes('/shifts/')).length} Tagespläne mit ${names(wanted)} Einträgen.`)
  }

  // Eine neue Seite startet mit Zeitraum und Aufgaben der ersten. Die Tage entstehen beim ersten Login ihrer Leitung.
  const all = await readAll()
  const has = (path) => all.find((d) => d.path === path)
  const base = has('areas/haupt/config/app')
  for (const s of sites.filter((x) => base && !has(`areas/${x.id}/config/app`))) {
    const { test, calendar, namesDeletedFor, ...fields } = base.fields
    await each(all.filter((d) => d.path.startsWith('areas/haupt/tasks/')), (d) => put({ path: d.path.replace('haupt', s.id), fields: d.fields }))
    await put({ path: `areas/${s.id}/config/app`, fields })
  }
  if (splitting) {
    // Einmalig, vom Verein gewünscht: Essen ohne Uhrzeit beginnt zum Iftar. Ohne Kalenderstand rechnet der nächste Login alle Tage neu.
    const iftar = { mapValue: { fields: { kind: text('prayer'), prayer: text('maghrib'), offset: { integerValue: '0' } } } }
    for (const d of (await readAll()).filter((x) => /^areas\/[^/]+\/tasks\/essen$/.test(x.path) && x.fields.start?.mapValue?.fields?.kind?.stringValue === 'none')) {
      await put({ path: d.path, fields: { ...d.fields, start: iftar } })
      const c = `${d.path.split('/').slice(0, 2).join('/')}/config/app`
      await call(`${url(c)}?updateMask.fieldPaths=calendar`, 'PATCH', { fields: {} })
    }
  }

  for (const s of sites) {
    if (s.password) {
      s.uid ??= await account(s)
      if (s.uid) await call(`${AUTH}:update`, 'POST', { localId: s.uid, password: s.password, validSince: String(Math.floor(Date.now() / 1000)) })
      else s.uid = (await call(AUTH, 'POST', { email: mailOf(s), password: s.password })).data.localId
    }
    if (s.uid) await put({ path: `admins/${s.uid}`, fields: { area: text(s.id), at: { timestampValue: new Date().toISOString() } } })
  }
  // Konten von früher, die zu keiner Seite mehr gehören
  for (const { uid } of admins.filter((a) => !sites.some((s) => s.uid === a.uid))) {
    await call(url(`admins/${uid}`), 'DELETE')
    await call(`${AUTH}:delete`, 'POST', { localId: uid }, [400, 404])
  }
} catch (e) {
  stop(`Die Seite ist hochgeladen, aber noch nicht fertig eingerichtet. ${again} (${e.message})`)
}

say('Fertig')
for (const s of sites) console.log(`${s.label}\n   Seite:    ${s.url}\n   Leitung:  ${s.url}/leitung\n`)
console.log(sites.length > 1 ? 'Melde dich jetzt bei jeder Leitung einmal an. Dabei entstehen alle Tage mit den aktuellen Gebetszeiten.' : 'Melde dich jetzt einmal bei der Leitung an. Dabei entstehen alle Tage mit den aktuellen Gebetszeiten.')

import { readFileSync } from 'node:fs'
import { type Browser, type Page, expect, test } from '@playwright/test'
import { collection, doc, getDocs, setDoc } from 'firebase/firestore'
import { addDays } from '../../src/lib/time'
import { helper, raw, readShift, seed, shift, task, today, wipe } from './seed'

const AUTH = 'http://127.0.0.1:9099'
const MAIL = 'orga@example.org'
const PASS = 'ein-langes-passwort'

async function account(email: string): Promise<string> {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASS, returnSecureToken: true }) })
  return (await r.json()).localId
}
const grant = (uid: string, email: string) => raw((db) => setDoc(doc(db, 'admins', uid), { email }))
const invite = (code: string) => raw((db) => setDoc(doc(db, 'invites', code), { until: new Date(Date.now() + 86400000) }))

async function login(page: Page, email = MAIL) {
  await page.goto('/admin')
  await page.getByLabel('E-Mail').fill(email)
  await page.getByLabel('Passwort').fill(PASS)
  await page.getByRole('button', { name: 'Anmelden' }).click()
}
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Bereiche' }).getByRole('link', { name }).click()
async function admin(browser: Browser) {
  await grant(await account(MAIL), MAIL)
  const page = await (await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })).newPage()
  await login(page)
  return page
}
async function office(browser: Browser, start = 0) {
  await wipe()
  const page = await admin(browser)
  await page.getByLabel('Erster Fastentag').fill(addDays(today(), start))
  await page.getByLabel('Letzter Fastentag').fill(addDays(today(), start + 29))
  await page.getByLabel('Vereinscode').fill('Dattel Laterne 482')
  await page.getByRole('button', { name: 'Einrichten' }).click()
  await expect(page.getByRole('navigation', { name: 'Bereiche' })).toBeVisible({ timeout: 20000 })
  return page
}
const all = () => raw(async (db) => (await getDocs(collection(db, 'shifts'))).docs.map((d) => ({ id: d.id, ...(d.data() as any) })))
/** Fenster offen halten, egal zu welcher Uhrzeit der Test läuft. */
const openToday = (id: string) => raw((db) => setDoc(doc(db, 'shifts', `${today()}_${id}`), { opensAt: new Date(Date.now() - 3600000), closesAt: new Date(Date.now() + 3600000) }, { merge: true }))

test('Kein Zugang ohne Einladung, mit Link sofort drin, auch wenn das Konto schon da ist', async ({ browser }) => {
  await seed([shift('Essen')])
  await account('fremd@example.org')
  const page = await (await browser.newContext()).newPage()
  await login(page, 'fremd@example.org')
  await expect(page.getByRole('heading', { name: 'Dir fehlt noch die Freigabe' })).toBeVisible()
  await page.getByLabel('Einladungscode').fill('geraten-geraten-geraten-1234')
  await page.getByRole('button', { name: 'Einladung einlösen' }).click()
  await expect(page.getByText('Diese Einladung gilt nicht mehr')).toBeVisible()
  await invite('ahorn-birne-dattel-1234')
  await page.getByLabel('Einladungscode').fill('ahorn-birne-dattel-1234')
  await page.getByRole('button', { name: 'Einladung einlösen' }).click()
  await expect(page.getByRole('navigation', { name: 'Bereiche' })).toBeVisible()

  // Neues Konto und ein Konto aus einem früheren Versuch: beide Male reicht der Link
  await account('alt@example.org')
  for (const [email, code] of [['Neu@example.org', 'ahorn-birne-dattel-2345'], ['alt@example.org', 'ahorn-birne-dattel-3456']] as const) {
    await invite(code)
    const p = await (await browser.newContext()).newPage()
    await p.goto(`/admin#einladung=${code}`)
    await expect(p.getByLabel('Einladungscode')).toHaveValue(code)
    await p.getByLabel('E-Mail').fill(email)
    await p.getByLabel('Passwort').fill(PASS)
    await p.getByRole('button', { name: 'Konto anlegen' }).click()
    await expect(p.getByRole('navigation', { name: 'Bereiche' })).toBeVisible()
    await expect.poll(() => new URL(p.url()).hash).toBe('')
  }
})

test('Einrichten legt 180 Tagespläne an, erneutes Erzeugen und Verschieben löscht keine Einträge', async ({ browser }) => {
  test.setTimeout(60000)
  const page = await office(browser)
  expect(await all()).toHaveLength(180)
  await openToday('essen')
  const h = await helper(browser, 'Amina', 'K')
  await task(h, 'Essen').getByRole('button', { name: 'eintragen' }).click()
  await h.getByRole('button', { name: 'Nächste 3 Tage' }).click()
  await expect(h.getByText(/Dein Platz bei Essen ist fest/)).toBeVisible()

  await nav(page, 'Zeitraum')
  await page.getByRole('button', { name: 'Tage noch mal erzeugen' }).click()
  await expect(page.getByRole('status').filter({ hasText: /Tagespläne|aktuell/ })).toBeVisible()
  const entries = async () => (await all()).filter((s) => Object.keys(s.people).length).map((s) => s.id).sort()
  expect(await entries()).toHaveLength(4)

  // Mondsichtung: Beginn einen Tag später. Der heutige Eintrag liegt jetzt außerhalb und muss trotzdem bleiben.
  await page.getByLabel('Erster Fastentag').fill(addDays(today(), 1))
  await page.getByRole('button', { name: 'Speichern und Tage erzeugen' }).click()
  await expect(page.getByText(/außerhalb des Zeitraums mit Einträgen habe ich behalten/)).toBeVisible()
  expect(await entries()).toHaveLength(4)
  expect(await all()).toHaveLength(175)
})

test('Testbetrieb: Helfer probieren alles aus, danach bleibt nur der Ramadan übrig', async ({ browser }) => {
  test.setTimeout(60000)
  const page = await office(browser, 30)
  const h = await helper(browser, 'Amina', 'K')
  await expect(h.getByRole('heading', { name: 'Bald geht es los' })).toBeVisible()
  await nav(page, 'Zeitraum')
  await page.getByRole('button', { name: 'Testbetrieb starten' }).click()
  await expect(page.getByText('Der Testbetrieb läuft. Öffne')).toBeVisible()
  expect(await all()).toHaveLength(180 + 48)

  await expect(h.getByText('Testbetrieb: Probier ruhig alles aus')).toBeVisible()
  for (const t of ['Parken', 'Ordner', 'Essen', 'Staubsaugen', 'Video', 'Aufpasser']) await expect(task(h, t).getByRole('button', { name: 'eintragen' })).toBeVisible()
  await task(h, 'Video').getByRole('button', { name: 'eintragen' }).click()
  await h.getByRole('button', { name: 'Nächste 7 Tage' }).click()
  await expect(h.getByText(/Dein Platz bei Video ist fest/)).toBeVisible()

  // Neues Erzeugen lässt Testtage und Einträge stehen
  await page.getByRole('button', { name: 'Tage noch mal erzeugen' }).click()
  await expect(page.getByText('Alle Tagespläne waren schon aktuell')).toBeVisible()
  const entries = async () => (await all()).filter((s) => Object.keys(s.people).length).length
  expect(await entries()).toBe(8)

  await page.getByRole('button', { name: 'Testbetrieb beenden' }).click()
  await page.getByRole('button', { name: 'Beenden und löschen' }).click()
  await expect(h.getByRole('heading', { name: 'Bald geht es los' })).toBeVisible()
  await expect(h.getByText('Testbetrieb: Probier')).toHaveCount(0)
  expect(await all()).toHaveLength(180)
  expect(await entries()).toBe(0)
})

test('Uhrzeit nach Gebet setzen: Helfer sehen sie sofort, Einträge bleiben', async ({ browser }) => {
  const page = await office(browser)
  await openToday('essen')
  const h = await helper(browser, 'Yusuf', 'B')
  await expect(task(h, 'Essen')).toContainText(/ab \d\d:\d\d Uhr/)
  const plan = await readShift(`${today()}_essen`)
  expect(plan.startAt.toMillis()).toBeLessThan((await readShift(`${today()}_parken`)).startAt.toMillis())
  await expect(task(h, 'Parken')).toContainText(/ab \d\d:\d\d Uhr/)
  await expect(task(h, 'Staubsaugen')).toContainText('Nach Isha')
  await expect(task(h, 'Aufpasser')).toContainText('Ganzer Tag')
  await nav(page, 'Aufgaben')
  await page.getByRole('button', { name: 'Bearbeiten von Essen' }).click()
  const beginn = page.getByRole('group', { name: 'Beginn' })
  await beginn.getByLabel('Art der Zeitangabe').selectOption('prayer')
  await beginn.getByLabel('vor oder nach').selectOption('before')
  await beginn.getByRole('spinbutton').fill('60')
  const ende = page.getByRole('group', { name: 'Ende' })
  await ende.getByLabel('Art der Zeitangabe').selectOption('prayer')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText(/Essen ist gespeichert/)).toBeVisible()
  await expect(task(h, 'Essen')).toContainText(/\d\d:\d\d bis \d\d:\d\d Uhr/)
  const s = await readShift(`${addDays(today(), 5)}_essen`)
  expect(s.endAt.toMillis() - s.startAt.toMillis()).toBe(3600000)

  // Schließen vor Öffnen lässt sich nicht speichern
  await page.getByRole('button', { name: 'Bearbeiten von Essen' }).click()
  await page.getByText(/^Eintragen: Fajr bis Asr/).click()
  await page.getByRole('group', { name: 'Eintragen schließt' }).getByLabel('Gebet', { exact: false }).last().selectOption('fajr')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByRole('alert')).toContainText('schließen')
  await page.getByRole('button', { name: 'Abbrechen' }).click()

  // Zeitangabe in Worten ersetzt Beginn und Ende
  await page.getByRole('button', { name: 'Bearbeiten von Essen' }).click()
  await beginn.getByLabel('Art der Zeitangabe').selectOption('text')
  await expect(ende).toHaveCount(0)
  await beginn.getByRole('textbox').fill('Nach dem Gebet')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(task(h, 'Essen')).toContainText('Nach dem Gebet')
  expect(await readShift(`${addDays(today(), 5)}_essen`)).toMatchObject({ timeText: 'Nach dem Gebet', startAt: null, endAt: null })
})

test('Tag: Person eintragen, Chef festlegen, Aufgabe absagen, Text für WhatsApp', async ({ browser }) => {
  const page = await office(browser)
  const h = await helper(browser, 'Amina', 'K')
  await page.getByRole('button', { name: 'Person eintragen bei Video' }).click()
  await page.getByLabel('Vorname').fill('Jürgen')
  await page.getByLabel('Nachname, 1. Buchstabe').fill('ö')
  await page.getByRole('dialog').getByRole('button', { name: 'Eintragen' }).click()
  await expect(task(h, 'Video')).toContainText('Jürgen Ö.')
  // Vor Asr "Voll besetzt", danach "Geschlossen, voll besetzt"
  await expect(task(h, 'Video')).toContainText(/(Voll|Geschlossen, voll) besetzt/)

  await page.getByRole('button', { name: 'Chef festlegen' }).click()
  await page.getByLabel('Chef: Vorname', { exact: true }).fill('Ali')
  await page.getByLabel('Nachname, 1. Buchstabe').first().fill('R')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(task(h, 'Ordner')).toContainText('Ali R.')

  await page.getByRole('button', { name: 'Tag ändern bei Aufpasser' }).click()
  await page.getByLabel('Fällt an diesem Tag aus').check()
  await page.getByRole('button', { name: 'Für diesen Tag speichern' }).click()
  await expect(task(h, 'Aufpasser')).toContainText('Fällt aus')

  await page.getByRole('button', { name: 'Tagesplan für WhatsApp' }).click()
  await page.getByRole('button', { name: 'Text kopieren' }).click()
  await expect(page.getByText('Kopiert')).toBeVisible()
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toContain('Jürgen Ö.')
  expect(text).toContain('Ali R.')
  await page.getByRole('button', { name: 'Schließen', exact: true }).click()

  await page.getByRole('button', { name: 'Jürgen Ö. bei Video austragen' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Austragen' }).click()
  await expect(task(h, 'Video')).toContainText('0 von 1 besetzt')

  await nav(page, 'Lücken')
  await expect(page.getByText(/Es fehlen noch \d+ Leute/)).toBeVisible()
})

test('Verein: Export, Sicherung einspielen, Code ändern, Namen löschen, Team', async ({ browser }) => {
  test.setTimeout(60000)
  const page = await office(browser)
  const past = shift('essen', { title: 'Essen', seats: 6, people: { a_1: { name: 'Hanna W.', at: new Date() } } }, -3)
  await raw((db) => setDoc(doc(db, 'shifts', past.id), past.data))
  await raw((db) => setDoc(doc(db, 'shifts', `${today()}_essen`), { people: { a_2: { name: '=Bilal S.', at: new Date() } } }, { merge: true }))
  await nav(page, 'Verein')

  const load = async (name: string) => {
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name, exact: true }).click()])
    return (await d.path())!
  }
  const csv = readFileSync(await load('Tabelle (CSV)'), 'utf8')
  expect(csv).toContain("'=Bilal S.")
  const backup = await load('Sicherung')

  await page.getByRole('button', { name: 'Namen löschen' }).click()
  await page.getByRole('button', { name: 'Endgültig löschen' }).click()
  await expect(page.getByText(/Gelöscht: Namen aus 1 Tagesplänen/)).toBeVisible()
  expect((await readShift(past.id)).people).toEqual({})
  expect(Object.keys((await readShift(`${today()}_essen`)).people)).toHaveLength(1)

  await page.getByLabel('Sicherung auswählen').setInputFiles({ name: 's.json', mimeType: 'application/json', buffer: readFileSync(backup) })
  await page.getByRole('button', { name: 'Einspielen und überschreiben' }).click()
  await expect(page.getByText(/Tagespläne sind wiederhergestellt/)).toBeVisible({ timeout: 20000 })
  expect((await readShift(past.id)).people.a_1.name).toBe('Hanna W.')

  await page.getByRole('button', { name: 'Code ändern' }).click()
  await page.getByLabel('Neuer Vereinscode').fill('Neuer Code 2027')
  await page.getByRole('button', { name: 'Weiter' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Code ändern' }).click()
  await expect(page.locator('.adm-code')).toHaveText('neuer-code-2027')

  await page.getByRole('button', { name: 'Admin einladen' }).click()
  await page.getByRole('button', { name: 'Link kopieren' }).click()
  const link = await page.evaluate(() => navigator.clipboard.readText())
  expect(link).toMatch(/\/admin#einladung=[a-z]+-[a-z]+-[a-z]+-\d{4}$/)
  const second = await (await browser.newContext()).newPage()
  await second.goto(link)
  await second.getByLabel('E-Mail').fill('zweite@example.org')
  await second.getByLabel('Passwort').fill(PASS)
  await second.getByRole('button', { name: 'Konto anlegen' }).click()
  await expect(second.getByRole('navigation', { name: 'Bereiche' })).toBeVisible()
  await expect(page.getByText('zweite@example.org', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Link kopieren' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: `Entfernen von ${MAIL}` })).toHaveCount(0)

  // Wer entfernt wird, ist sofort draußen
  await page.getByRole('button', { name: 'Entfernen von zweite@example.org' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Entfernen' }).click()
  await expect(second.getByRole('heading', { name: 'Dir fehlt noch die Freigabe' })).toBeVisible()
})

test('Alle Bereiche passen auf den Bildschirm, keine Fehler in der Konsole', async ({ browser }, info) => {
  const page = await office(browser)
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  for (const t of ['Tag', 'Lücken', 'Aufgaben', 'Zeitraum', 'Verein']) {
    await nav(page, t)
    await page.waitForTimeout(400)
    await fits()
    if (process.env.BILDER) await page.screenshot({ path: `s-${info.project.name}-admin-${t}.png` })
  }
  await nav(page, 'Aufgaben')
  await page.getByRole('button', { name: 'Bearbeiten von Ordner' }).click()
  const box = page.getByRole('dialog')
  expect(await box.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0)
  if (process.env.BILDER) await page.screenshot({ path: `s-${info.project.name}-admin-form.png` })
  expect(errors).toEqual([])
})

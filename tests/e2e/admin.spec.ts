import { readFileSync } from 'node:fs'
import { type Browser, type Page, expect, test } from '@playwright/test'
import { collection, doc, getDocs, setDoc, writeBatch } from 'firebase/firestore'
import { DEFAULT_PRAYER, prayerTimes } from '../../src/lib/prayer'
import { addDays } from '../../src/lib/time'
import { HAUPT, SITE2, ZWEI, areas, helper, raw, readShift, seed, shift, task, today, wipe } from './seed'

const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo'
const PASS = 'ein-langes-passwort'

/** Legt das gemeinsame Konto an, wie es sonst online-stellen.mjs macht. */
async function account(email = 'leitung@demo-helferplan.web.app', allowed = true) {
  const r = await fetch(AUTH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASS, returnSecureToken: true }) })
  const { localId } = await r.json()
  if (allowed) await raw((db) => setDoc(doc(db, 'admins', localId), { at: new Date() }))
}
async function login(page: Page, password = PASS) {
  await page.getByLabel('Passwort').fill(password)
  await page.getByRole('button', { name: 'Anmelden' }).click()
}
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Bereiche' }).getByRole('link', { name }).click()
async function office(browser: Browser, start = 0) {
  await wipe()
  await raw(async (db) => { const b = writeBatch(db); areas(b, db); await b.commit() })
  await account()
  const page = await (await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })).newPage()
  await page.goto('/leitung')
  await login(page)
  await page.getByLabel('Erster Fastentag').fill(addDays(today(), start))
  await page.getByLabel('Letzter Fastentag').fill(addDays(today(), start + 29))
  await page.getByRole('button', { name: 'Einrichten' }).click()
  await expect(page.getByRole('navigation', { name: 'Bereiche' })).toBeVisible({ timeout: 20000 })
  return page
}
const all = (area = HAUPT) => raw(async (db) => (await getDocs(collection(db, area, 'shifts'))).docs.map((d) => ({ id: d.id, ...(d.data() as any) })))
/** Fenster offen halten, egal zu welcher Uhrzeit der Test läuft. */
const openToday = (id: string) => raw((db) => setDoc(doc(db, HAUPT, 'shifts', `${today()}_${id}`), { opensAt: new Date(Date.now() - 3600000), closesAt: new Date(Date.now() + 3600000) }, { merge: true }))

test('Leitung im Footer: falsches Passwort kommt nicht rein, richtiges sofort', async ({ browser }) => {
  await seed([shift('Essen')])
  await account()
  await account('fremd@example.org', false)
  const page = await helper(browser, 'Amina K')
  const link = page.getByRole('contentinfo').getByRole('link', { name: 'Leitung' })
  await expect(link).toHaveCSS('text-decoration-line', 'underline')
  await link.click()
  await expect(page.getByRole('textbox')).toHaveCount(1)
  await login(page, 'falsch-geraten')
  await expect(page.getByRole('alert')).toContainText('Das Passwort stimmt nicht.')
  await expect(page.getByRole('navigation', { name: 'Bereiche' })).toHaveCount(0)
  await login(page)
  await expect(page.getByRole('navigation', { name: 'Bereiche' })).toBeVisible()
  // Der Login der Leitung ändert nichts am eigenen Helfernamen
  await page.getByRole('link', { name: 'Zur Seite' }).click()
  await expect(page.getByRole('banner')).toContainText('Amina K.')
})

test('Ein Bereich steuert beide Seiten, Mitteilungen und Feedback bleiben getrennt', async ({ browser }) => {
  test.setTimeout(60000)
  await seed([shift('Essen')])
  await raw(async (db) => {
    await setDoc(doc(db, HAUPT, 'tasks/essen'), { title: 'Essen', note: '', seats: 6, order: 0, start: { kind: 'none' }, end: { kind: 'none' }, opens: { kind: 'clock', time: '00:00' }, closes: { kind: 'clock', time: '23:59' } })
    await setDoc(doc(db, HAUPT, 'feedback/f1'), { text: 'Zettel Hauptseite', at: new Date() })
    await setDoc(doc(db, ZWEI, 'feedback/f2'), { text: 'Zettel Zweite', at: new Date() })
  })
  await account()
  const page = await (await browser.newContext()).newPage()
  await page.goto('/leitung')
  await login(page)
  const site = (name: string) => page.getByRole('group', { name: 'Webseite wählen' }).getByRole('button', { name })
  await expect(site('Hauptseite')).toHaveAttribute('aria-pressed', 'true')
  // Die zweite Seite hat beim ersten Login dieselben Aufgaben und Tage bekommen
  expect(await all(ZWEI)).toHaveLength(30)
  const [a, b] = await Promise.all([helper(browser, 'Omar T'), helper(browser, 'Maryam L', {}, SITE2)])
  await expect(task(b, 'Essen')).toContainText('0 von 6 Helferinnen')

  const write = async (text: string) => {
    await nav(page, 'Wichtig')
    await page.getByRole('button', { name: 'Neue Mitteilung' }).click()
    await page.getByLabel('Text').fill(text)
    await page.getByRole('button', { name: 'Speichern' }).click()
    await expect(page.getByRole('listitem').filter({ hasText: text })).toBeVisible()
  }
  await write('Nur für die Hauptseite')
  await expect(page.locator('html')).toHaveAttribute('data-look', '')
  await site('Zweite').click()
  await expect(page.locator('html')).toHaveAttribute('data-look', 'beere')
  await expect(page.getByRole('link', { name: 'Zur Seite' })).toHaveAttribute('href', SITE2)
  await nav(page, 'Tag')
  await expect(task(page, 'Essen')).toContainText('0 von 6 Helferinnen')
  await write('Nur für die zweite')
  await expect(page.getByText('Nur für die Hauptseite')).toHaveCount(0)
  await expect(a.getByRole('region', { name: 'Wichtig' })).toContainText('Nur für die Hauptseite')
  await expect(b.getByRole('region', { name: 'Wichtig' })).toContainText('Nur für die zweite')
  await expect(a.getByText('Nur für die zweite')).toHaveCount(0)
  await expect(b.getByText('Nur für die Hauptseite')).toHaveCount(0)

  await page.getByRole('button', { name: 'Bearbeiten' }).click()
  await page.getByLabel('Text').fill('Geändert')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(b.getByRole('region', { name: 'Wichtig' })).toContainText('Geändert')
  await page.getByRole('button', { name: 'Löschen' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click()
  await expect(b.getByRole('region', { name: 'Wichtig' })).toHaveCount(0)

  await nav(page, 'Feedback')
  await expect(page.getByText('Zettel Hauptseite')).toHaveCount(0)
  await page.getByRole('button', { name: 'Löschen: Zettel Zweite' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click()
  await expect(page.getByText('Hier hängt noch kein Zettel.')).toBeVisible()
  await site('Hauptseite').click()
  await expect(page.getByText('Zettel Hauptseite', { exact: true })).toBeVisible()

  // Neue Aufgabe nur auf der zweiten Seite
  await site('Zweite').click()
  await nav(page, 'Aufgaben')
  await page.getByRole('button', { name: 'Neue Aufgabe' }).click()
  await page.getByLabel('Name der Aufgabe').fill('Kinderbetreuung')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(task(b, 'Kinderbetreuung')).toBeVisible()
  await expect(task(a, 'Kinderbetreuung')).toHaveCount(0)
  expect(await all()).toHaveLength(1)
})

test('Neue Gebetszeiten kommen beim Login von selbst in alle Tage, Einträge bleiben', async ({ browser }) => {
  await seed([shift('essen', { title: 'Essen', seats: 6, people: { a_1: { name: 'Hanna W.', at: new Date() } } }, 1)])
  await raw(async (db) => {
    await setDoc(doc(db, HAUPT, 'config/app'), { calendar: 'alt' }, { merge: true })
    await setDoc(doc(db, HAUPT, 'tasks/essen'), { title: 'Essen', note: '', seats: 6, order: 0, start: { kind: 'prayer', prayer: 'maghrib', offset: 0 }, end: { kind: 'none' }, opens: { kind: 'prayer', prayer: 'fajr', offset: 0 }, closes: { kind: 'prayer', prayer: 'asr', offset: 0 } })
  })
  await account()
  const page = await (await browser.newContext()).newPage()
  await page.goto('/leitung')
  await login(page)
  await expect(page.getByRole('navigation', { name: 'Bereiche' })).toBeVisible({ timeout: 20000 })
  const s = await readShift(`${addDays(today(), 1)}_essen`)
  expect(s.startAt.toMillis()).toBe(prayerTimes(addDays(today(), 1), DEFAULT_PRAYER).maghrib.getTime())
  expect(s.people.a_1.name).toBe('Hanna W.')
})

test('Einrichten legt 180 Tagespläne an, erneutes Erzeugen und Verschieben löscht keine Einträge', async ({ browser }) => {
  test.setTimeout(60000)
  const page = await office(browser)
  expect(await all()).toHaveLength(180)
  await openToday('essen')
  const h = await helper(browser, 'Amina K')
  await task(h, 'Essen').getByRole('button', { name: 'eintragen' }).click()
  await h.getByRole('button', { name: 'Nächste 3 Tage' }).click()
  await expect(h.getByText(/Dein Platz bei Essen ist fest/)).toBeVisible()

  await nav(page, 'Mehr')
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
  const h = await helper(browser, 'Amina K')
  await expect(h.getByRole('heading', { name: 'Bald geht es los' })).toBeVisible()
  await nav(page, 'Mehr')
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
  const h = await helper(browser, 'Yusuf B')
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

test('Tag: Person eintragen, Aufgabe absagen, Text für WhatsApp', async ({ browser }) => {
  const page = await office(browser)
  const h = await helper(browser, 'Amina K')
  await page.getByRole('button', { name: 'Person eintragen bei Video' }).click()
  await page.getByRole('dialog').getByLabel('Name').fill('Jürgen özil')
  await page.getByRole('dialog').getByRole('button', { name: 'Eintragen' }).click()
  await expect(task(h, 'Video')).toContainText('Jürgen Ö.')
  // Vor Asr "Voll", danach "Geschlossen, voll"
  await expect(task(h, 'Video')).toContainText(/Voll|Geschlossen, voll/)

  await page.getByRole('button', { name: 'Tag ändern bei Aufpasser' }).click()
  await page.getByLabel('Fällt an diesem Tag aus').check()
  await page.getByRole('button', { name: 'Für diesen Tag speichern' }).click()
  await expect(task(h, 'Aufpasser')).toContainText('Fällt aus')

  await page.getByRole('button', { name: 'Tagesplan für WhatsApp' }).click()
  await page.getByRole('button', { name: 'Text kopieren' }).click()
  await expect(page.getByText('Kopiert')).toBeVisible()
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toContain('Jürgen Ö.')
  await page.getByRole('button', { name: 'Schließen', exact: true }).click()

  await page.getByRole('button', { name: 'Jürgen Ö. bei Video austragen' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Austragen' }).click()
  await expect(task(h, 'Video')).toContainText('0 von 1 Helfern')

  await page.getByRole('heading', { name: 'Wo fehlt noch jemand?' }).click()
  await expect(page.getByText(/Es fehlen noch \d+ Leute/)).toBeVisible()
})

test('Mehr: Export, Sicherung einspielen, Namen löschen, Passwort ändern', async ({ browser }) => {
  test.setTimeout(60000)
  const page = await office(browser)
  const past = shift('essen', { title: 'Essen', seats: 6, people: { a_1: { name: 'Hanna W.', at: new Date() } } }, -3)
  await raw((db) => setDoc(doc(db, HAUPT, 'shifts', past.id), past.data))
  await raw((db) => setDoc(doc(db, HAUPT, 'shifts', `${today()}_essen`), { people: { a_2: { name: '=Bilal S.', at: new Date() } } }, { merge: true }))
  await nav(page, 'Mehr')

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

  // Neues Passwort: das alte gilt nicht mehr
  await page.getByRole('button', { name: 'Passwort ändern' }).click()
  await page.getByLabel('Altes Passwort').fill(PASS)
  await page.getByLabel('Neues Passwort').fill('zu-kurz')
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('mindestens 12 Zeichen')
  await page.getByLabel('Neues Passwort').fill('dattel laterne minze olive')
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(page.getByText('Das neue Passwort gilt ab sofort')).toBeVisible()
  await page.getByRole('button', { name: 'Abmelden' }).click()
  await login(page)
  await expect(page.getByRole('alert')).toContainText('Das Passwort stimmt nicht.')
  await login(page, 'dattel laterne minze olive')
  await expect(page.getByRole('navigation', { name: 'Bereiche' })).toBeVisible()
})

test('Alle Bereiche passen auf den Bildschirm, keine Fehler in der Konsole', async ({ browser }, info) => {
  const page = await office(browser)
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  for (const t of ['Tag', 'Wichtig', 'Feedback', 'Aufgaben', 'Mehr']) {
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

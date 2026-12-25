import { expect, test } from '@playwright/test'
import { CODE, enter, helper, min, patch, people, readShift, seed, shift, task, today } from './seed'

const week = (id: string, extra = {}) => Array.from({ length: 8 }, (_, d) => shift(id, extra, d))

test('Ohne Code keine Namen, falscher Code wird abgelehnt, das Gerät merkt sich den Helfer', async ({ page }) => {
  await seed([shift('Essen', { seats: 6, people: people('Bilal S.') })])
  await page.goto('/')
  await expect(page.getByLabel('Vorname')).toBeVisible()
  await enter(page, 'Amina', 'k', 'falscher-code')
  await expect(page.getByRole('alert')).toContainText('Dieser Code stimmt nicht')
  await expect(page.getByText('Bilal S.')).toHaveCount(0)
  await enter(page, 'Amina', 'k', 'Dattel Laterne 482')
  await expect(page.getByText('Bilal S.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Bilal S.')).toBeVisible()
  await expect(page.getByText('Dein Name im Plan: Amina K.')).toBeVisible()
})

test('Ein Tipp trägt ein, dann die nächsten 3 Tage, danach einzeln austragen', async ({ browser }) => {
  await seed([...week('Parken')])
  const p = await helper(browser, 'Yusuf', 'B')
  await task(p, 'Parken').getByRole('button', { name: 'eintragen' }).click()
  const dialog = p.getByRole('dialog', { name: 'Du bist eingetragen' })
  await dialog.getByRole('button', { name: 'Nächste 3 Tage' }).click()
  await expect(p.getByText(/Dein Platz bei Parken ist fest/)).toBeVisible()
  await p.getByRole('link', { name: 'Meine Einsätze' }).click()
  await expect(task(p, 'Parken')).toHaveCount(4)
  await expect(task(p, 'Parken').nth(1)).toContainText('Du bist eingetragen')
  await task(p, 'Parken').nth(1).getByRole('button', { name: 'austragen' }).click()
  await p.getByRole('dialog', { name: 'Bei Parken austragen?' }).getByRole('button', { name: 'Austragen' }).click()
  await expect(task(p, 'Parken')).toHaveCount(3)
})

test('Die ganze Woche: volle Tage werden übersprungen', async ({ browser }) => {
  const days = week('Video', { seats: 1 })
  days[2] = shift('Video', { seats: 1, people: people('Omar T.') }, 2)
  await seed(days)
  const p = await helper(browser, 'Ali', 'R')
  await task(p, 'Video').getByRole('button', { name: 'eintragen' }).click()
  await expect(p.getByText('Schon voll:')).toBeVisible()
  await p.getByRole('button', { name: 'Nächste 7 Tage' }).click()
  await p.getByRole('link', { name: 'Meine Einsätze' }).click()
  await expect(task(p, 'Video')).toHaveCount(7)
  expect(Object.keys((await readShift(days[2]!.id)).people)).toHaveLength(1)
})

test('Zwei Browser greifen gleichzeitig nach dem letzten Platz: genau einer bekommt ihn', async ({ browser }) => {
  for (let round = 0; round < 3; round++) {
    const s = shift('Video', { seats: 2, people: people('Omar T.') })
    await seed([s])
    const [a, b] = await Promise.all([helper(browser, 'Amina', 'K'), helper(browser, 'Zaid', 'M')])
    // Ist einer schneller, verschwindet beim anderen der Knopf. Auch dann darf nur einer drin sein.
    const click = (p: typeof a) => task(p, 'Video').getByRole('button', { name: 'eintragen' }).click({ timeout: 3000 }).then(() => true, () => false)
    const [hitA, hitB] = await Promise.all([click(a), click(b)])
    const won = (p: typeof a) => p.getByRole('dialog', { name: 'Du bist eingetragen' })
    await expect.poll(async () => (await won(a).count()) + (await won(b).count())).toBe(1)
    const aWon = (await won(a).count()) === 1
    const loser = aWon ? b : a
    if (aWon ? hitB : hitA) await expect(loser.getByText('Alle Plätze sind belegt.')).toBeVisible()
    await expect(task(loser, 'Video')).toContainText('Voll besetzt')
    expect(Object.keys((await readShift(s.id)).people)).toHaveLength(2)
    await Promise.all([a.context().close(), b.context().close()])
  }
})

test('Änderungen erscheinen live, fremde Einträge lassen sich nicht austragen', async ({ browser }) => {
  await seed([shift('Essen', { seats: 6 })])
  const [a, b] = await Promise.all([helper(browser, 'Amina', 'K'), helper(browser, 'Zaid', 'M')])
  await task(a, 'Essen').getByRole('button', { name: 'eintragen' }).click()
  await expect(task(b, 'Essen').getByText('Amina K.')).toBeVisible()
  await expect(task(b, 'Essen').getByText('1 von 6 besetzt')).toBeVisible()
  await expect(task(b, 'Essen').getByRole('button', { name: 'austragen' })).toHaveCount(0)
  await a.getByRole('button', { name: /Nur heute|Schließen/ }).click()
  await task(a, 'Essen').getByRole('button', { name: 'austragen' }).click()
  await a.getByRole('dialog').getByRole('button', { name: 'Austragen' }).click()
  await expect(task(b, 'Essen').getByText('Amina K.')).toHaveCount(0)
})

test('Alle Zustände stehen als Text da', async ({ browser }) => {
  await seed([
    shift('Offen', { order: 1, seats: 3, people: people('Bilal S.') }),
    shift('Voll', { order: 2, seats: 1, people: people('Bilal S.') }),
    shift('Zu', { order: 3, closesAt: min(-5) }),
    shift('Vorbei', { order: 4, closesAt: min(-100), startAt: min(-60), endAt: min(-1) }),
    shift('Später', { order: 5, opensAt: min(60) }),
    shift('Abgesagt', { order: 6, cancelled: true }),
    shift('Ordner', { order: 7, seats: 8, hasLeads: true, chief: 'Ali R.', note: 'Einteilung vor Ort' }),
    shift('<img src=x onerror=alert(1)>', { order: 8 }),
  ])
  const p = await helper(browser, 'Amina', 'K')
  await expect(task(p, 'Offen')).toContainText('Noch 2 Plätze frei')
  await expect(task(p, 'Offen')).toContainText('Uhrzeit folgt')
  await expect(task(p, 'Offen')).toContainText(/Schließt um \d\d:\d\d Uhr, noch/)
  await expect(task(p, 'Voll')).toContainText('Voll besetzt')
  await expect(task(p, 'Zu')).toContainText('Geschlossen, 2 fehlen')
  await expect(task(p, 'Vorbei')).toContainText('Vorbei')
  // Ab 23 Uhr liegt die Öffnung am nächsten Tag, dann steht das Datum dabei.
  await expect(task(p, 'Später')).toContainText(/öffnet (am .+ )?um \d\d:\d\d Uhr/)
  await expect(task(p, 'Abgesagt')).toContainText('Fällt')
  await expect(task(p, 'Ordner')).toContainText('Ali R.')
  await expect(p.getByText('<img src=x onerror=alert(1)>')).toBeVisible()
  await expect(p.getByRole('button', { name: /: eintragen/ })).toHaveCount(3)

  await p.context().setOffline(true)
  await expect(p.getByText('Du bist offline.')).toBeVisible()
  await expect(task(p, 'Offen').getByRole('button', { name: 'eintragen' })).toBeDisabled()
  await p.context().setOffline(false)
  await expect(task(p, 'Offen').getByRole('button', { name: 'eintragen' })).toBeEnabled()

  await patch(shift('Offen').id, { closesAt: min(-1) })
  await expect(task(p, 'Offen')).toContainText('Geschlossen')
})

test('Schließt alles zur selben Zeit, steht die Zeit einmal im Kopf', async ({ browser }) => {
  const closesAt = min(200)
  await seed([shift('Essen', { closesAt, people: people('Bilal S.') }), shift('Parken', { closesAt, order: 2 })])
  const p = await helper(browser, 'Amina', 'K')
  await expect(p.getByRole('banner')).toContainText(/Eintragen geht noch3 Std\..*bis (Asr, )?\d\d:\d\d/)
  await expect(p.getByRole('banner')).toContainText('Heute fehlen noch 3 Helfer.')
  await expect(p.getByText(/Schließt um/)).toHaveCount(0)
  await patch(shift('Parken').id, { closesAt: min(60) })
  await expect(task(p, 'Parken')).toContainText(/Schließt um/)
  await expect(task(p, 'Essen')).toContainText(/Schließt um/)
})

test('Überschneidung: erst warnen, dann eintragen', async ({ browser }) => {
  await seed([
    shift('Essen', { order: 1, startAt: min(200), endAt: min(300) }),
    shift('Parken', { order: 2, startAt: min(250), endAt: min(320) }),
  ])
  const p = await helper(browser, 'Amina', 'K')
  await task(p, 'Essen').getByRole('button', { name: 'eintragen' }).click()
  await p.getByRole('button', { name: /Nur heute|Schließen/ }).click()
  await task(p, 'Parken').getByRole('button', { name: 'eintragen' }).click()
  await expect(p.getByRole('dialog', { name: 'Zur gleichen Zeit eingetragen' })).toBeVisible()
  await p.getByRole('button', { name: 'Trotzdem eintragen' }).click()
  await expect(p.getByRole('dialog', { name: 'Du bist eingetragen' })).toBeVisible()
})

test('Neuer Vereinscode sperrt alte Geräte, bis sie ihn eingeben', async ({ browser }) => {
  await seed([shift('Essen')])
  const p = await helper(browser, 'Amina', 'K')
  const { raw, setDoc, doc } = await import('./seed')
  await raw((db) => setDoc(doc(db, 'secrets/access'), { code: 'neuer-code-2027' }))
  await p.reload()
  await expect(p.getByText('Der Vereinscode ist neu.')).toBeVisible()
  await enter(p, 'Amina', 'K', 'neuer-code-2027')
  await expect(task(p, 'Essen')).toBeVisible()
})

test('Nichts ragt über den Rand, keine Fehler in der Konsole, CSP hält', async ({ browser }, info) => {
  await seed([
    ...week('Parken', { order: 1 }),
    ...week('Ordner', { order: 2, seats: 8, hasLeads: true, note: 'Einteilung vor Ort', people: people('Abdurrahman-Mohammed K.', 'Bilal S.', 'Omar T.') }),
    ...week('Staubsaugen', { order: 3, people: people('Maryam L.', 'Hanna W.') }),
  ])
  const errors: string[] = []
  const page = await (await browser.newContext(info.project.use)).newPage()
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await enter(page, 'Amina', 'K', CODE)
  await expect(task(page, 'Ordner')).toBeVisible()
  for (const hash of ['#heute', '#woche', '#meine']) {
    await page.goto(`/${hash}`)
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  }
  expect(errors).toEqual([])
  expect(today()).toMatch(/^\d{4}-/)
})

test('Bleibt hell, auch wenn das Handy im Dunkelmodus ist', async ({ browser }) => {
  await seed([shift('Parken')])
  const p = await helper(browser, 'Amina', 'K', { colorScheme: 'dark' })
  await expect(p.locator('body')).toHaveCSS('background-color', 'rgb(251, 250, 244)')
  await expect(p.locator('html')).toHaveCSS('color-scheme', /light/)
  await p.getByRole('button', { name: 'Einstellungen' }).click()
  await expect(p.getByRole('dialog').getByLabel('Vorname')).toBeVisible()
  await expect(p.getByRole('dialog').getByRole('radio')).toHaveCount(0)
})

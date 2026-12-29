import { expect, test } from '@playwright/test'
import { HAUPT, SITE2, ZWEI, doc, enter, helper, min, patch, people, raw, readShift, seed, setDoc, shift, task, today } from './seed'

const week = (id: string, extra = {}) => Array.from({ length: 8 }, (_, d) => shift(id, extra, d))

test('Nur der Name, dann sofort die Aufgaben. Das Gerät merkt sich ihn, ändern geht mit einem Link', async ({ page }) => {
  await seed([shift('Essen', { seats: 6, people: people('Bilal S.') })])
  await page.goto('/')
  await expect(page.getByRole('textbox')).toHaveCount(1)
  await expect(page.getByText(/code/i)).toHaveCount(0)
  await enter(page, '123')
  await expect(page.getByRole('alert')).toContainText('nur mit Buchstaben')
  await page.getByLabel('Dein Name').fill('amina khalil')
  await expect(page.getByText('Im Plan steht: Amina K.')).toBeVisible()
  await page.getByRole('button', { name: 'Zu den Aufgaben' }).click()
  await expect(page.getByText('Bilal S.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Bilal S.')).toBeVisible()
  await expect(page.getByRole('banner')).toContainText('Amina K.')
  await page.getByRole('button', { name: 'Name ändern' }).click()
  await page.getByLabel('Dein Name').fill('Amina')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByRole('banner')).not.toContainText('Amina K.')
  await task(page, 'Essen').getByRole('button', { name: 'eintragen' }).click()
  await expect(task(page, 'Essen')).toContainText('Amina (du)')
})

test('Ein Tipp trägt ein, dann die nächsten 3 Tage, danach einzeln austragen', async ({ browser }) => {
  await seed([...week('Parken')])
  const p = await helper(browser, 'Yusuf B')
  await task(p, 'Parken').getByRole('button', { name: 'eintragen' }).click()
  const dialog = p.getByRole('dialog', { name: 'Du bist eingetragen' })
  await dialog.getByRole('button', { name: 'Nächste 3 Tage' }).click()
  await expect(p.getByText(/Dein Platz bei Parken ist fest/)).toBeVisible()
  await p.getByRole('link', { name: 'Meine' }).click()
  await expect(task(p, 'Parken')).toHaveCount(4)
  await expect(task(p, 'Parken').nth(1)).toContainText('Yusuf B. (du)')
  await task(p, 'Parken').nth(1).getByRole('button', { name: 'austragen' }).click()
  await expect(task(p, 'Parken')).toHaveCount(3)
  // Vertippt: zurückholen geht auch für einen künftigen Tag, der noch nicht offen ist
  await p.getByRole('button', { name: 'Rückgängig' }).click()
  await expect(task(p, 'Parken')).toHaveCount(4)
})

test('Die ganze Woche: volle Tage werden übersprungen', async ({ browser }) => {
  const days = week('Video', { seats: 1 })
  days[2] = shift('Video', { seats: 1, people: people('Omar T.') }, 2)
  await seed(days)
  const p = await helper(browser, 'Ali R')
  await task(p, 'Video').getByRole('button', { name: 'eintragen' }).click()
  await expect(p.getByText('Schon voll:')).toBeVisible()
  await p.getByRole('button', { name: 'Nächste 7 Tage' }).click()
  await p.getByRole('link', { name: 'Meine' }).click()
  await expect(task(p, 'Video')).toHaveCount(7)
  expect(Object.keys((await readShift(days[2]!.id)).people)).toHaveLength(1)
})

test('Zwei Browser greifen gleichzeitig nach dem letzten Platz: genau einer bekommt ihn', async ({ browser }) => {
  for (let round = 0; round < 3; round++) {
    const s = shift('Video', { seats: 2, people: people('Omar T.') })
    await seed([s])
    const [a, b] = await Promise.all([helper(browser, 'Amina K'), helper(browser, 'Zaid M')])
    // Ist einer schneller, verschwindet beim anderen der Knopf. Auch dann darf nur einer drin sein.
    const click = (p: typeof a) => task(p, 'Video').getByRole('button', { name: 'eintragen' }).click({ timeout: 3000 }).then(() => true, () => false)
    const [hitA, hitB] = await Promise.all([click(a), click(b)])
    const won = (p: typeof a) => p.getByRole('dialog', { name: 'Du bist eingetragen' })
    await expect.poll(async () => (await won(a).count()) + (await won(b).count())).toBe(1)
    const aWon = (await won(a).count()) === 1
    const loser = aWon ? b : a
    if (aWon ? hitB : hitA) await expect(loser.getByText('Alle Plätze sind belegt.')).toBeVisible()
    await expect(task(loser, 'Video')).toContainText('Voll')
    expect(Object.keys((await readShift(s.id)).people)).toHaveLength(2)
    await Promise.all([a.context().close(), b.context().close()])
  }
})

test('Änderungen erscheinen live, fremde Einträge lassen sich nicht austragen', async ({ browser }) => {
  await seed([shift('Essen', { seats: 6 })])
  const [a, b] = await Promise.all([helper(browser, 'Amina K'), helper(browser, 'Zaid M')])
  await task(a, 'Essen').getByRole('button', { name: 'eintragen' }).click()
  await expect(task(b, 'Essen').getByText('Amina K.')).toBeVisible()
  await expect(task(b, 'Essen').getByText('1 von 6 Helfern')).toBeVisible()
  await expect(task(b, 'Essen').getByRole('button', { name: 'austragen' })).toHaveCount(0)
  await a.getByRole('button', { name: /Nur heute|Schließen/ }).click()
  await task(a, 'Essen').getByRole('button', { name: 'austragen' }).click()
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
    shift('Ordner', { order: 7, seats: 10, note: 'Einteilung vor Ort', people: people('A A.', 'B B.', 'C C.', 'D D.', 'E E.', 'F F.', 'G G.', 'H H.') }),
    shift('<img src=x onerror=alert(1)>', { order: 8 }),
  ])
  const p = await helper(browser, 'Amina K')
  await expect(task(p, 'Offen')).toContainText('2 fehlen')
  await expect(task(p, 'Offen')).toContainText('Uhrzeit folgt')
  await expect(task(p, 'Offen')).toContainText(/Eintragen geht bis \d\d:\d\d Uhr/)
  await expect(task(p, 'Voll')).toContainText('Voll')
  await expect(task(p, 'Zu')).toContainText(/0 von 2 Helfern.*Geschlossen/)
  await expect(task(p, 'Vorbei')).toContainText('Vorbei')
  // Ab 23 Uhr liegt die Öffnung am nächsten Tag, dann steht der Tag dabei.
  await expect(task(p, 'Später')).toContainText(/2 frei.*Eintragen geht ab (.+, )?\d\d:\d\d Uhr/)
  await expect(task(p, 'Abgesagt')).toContainText('Fällt')
  await expect(task(p, 'Ordner')).toContainText('8 von 10 Helfern')
  // Viele Namen: drei sofort, der Rest auf Tippen
  await expect(task(p, 'Ordner').getByText('C C.')).toBeVisible()
  await expect(task(p, 'Ordner').getByText('H H.')).toBeHidden()
  await task(p, 'Ordner').getByText('5 weitere Namen zeigen').click()
  await expect(task(p, 'Ordner').getByText('H H.')).toBeVisible()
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
  const p = await helper(browser, 'Amina K')
  await expect(p.getByRole('banner')).toContainText(/Eintragenbis (Asr, )?\d\d:\d\d Uhr/)
  await expect(p.getByRole('banner')).toContainText('Heute fehlen noch 3 Leute.')
  await expect(p.getByText(/Eintragen geht bis/)).toHaveCount(0)
  await patch(shift('Parken').id, { closesAt: min(60) })
  await expect(task(p, 'Parken')).toContainText(/Eintragen geht bis/)
  await expect(task(p, 'Essen')).toContainText(/Eintragen geht bis/)
})

test('Überschneidung: erst warnen, dann eintragen', async ({ browser }) => {
  await seed([
    shift('Essen', { order: 1, startAt: min(200), endAt: min(300) }),
    shift('Parken', { order: 2, startAt: min(250), endAt: min(320) }),
  ])
  const p = await helper(browser, 'Amina K')
  await task(p, 'Essen').getByRole('button', { name: 'eintragen' }).click()
  await p.getByRole('button', { name: /Nur heute|Schließen/ }).click()
  await task(p, 'Parken').getByRole('button', { name: 'eintragen' }).click()
  await expect(p.getByRole('dialog', { name: 'Zur gleichen Zeit eingetragen' })).toBeVisible()
  await p.getByRole('button', { name: 'Trotzdem eintragen' }).click()
  await expect(p.getByRole('dialog', { name: 'Du bist eingetragen' })).toBeVisible()
})

test('Wichtig steht ganz oben und nur, wenn es eine Mitteilung gibt', async ({ browser }) => {
  await seed([shift('Essen')])
  const p = await helper(browser, 'Amina K')
  await expect(task(p, 'Essen')).toBeVisible()
  await expect(p.getByRole('heading', { name: 'Wichtig' })).toHaveCount(0)
  await raw((db) => setDoc(doc(db, HAUPT, 'messages/m1'), { text: 'Heute Eingang hinten <b>benutzen</b>', at: new Date() }))
  const box = p.getByRole('region', { name: 'Wichtig' })
  await expect(box).toContainText('<b>benutzen</b>')
  expect((await box.boundingBox())!.y).toBeLessThan((await task(p, 'Essen').boundingBox())!.y)
})

test('Feedback: anonym anheften, neueste zuerst, höchstens 100 Zeichen, nicht zweimal hintereinander', async ({ browser }) => {
  await seed([shift('Essen')])
  await raw((db) => setDoc(doc(db, HAUPT, 'feedback/alt'), { text: 'Älterer Zettel', at: new Date(Date.now() - 86400000) }))
  const p = await helper(browser, 'Amina K')
  const tabs = p.getByRole('navigation', { name: 'Ansicht' }).getByRole('link')
  await expect(tabs.last()).toHaveText('Feedback')
  await tabs.last().click()
  await p.getByLabel('Was läuft gut').fill('x'.repeat(150))
  await expect(p.getByLabel('Was läuft gut')).toHaveValue('x'.repeat(100))
  await p.getByLabel('Was läuft gut').fill('Bitte mehr Datteln')
  await p.getByRole('button', { name: 'Zettel anheften' }).click()
  await expect(p.getByText('Danke, dein Zettel hängt.')).toBeVisible()
  await expect(p.getByRole('list', { name: 'Zettel' }).getByRole('listitem').first()).toContainText('Bitte mehr Datteln')
  // In der Datenbank steht kein Name und keine Kennung, die zu Amina führt
  const { collection, getDocs } = await import('firebase/firestore')
  const [notes, members, brakes] = await raw((db) => Promise.all(['feedback', 'members', 'brakes'].map(async (c) => (await getDocs(collection(db, HAUPT, c))).docs)))
  expect(notes!.map((d: any) => Object.keys(d.data()).sort().join())).toEqual(['at,text', 'at,text'])
  expect(brakes).toHaveLength(1)
  expect(members!.map((d: any) => d.id)).not.toContain(brakes![0]!.id)
  // Neu laden hebt die Bremse nicht auf
  await p.reload()
  await p.getByLabel('Was läuft gut').fill('Spam')
  await p.getByRole('button', { name: 'Zettel anheften' }).click()
  await expect(p.getByText('In 10 Minuten geht der nächste Zettel.')).toBeVisible()
})

test('Zwei Webseiten: keine sieht etwas von der anderen', async ({ browser, request }) => {
  await seed([shift('Essen', { people: people('Bilal S.') })])
  const other = shift('Essen', { people: people('Zaynab A.') })
  await raw(async (db) => {
    await setDoc(doc(db, ZWEI, 'config/app'), { seasonStart: today(), seasonEnd: today(), prayer: { adjust: {} } })
    await setDoc(doc(db, ZWEI, 'shifts', other.id), other.data)
    await setDoc(doc(db, ZWEI, 'feedback/f'), { text: 'Nur bei uns', at: new Date() })
  })
  const [a, b] = await Promise.all([helper(browser, 'Omar T'), helper(browser, 'Maryam L', {}, SITE2)])
  await expect(b.getByRole('banner')).toContainText('Zweite Seite')
  await expect(b).toHaveTitle('Helferplan | Zweite Seite')
  await expect(task(b, 'Essen')).toContainText('1 von 2 Helferinnen')
  // Eigene Farbe, auf der Hauptseite bleibt alles petrol
  await expect(task(b, 'Essen').getByRole('button', { name: 'eintragen' })).toHaveCSS('background-color', 'rgb(160, 44, 100)')
  await expect(task(a, 'Essen').getByRole('button', { name: 'eintragen' })).toHaveCSS('background-color', 'rgb(15, 114, 109)')
  await expect(b.getByText('Zaynab A.')).toBeVisible()
  await expect(a.getByText('Bilal S.')).toBeVisible()
  await task(b, 'Essen').getByRole('button', { name: 'eintragen' }).click()
  await expect(task(b, 'Essen')).toContainText('Maryam L. (du)')
  await a.goto('/#feedback')
  await expect(a.getByText('Hier hängt noch kein Zettel.')).toBeVisible()
  for (const name of ['Zaynab', 'Maryam', 'Nur bei uns']) await expect(a.getByText(name)).toHaveCount(0)
  await expect(b.getByText('Bilal S.')).toHaveCount(0)
  // Nichts, was die Hauptseite ausliefert, verrät die andere Seite
  const html = await (await request.get('/')).text()
  const config = await (await request.get('/firebase-config.json')).text()
  const code = await Promise.all([...html.matchAll(/assets\/[^"]+/g)].map(async (m) => (await request.get(`/${m[0]}`)).text()))
  for (const t of [html, config, ...code]) expect(t).not.toMatch(/x7k2m9q4w8e1r5t3|Zweite Seite/)
})

test('Nichts ragt über den Rand, keine Fehler in der Konsole, CSP hält', async ({ browser }, info) => {
  await seed([
    ...week('Parken', { order: 1 }),
    ...week('Ordner', { order: 2, seats: 10, note: 'Einteilung vor Ort', people: people('Abdurrahman-Mohammed K.', 'Bilal S.', 'Omar T.') }),
    ...week('Staubsaugen', { order: 3, people: people('Maryam L.', 'Hanna W.') }),
  ])
  const errors: string[] = []
  const page = await (await browser.newContext(info.project.use)).newPage()
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await enter(page, 'Amina K')
  await expect(task(page, 'Ordner')).toBeVisible()
  for (const hash of ['#heute', '#woche', '#meine', '#feedback']) {
    await page.goto(`/${hash}`)
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  }
  expect(errors).toEqual([])
  expect(today()).toMatch(/^\d{4}-/)
})

test('Bleibt hell, auch wenn das Handy im Dunkelmodus ist', async ({ browser }) => {
  await seed([shift('Parken')])
  const p = await helper(browser, 'Amina K', { colorScheme: 'dark' })
  await expect(p.locator('body')).toHaveCSS('background-color', 'rgb(251, 250, 244)')
  await expect(p.locator('html')).toHaveCSS('color-scheme', /light/)
})

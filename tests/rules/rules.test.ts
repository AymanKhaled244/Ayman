import { readFileSync } from 'node:fs'
import { type RulesTestEnvironment, assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import {
  FieldPath, type Firestore, Timestamp, collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, runTransaction,
  serverTimestamp, setDoc, setLogLevel, updateDoc, where, writeBatch,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { addDays, berlin, dateKey } from '../../src/lib/time'

const CODE = 'dattel-laterne-482'
const ADMIN = 'orga@example.org'
const H = 3600_000
const NOW = Date.now()
const TODAY = dateKey(new Date(NOW))
const ts = (ms: number) => Timestamp.fromMillis(ms)

let env: RulesTestEnvironment

beforeAll(async () => {
  setLogLevel('silent')
  env = await initializeTestEnvironment({
    projectId: 'demo-helferplan',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  })
})
afterAll(() => env.cleanup())

type Data = Record<string, unknown>
const person = (name: string) => ({ name, at: ts(NOW - H) })

/** Offene Aufgabe am Tag heute + `day`. Spätere Tage sind noch nicht geöffnet. */
function shift(taskId: string, day = 0, over: Data = {}): Data {
  const date = addDays(TODAY, day)
  return {
    date, dayAt: Timestamp.fromDate(berlin(date, '12:00')), taskId, title: 'Parken', note: '', seats: 2, order: 1,
    hasLeads: false, chief: null, deputy: null, startAt: null, endAt: null,
    opensAt: ts(NOW + day * 24 * H - H), closesAt: ts(NOW + day * 24 * H + H),
    cancelled: false, custom: false, leadsCustom: false, people: {}, ...over,
  }
}
const id = (taskId: string, day = 0) => `${addDays(TODAY, day)}_${taskId}`
const put = (taskId: string, day = 0, over: Data = {}) =>
  seed((db) => setDoc(doc(db, 'shifts', id(taskId, day)), shift(taskId, day, over)))

const seed = (fn: (db: Firestore) => Promise<unknown>) =>
  env.withSecurityRulesDisabled(async (c) => { await fn(c.firestore() as unknown as Firestore) })
const raw = async (path: string): Promise<any> => {
  let out: unknown
  await seed(async (db) => { out = (await getDoc(doc(db, path))).data() })
  return out
}

const as = (uid: string, token: Data = { firebase: { sign_in_provider: 'anonymous' } }) =>
  env.authenticatedContext(uid, token).firestore() as unknown as Firestore
const admin = () => as('admin-uid', { email: ADMIN })
const nobody = () => env.unauthenticatedContext().firestore() as unknown as Firestore
const amina = () => as('amina')
const bilal = () => as('bilal')

const member = (name: string, code = CODE): Data => ({ code, name, consent: true, at: serverTimestamp() })
const join = (db: Firestore, uid: string, shiftId: string, name: string, extra: Data = {}) =>
  updateDoc(doc(db, 'shifts', shiftId), new FieldPath('people', uid), { name, at: serverTimestamp(), ...extra })
const leave = (db: Firestore, uid: string, shiftId: string) =>
  updateDoc(doc(db, 'shifts', shiftId), new FieldPath('people', uid), deleteField())

beforeEach(async () => {
  await env.clearFirestore()
  await seed(async (db) => {
    await Promise.all([
      setDoc(doc(db, 'secrets/access'), { code: CODE }),
      setDoc(doc(db, 'admins/admin-uid'), { email: ADMIN, invite: 'x', at: ts(NOW) }),
      setDoc(doc(db, 'config/app'), { seasonStart: TODAY, seasonEnd: addDays(TODAY, 29) }),
      setDoc(doc(db, 'tasks/parken'), { title: 'Parken', note: '', seats: 2 }),
      setDoc(doc(db, 'members/amina'), { ...member('Amina K.'), at: ts(NOW) }),
      setDoc(doc(db, 'members/bilal'), { ...member('Bilal S.'), at: ts(NOW) }),
      setDoc(doc(db, 'shifts', id('parken')), shift('parken')),
    ])
  })
})

describe('Vereinscode', () => {
  it('lässt mit richtigem Code und Namen hinein', async () => {
    const db = as('neu')
    await assertSucceeds(getDoc(doc(db, 'members/neu')))
    await assertSucceeds(setDoc(doc(db, 'members/neu'), member('Neu N.')))
    await assertSucceeds(getDoc(doc(db, 'shifts', id('parken'))))
    await assertSucceeds(getDocs(query(collection(db, 'shifts'), where('date', '>=', TODAY))))
    await assertSucceeds(getDoc(doc(db, 'config/app')))
  })
  it.each([['falsch', 'dattel-laterne-483'], ['leer', ''], ['kein Text', 42], ['Teil', 'dattel']])('weist einen Code ab: %s', (_, code) =>
    assertFails(setDoc(doc(as('neu'), 'members/neu'), { ...member('Neu N.'), code })))
  it('zeigt ohne Code oder Anmeldung nichts', async () => {
    for (const db of [as('neu'), nobody()]) {
      await assertFails(getDoc(doc(db, 'shifts', id('parken'))))
      await assertFails(getDocs(collection(db, 'shifts')))
      await assertFails(getDoc(doc(db, 'config/app')))
    }
  })
  it('gibt den Code an keinen Helfer heraus', async () => {
    for (const db of [amina(), as('neu'), nobody()]) {
      await assertFails(getDoc(doc(db, 'secrets/access')))
      await assertFails(getDocs(collection(db, 'secrets')))
      await assertFails(getDoc(doc(db, 'members/bilal')))
      await assertFails(getDocs(collection(db, 'members')))
      await assertFails(getDocs(query(collection(db, 'members'), where('code', '>=', 'd'))))
    }
  })
  it('lässt Helfer den Code nicht ändern', () => assertFails(setDoc(doc(amina(), 'secrets/access'), { code: 'mein-eigener-code' })))
  it('sperrt alle Geräte, sobald der Admin den Code ändert, bis sie den neuen eingeben', async () => {
    await assertSucceeds(setDoc(doc(admin(), 'secrets/access'), { code: 'neuer-code-2028' }))
    await assertFails(getDoc(doc(amina(), 'shifts', id('parken'))))
    await assertFails(join(amina(), 'amina', id('parken'), 'Amina K.'))
    await assertFails(updateDoc(doc(amina(), 'members/amina'), { name: 'Amina L.', at: serverTimestamp() }))
    await assertSucceeds(setDoc(doc(amina(), 'members/amina'), member('Amina K.', 'neuer-code-2028')))
    await assertSucceeds(getDoc(doc(amina(), 'shifts', id('parken'))))
  })
  it('sperrt alle, wenn noch kein Code gesetzt ist', async () => {
    await seed((db) => deleteDoc(doc(db, 'secrets/access')))
    await assertFails(getDoc(doc(amina(), 'shifts', id('parken'))))
    await assertFails(setDoc(doc(as('neu'), 'members/neu'), { ...member('Neu N.'), code: null }))
  })
})

describe('Namen', () => {
  it.each(['Amina K.', 'Özgür Ş.', 'Jürgen Ä.', 'Anna-Lena M.', "D'Angelo B.", 'محمد ع.', 'مُحَمَّد ع.', 'Abd ar Rahman S.', 'A B.'])('erlaubt %s', (name) =>
    assertSucceeds(setDoc(doc(as('neu'), 'members/neu'), member(name))))
  it.each([
    ['voller Nachname', 'Amina Khalil'], ['ohne Buchstabe', 'Amina'], ['ohne Punkt', 'Amina K'], ['HTML', '<b>A</b> K.'], ['Script', '<script>alert(1)</script> K.'],
    ['zu lang', `${'a'.repeat(31)} K.`], ['leer', ''], ['Ziffern', 'Amina 1.'], ['Telefon', '0176 1.'], ['Zeilenumbruch', 'Amina\nK.'], ['Zeile davor', 'x\nAmina K.'],
    ['Zeile danach', 'Amina K.\n'], ['Formel', '=1+1 K.'],
  ])('verbietet %s', (_, name) => assertFails(setDoc(doc(as('neu'), 'members/neu'), member(name))))
  it('verlangt Einwilligung, Serverzeit und keine weiteren Felder', async () => {
    const ref = doc(as('neu'), 'members/neu')
    await assertFails(setDoc(ref, { ...member('Neu N.'), consent: false }))
    await assertFails(setDoc(ref, { ...member('Neu N.'), at: ts(NOW - H) }))
    await assertFails(setDoc(ref, { ...member('Neu N.'), phone: '0176' }))
    await assertFails(setDoc(ref, { ...member('Neu N.'), name: 42 }))
  })
  it('lässt nur das eigene Profil ändern und löschen', async () => {
    await assertFails(setDoc(doc(amina(), 'members/bilal'), member('Bilal X.')))
    await assertFails(deleteDoc(doc(amina(), 'members/bilal')))
    await assertSucceeds(updateDoc(doc(amina(), 'members/amina'), { name: 'Amina L.', at: serverTimestamp() }))
    await assertSucceeds(deleteDoc(doc(amina(), 'members/amina')))
  })
})

describe('Eintragen', () => {
  it('trägt den eigenen Namen ein und wieder aus', async () => {
    await assertSucceeds(join(amina(), 'amina', id('parken'), 'Amina K.'))
    expect((await raw(`shifts/${id('parken')}`)).people.amina.name).toBe('Amina K.')
    await assertSucceeds(leave(amina(), 'amina', id('parken')))
    expect((await raw(`shifts/${id('parken')}`)).people).toEqual({})
  })
  it('verbietet fremde Namen, fremde Schlüssel und falsche Felder', async () => {
    const s = id('parken')
    await assertFails(join(amina(), 'amina', s, 'Bilal S.'))
    await assertFails(join(amina(), 'bilal', s, 'Bilal S.'))
    await assertFails(join(amina(), 'bilal', s, 'Amina K.'))
    await assertFails(join(amina(), 'a_123', s, 'Amina K.'))
    await assertFails(join(amina(), 'amina', s, 'Amina K.', { role: 'chef' }))
    await assertFails(join(amina(), 'amina', s, 'Amina K.', { at: ts(NOW - 2 * H) }))
    await assertFails(updateDoc(doc(amina(), 'shifts', s), new FieldPath('people', 'amina'), 'Amina K.'))
    await assertFails(updateDoc(doc(amina(), 'shifts', s), new FieldPath('people', 'amina'), { name: 'Amina K.' }))
  })
  it('nimmt in via nichts Fremdes an, auch wenn die Aufgabe offen ist', async () => {
    for (const via of ['x'.repeat(5000), { a: 1 }, ['x'], 42]) await assertFails(join(amina(), 'amina', id('parken'), 'Amina K.', { via }))
  })
  it('lässt niemanden sich selbst und dazu einen Zweiten eintragen', () =>
    assertFails(updateDoc(doc(amina(), 'shifts', id('parken')), {
      'people.amina': { name: 'Amina K.', at: serverTimestamp() }, 'people.x': { name: 'Amina K.', at: serverTimestamp() },
    })))
  it('schützt fremde Einträge', async () => {
    await put('parken', 0, { people: { bilal: person('Bilal S.') } })
    const s = id('parken')
    await assertFails(leave(amina(), 'bilal', s))
    await assertFails(updateDoc(doc(amina(), 'shifts', s), new FieldPath('people', 'bilal', 'name'), 'Amina K.'))
    await assertFails(updateDoc(doc(amina(), 'shifts', s), { people: {} }))
    await assertFails(updateDoc(doc(amina(), 'shifts', s), { people: { amina: { name: 'Amina K.', at: serverTimestamp() } } }))
    await assertSucceeds(leave(bilal(), 'bilal', s))
  })
  it('lässt den eigenen Eintrag nicht nachträglich umschreiben', async () => {
    await put('parken', 0, { people: { amina: person('Amina K.') } })
    await assertFails(join(amina(), 'amina', id('parken'), 'Amina K.'))
    await assertFails(updateDoc(doc(amina(), 'shifts', id('parken')), new FieldPath('people', 'amina', 'name'), 'Chef C.'))
  })
  it('prüft das Zeitfenster mit der Serverzeit', async () => {
    await put('spaeter', 0, { opensAt: ts(NOW + H), closesAt: ts(NOW + 2 * H) })
    await put('zu', 0, { opensAt: ts(NOW - 2 * H), closesAt: ts(NOW - H), people: { amina: person('Amina K.') } })
    await assertFails(join(amina(), 'amina', id('spaeter'), 'Amina K.'))
    await assertFails(join(bilal(), 'bilal', id('zu'), 'Bilal S.'))
    await assertFails(leave(amina(), 'amina', id('zu')))
  })
  it('verbietet volle und abgesagte Aufgaben', async () => {
    await put('voll', 0, { people: { x: person('X Y.'), a_1: person('Z Z.') } })
    await put('aus', 0, { cancelled: true })
    await put('null', 0, { seats: 0 })
    for (const t of ['voll', 'aus', 'null']) await assertFails(join(amina(), 'amina', id(t), 'Amina K.'))
  })
  it('gibt den letzten Platz bei gleichzeitigem Zugriff nur einmal heraus', async () => {
    const crowd = Array.from({ length: 6 }, (_, i) => `gast${i}`)
    await put('video', 0, { seats: 1 })
    await seed((db) => Promise.all(crowd.map((u) => setDoc(doc(db, 'members', u), { ...member('Gast G.'), at: ts(NOW) }))))
    const tries = await Promise.allSettled(crowd.map((u) => {
      const db = as(u)
      const ref = doc(db, 'shifts', id('video'))
      return runTransaction(db, async (tx) => {
        const s = (await tx.get(ref)).data()!
        if (Object.keys(s.people).length >= s.seats) throw new Error('voll')
        tx.update(ref, new FieldPath('people', u), { name: 'Gast G.', at: serverTimestamp() })
      })
    }))
    expect(tries.filter((t) => t.status === 'fulfilled')).toHaveLength(1)
    expect(Object.keys((await raw(`shifts/${id('video')}`)).people)).toHaveLength(1)
  })
  it('überbucht auch ohne Transaktion nicht', async () => {
    await put('video', 0, { seats: 1 })
    const tries = await Promise.allSettled([join(amina(), 'amina', id('video'), 'Amina K.'), join(bilal(), 'bilal', id('video'), 'Bilal S.')])
    expect(tries.filter((t) => t.status === 'fulfilled')).toHaveLength(1)
  })
  it.each<[string, Data]>([
    ['seats', { seats: 50 }], ['closesAt', { closesAt: ts(NOW + 99 * H) }], ['opensAt', { opensAt: ts(0) }], ['chief', { chief: 'Amina K.' }],
    ['deputy', { deputy: 'Amina K.' }], ['title', { title: 'Hallo' }], ['cancelled', { cancelled: true }], ['neues Feld', { x: 1 }],
  ])('verbietet Helfern, %s zu ändern, auch zusammen mit einer Eintragung', async (_, change) => {
    const ref = doc(amina(), 'shifts', id('parken'))
    await assertFails(updateDoc(ref, change))
    await assertFails(updateDoc(ref, { ...change, 'people.amina': { name: 'Amina K.', at: serverTimestamp() } }))
  })
  it('verbietet Helfern, Tage anzulegen oder zu löschen', async () => {
    await assertFails(setDoc(doc(amina(), 'shifts', id('neu')), shift('neu')))
    await assertFails(deleteDoc(doc(amina(), 'shifts', id('parken'))))
  })
})

describe('Für die nächsten Tage übernehmen', () => {
  const mine = { people: { amina: person('Amina K.') } }
  const next = (day: number, via: unknown = id('parken'), task = 'parken') => join(amina(), 'amina', id(task, day), 'Amina K.', { via })

  it('erlaubt dieselbe Aufgabe für 1 bis 7 Tage, wenn heute eingetragen', async () => {
    await put('parken', 0, mine)
    for (const d of [1, 3, 7]) { await put('parken', d); await assertSucceeds(next(d)) }
    await assertSucceeds(leave(amina(), 'amina', id('parken', 3)))
  })
  it('verbietet den 8. Tag', async () => {
    await put('parken', 0, mine)
    await put('parken', 8)
    await assertFails(next(8))
  })
  it('verbietet andere Aufgaben, fehlendes oder unsinniges via', async () => {
    await put('parken', 0, mine)
    await put('essen', 1)
    await put('parken', 1)
    await assertFails(next(1, id('parken'), 'essen'))
    await assertFails(join(amina(), 'amina', id('parken', 1), 'Amina K.'))
    for (const via of ['gibt-es-nicht', '', 42, null, id('parken', 1), '../secrets/access', 'a/b']) await assertFails(next(1, via))
  })
  it('verbietet die Serie ohne eigenen Eintrag heute', async () => {
    await put('parken', 1)
    await assertFails(next(1))
    await put('parken', 0, { people: { bilal: person('Bilal S.') } })
    await assertFails(next(1))
  })
  it('verbietet die Serie, wenn heute geschlossen oder noch nicht offen ist', async () => {
    await put('parken', 1)
    await put('parken', 0, { ...mine, closesAt: ts(NOW - 60_000) })
    await assertFails(next(1))
    await put('parken', 0, { ...mine, opensAt: ts(NOW + 60_000) })
    await assertFails(next(1))
  })
  it('verbietet, sich von einem künftigen Tag weiterzuhangeln', async () => {
    await put('parken', 7, mine)
    await put('parken', 8)
    await assertFails(next(8, id('parken', 7)))
  })
  it('verbietet das auch, wenn der künftige Tag schon früher geöffnet hat', async () => {
    await put('parken', 3, { ...mine, opensAt: ts(NOW - H) })
    await put('parken', 4)
    await put('parken', 10)
    await assertFails(next(4, id('parken', 3)))
    await assertFails(next(10, id('parken', 3)))
  })
  it('achtet auf volle und abgesagte künftige Tage', async () => {
    await put('parken', 0, mine)
    await put('parken', 1, { people: { x: person('X Y.'), y: person('Y Y.') } })
    await put('parken', 2, { cancelled: true })
    await assertFails(next(1))
    await assertFails(next(2))
  })
})

describe('Admin-Rechte', () => {
  const INVITE = 'dattel-laterne-minze-4827'
  const neu = () => as('neu-uid', { email: 'neu@example.org', email_verified: false })
  const invite = (until = NOW + 24 * H, code = INVITE) => seed((db) => setDoc(doc(db, 'invites', code), { until: ts(until) }))
  const entry = (over: Data = {}): Data => ({ email: 'neu@example.org', invite: INVITE, at: serverTimestamp(), ...over })
  const redeem = (db: Firestore, uid = 'neu-uid', data = entry(), remove = true) => {
    const b = writeBatch(db)
    b.set(doc(db, 'admins', uid), data)
    if (remove) b.delete(doc(db, 'invites', INVITE))
    return b.commit()
  }

  it('gibt sich niemand selbst, auch nicht mit der Adresse eines Admins', async () => {
    await invite()
    const attackers: [string, Firestore][] = [
      ['amina', amina()], ['x', nobody()],
      ['m', as('m', { email: 'mallory@example.org', email_verified: true })],
      ['m', as('m', { email: ADMIN, email_verified: true })], ['m', as('m', { email: ADMIN, email_verified: false })],
    ]
    for (const [uid, db] of attackers) {
      for (const key of [uid, 'admin-uid', ADMIN]) {
        await assertFails(setDoc(doc(db, 'admins', key), { email: ADMIN }))
        await assertFails(setDoc(doc(db, 'admins', key), entry({ email: ADMIN, invite: 'geraten-geraten-1234' })))
        await assertFails(deleteDoc(doc(db, 'admins', key)))
      }
      await assertFails(getDocs(collection(db, 'admins')))
      await assertFails(getDocs(collection(db, 'invites')))
      await assertFails(getDoc(doc(db, 'invites', INVITE)))
      await assertFails(setDoc(doc(db, 'invites/meine-eigene-einladung'), { until: ts(NOW + H) }))
      await assertFails(deleteDoc(doc(db, 'invites', INVITE)))
      await assertFails(getDoc(doc(db, 'tasks/parken')))
      await assertFails(setDoc(doc(db, 'tasks/parken'), { title: 'x', note: '', seats: 1 }))
      await assertFails(setDoc(doc(db, 'config/app'), { seasonStart: 'x' }))
      await assertFails(getDoc(doc(db, 'secrets/access')))
    }
  })
  it('gibt es mit gültiger Einladung, ohne bestätigte E-Mail und genau einmal', async () => {
    await invite()
    await assertSucceeds(redeem(neu()))
    await assertSucceeds(getDoc(doc(neu(), 'secrets/access')))
    expect(await raw(`invites/${INVITE}`)).toBeUndefined()
    await assertFails(redeem(as('zwei', { email: 'neu@example.org' }), 'zwei'))
  })
  it('verlangt, dass die Einladung gilt und beim Einlösen verschwindet', async () => {
    await assertFails(redeem(neu()))
    await invite(NOW - H)
    await assertFails(redeem(neu()))
    await invite()
    await assertFails(redeem(neu(), 'neu-uid', entry(), false))
    await assertFails(redeem(neu(), 'fremd'))
    await assertFails(redeem(amina(), 'amina'))
    for (const bad of [{ email: ADMIN }, { invite: `../admins/admin-uid` }, { invite: null }, { invite: 5 }, { at: ts(NOW) }, { extra: 1 }]) {
      await assertFails(redeem(neu(), 'neu-uid', entry(bad)))
    }
    expect(await raw(`invites/${INVITE}`)).toBeDefined()
  })
  it('lässt von zwei gleichzeitigen Einlösungen nur eine durch', async () => {
    await invite()
    const all = await Promise.allSettled(['a1', 'a2', 'a3'].map((u) => redeem(as(u, { email: 'neu@example.org' }), u)))
    expect(all.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  })
  it('kann ein Admin per Einladung weitergeben und entziehen, sich selbst aber nicht aussperren', async () => {
    const link = doc(admin(), 'invites', INVITE)
    await assertFails(setDoc(link, { until: ts(NOW + 30 * 24 * H) }))
    await assertFails(setDoc(doc(admin(), 'invites/kurz'), { until: ts(NOW + H) }))
    await assertFails(setDoc(link, { until: null }))
    await assertSucceeds(setDoc(link, { until: ts(NOW + 7 * 24 * H) }))
    await assertSucceeds(redeem(neu()))
    await assertSucceeds(getDocs(collection(neu(), 'admins')))
    await assertFails(setDoc(doc(admin(), 'admins/direkt'), { email: 'x@example.org' }))
    await assertFails(deleteDoc(doc(admin(), 'admins/admin-uid')))
    await assertSucceeds(deleteDoc(doc(admin(), 'admins/neu-uid')))
    await assertFails(getDocs(collection(neu(), 'admins')))
    await assertFails(redeem(neu()))
  })
  it('kann ein Admin eine offene Einladung zurückziehen', async () => {
    await invite()
    await assertSucceeds(deleteDoc(doc(admin(), 'invites', INVITE)))
    await assertFails(redeem(neu()))
  })
})

describe('Admin', () => {
  it('liest und pflegt alles', async () => {
    const db = admin()
    for (const c of ['shifts', 'tasks', 'members', 'admins']) await assertSucceeds(getDocs(collection(db, c)))
    await assertSucceeds(getDoc(doc(db, 'secrets/access')))
    await assertSucceeds(setDoc(doc(db, 'config/app'), { seasonStart: TODAY }))
    await assertSucceeds(setDoc(doc(db, 'tasks/essen'), { title: 'Essen', note: '', seats: 6 }))
    await assertSucceeds(deleteDoc(doc(db, 'tasks/essen')))
    await assertSucceeds(deleteDoc(doc(db, 'members/amina')))
  })
  it('trägt Personen ein und aus, auch nach Schluss, aber nie über die Plätze hinaus', async () => {
    await put('zu', 0, { closesAt: ts(NOW - H), hasLeads: true, people: { bilal: person('Bilal S.') } })
    const ref = doc(admin(), 'shifts', id('zu'))
    await assertSucceeds(updateDoc(ref, { 'people.a_1': { name: 'Gast G.', at: serverTimestamp() } }))
    await assertFails(updateDoc(ref, { 'people.a_2': { name: 'Gast H.', at: serverTimestamp() } }))
    await assertFails(updateDoc(ref, { seats: 1 }))
    await assertSucceeds(updateDoc(ref, { 'people.bilal': deleteField() }))
    await assertSucceeds(updateDoc(ref, { chief: 'Yusuf A.', deputy: 'Omar B.', leadsCustom: true }))
  })
  it('erzeugt 15 Tage in einem Schwung und lässt vorhandene Einträge stehen', async () => {
    await put('essen', 0, { people: { amina: person('Amina K.') } })
    const db = admin()
    const b = writeBatch(db)
    for (let d = 1; d < 15; d++) b.set(doc(db, 'shifts', id('essen', d)), shift('essen', d))
    const { people: _, ...template } = shift('essen', 0, { title: 'Essen', seats: 6 })
    b.set(doc(db, 'shifts', id('essen')), template, { merge: true })
    await assertSucceeds(b.commit())
    const s = await raw(`shifts/${id('essen')}`)
    expect(s.title).toBe('Essen')
    expect(s.people.amina.name).toBe('Amina K.')
  })
  it('kann keine kaputten Tage oder Aufgaben speichern', async () => {
    const ref = doc(admin(), 'shifts', id('neu'))
    await assertSucceeds(setDoc(ref, shift('neu')))
    for (const over of [{ seats: -1 }, { seats: 61 }, { seats: 1.5 }, { title: '' }, { title: 'x'.repeat(61) }, { closesAt: null }, { people: [] }, { taskId: 'anders' }, { cancelled: null }, { timeText: 5 }, { timeText: 'x'.repeat(41) }] as Data[])
      await assertFails(setDoc(ref, shift('neu', 0, over)))
    await assertFails(setDoc(doc(admin(), 'tasks/x'), { title: '', note: '', seats: 1 }))
  })
  it('setzt nur Codes mit mindestens 12 Zeichen', async () => {
    await assertFails(setDoc(doc(admin(), 'secrets/access'), { code: 'nur-elf-zei' }))
    await assertSucceeds(setDoc(doc(admin(), 'secrets/access'), { code: 'lang-genug-1' }))
  })
})

describe('Alles andere', () => {
  it('bleibt verboten', async () => {
    for (const db of [admin(), amina(), nobody()]) {
      await assertFails(getDoc(doc(db, 'irgendwas/x')))
      await assertFails(setDoc(doc(db, 'irgendwas/x'), { a: 1 }))
      await assertFails(setDoc(doc(db, 'secrets/anderes'), { code: 'lang-genug-1' }))
      await assertFails(setDoc(doc(db, 'shifts', id('parken'), 'unter/x'), { a: 1 }))
    }
  })
})

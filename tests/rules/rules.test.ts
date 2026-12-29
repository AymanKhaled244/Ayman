import { readFileSync } from 'node:fs'
import { type RulesTestEnvironment, assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import {
  FieldPath, type Firestore, Timestamp, collection, collectionGroup, deleteDoc, deleteField, doc, getDoc, getDocs, query, runTransaction,
  serverTimestamp, setDoc, setLogLevel, updateDoc, where, writeBatch,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { addDays, berlin, dateKey } from '../../src/lib/time'

const HAUPT = 'areas/haupt'
const ZWEI = 'areas/x7k2m9q4w8e1r5t3'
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
    timeText: null, startAt: null, endAt: null,
    opensAt: ts(NOW + day * 24 * H - H), closesAt: ts(NOW + day * 24 * H + H),
    cancelled: false, custom: false, people: {}, ...over,
  }
}
const id = (taskId: string, day = 0) => `${addDays(TODAY, day)}_${taskId}`
const put = (taskId: string, day = 0, over: Data = {}) =>
  seed((db) => setDoc(doc(db, HAUPT, 'shifts', id(taskId, day)), shift(taskId, day, over)))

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
const adminTwo = () => as('admin-zwei', { email: 'zwei@example.org' })
const nobody = () => env.unauthenticatedContext().firestore() as unknown as Firestore
const amina = () => as('amina')
const bilal = () => as('bilal')

const member = (name: string): Data => ({ name, consent: true, at: serverTimestamp() })
const join = (db: Firestore, uid: string, shiftId: string, name: string, extra: Data = {}) =>
  updateDoc(doc(db, HAUPT, 'shifts', shiftId), new FieldPath('people', uid), { name, at: serverTimestamp(), ...extra })
const leave = (db: Firestore, uid: string, shiftId: string) =>
  updateDoc(doc(db, HAUPT, 'shifts', shiftId), new FieldPath('people', uid), deleteField())

beforeEach(async () => {
  await env.clearFirestore()
  await seed(async (db) => {
    await Promise.all([
      setDoc(doc(db, HAUPT), { label: 'Männer', order: 0 }),
      setDoc(doc(db, ZWEI), { label: 'Zweite', order: 1 }),
      setDoc(doc(db, 'admins/admin-uid'), { area: 'haupt', at: ts(NOW) }),
      setDoc(doc(db, 'admins/admin-zwei'), { area: ZWEI.slice(6), at: ts(NOW) }),
      setDoc(doc(db, HAUPT, 'config/app'), { seasonStart: TODAY, seasonEnd: addDays(TODAY, 29) }),
      setDoc(doc(db, HAUPT, 'tasks/parken'), { title: 'Parken', note: '', seats: 2 }),
      setDoc(doc(db, HAUPT, 'members/amina'), { ...member('Amina K.'), at: ts(NOW) }),
      setDoc(doc(db, HAUPT, 'members/bilal'), { ...member('Bilal S.'), at: ts(NOW) }),
      setDoc(doc(db, HAUPT, 'shifts', id('parken')), shift('parken')),
    ])
  })
})

describe('Zugang nur mit Namen', () => {
  it('lässt mit einem Namen hinein, ohne Code', async () => {
    const db = as('neu')
    await assertSucceeds(getDoc(doc(db, HAUPT, 'members/neu')))
    await assertSucceeds(setDoc(doc(db, HAUPT, 'members/neu'), member('Neu N.')))
    await assertSucceeds(getDoc(doc(db, HAUPT, 'shifts', id('parken'))))
    await assertSucceeds(getDocs(query(collection(db, HAUPT, 'shifts'), where('date', '>=', TODAY))))
    await assertSucceeds(getDoc(doc(db, HAUPT, 'config/app')))
  })
  it('zeigt ohne Namen oder Anmeldung nichts', async () => {
    for (const db of [as('neu'), nobody()]) {
      await assertFails(getDoc(doc(db, HAUPT, 'shifts', id('parken'))))
      for (const c of ['shifts', 'messages', 'feedback']) await assertFails(getDocs(collection(db, HAUPT, c)))
      await assertFails(getDoc(doc(db, HAUPT, 'config/app')))
    }
  })
  it('gibt die Geräteliste an keinen Helfer heraus', async () => {
    for (const db of [amina(), as('neu'), nobody()]) {
      await assertFails(getDoc(doc(db, HAUPT, 'members/bilal')))
      await assertFails(getDocs(collection(db, HAUPT, 'members')))
    }
  })
})

describe('Getrennte Webseiten', () => {
  beforeEach(() => seed(async (db) => {
    await setDoc(doc(db, ZWEI, 'members/zaynab'), { ...member('Zaynab A.'), at: ts(NOW) })
    await setDoc(doc(db, ZWEI, 'shifts', id('parken')), shift('parken', 0, { people: { zaynab: person('Zaynab A.') } }))
    await setDoc(doc(db, ZWEI, 'messages/m1'), { text: 'Nur für die zweite Seite', at: ts(NOW) })
    await setDoc(doc(db, ZWEI, 'feedback/f1'), { text: 'Nur für die zweite Seite', at: ts(NOW) })
  }))
  const peek = async (db: Firestore, area: string) => {
    for (const c of ['shifts', 'messages', 'feedback', 'members', 'tasks', 'brakes']) await assertFails(getDocs(collection(db, area, c)))
    await assertFails(getDoc(doc(db, area, 'shifts', id('parken'))))
    await assertFails(getDoc(doc(db, area, 'config/app')))
    await assertFails(getDoc(doc(db, area)))
  }
  it('zeigt Helfern der einen Seite nichts von der anderen, in beide Richtungen', async () => {
    await peek(amina(), ZWEI)
    await peek(as('zaynab'), HAUPT)
    await assertSucceeds(getDocs(collection(as('zaynab'), ZWEI, 'shifts')))
  })
  it('verrät nicht, welche anderen Seiten es gibt', async () => {
    for (const db of [amina(), as('zaynab'), nobody()]) {
      await assertFails(getDocs(collection(db, 'areas')))
      for (const c of ['shifts', 'members', 'messages', 'feedback']) await assertFails(getDocs(collectionGroup(db, c)))
    }
  })
  it('lässt niemanden auf der anderen Seite eintragen, austragen oder schreiben', async () => {
    const ref = doc(amina(), ZWEI, 'shifts', id('parken'))
    await assertFails(updateDoc(ref, new FieldPath('people', 'amina'), { name: 'Amina K.', at: serverTimestamp() }))
    await assertFails(updateDoc(ref, new FieldPath('people', 'zaynab'), deleteField()))
    await assertFails(deleteDoc(doc(amina(), ZWEI, 'feedback/f1')))
  })
  it('legt in erfundenen Bereichen nichts an', async () => {
    await assertFails(setDoc(doc(amina(), 'areas/erfunden/members/amina'), member('Amina K.')))
    await assertFails(setDoc(doc(amina(), 'areas/erfunden'), { label: 'x' }))
    await assertFails(setDoc(doc(admin(), 'areas/erfunden'), { label: 'x' }))
  })
  it('gibt jeder Leitung nur ihre eigene Seite', async () => {
    for (const [db, own, other] of [[admin(), HAUPT, ZWEI], [adminTwo(), ZWEI, HAUPT]] as const) {
      for (const c of ['shifts', 'tasks', 'members', 'messages', 'feedback']) {
        await assertSucceeds(getDocs(collection(db, own, c)))
        await assertFails(getDocs(collectionGroup(db, c)))
      }
      await peek(db, other)
      await assertFails(getDocs(collection(db, 'areas')))
      await assertFails(setDoc(doc(db, other, 'messages/x'), { text: 'Hallo', at: ts(NOW) }))
      await assertFails(setDoc(doc(db, other, 'config/app'), { seasonStart: TODAY }))
      await assertFails(updateDoc(doc(db, other, 'shifts', id('parken')), { cancelled: true }))
      await assertFails(deleteDoc(doc(db, other, 'feedback/f1')))
      await assertFails(deleteDoc(doc(db, other, 'shifts', id('parken'))))
    }
  })
  it('lässt eine Leitung ihren Bereich nicht wechseln', async () => {
    await assertFails(updateDoc(doc(admin(), 'admins/admin-uid'), { area: ZWEI.slice(6) }))
    await assertFails(getDoc(doc(admin(), 'admins/admin-zwei')))
    await seed((db) => setDoc(doc(db, 'admins/admin-uid'), { at: ts(NOW) }))
    await assertFails(getDocs(collection(admin(), HAUPT, 'shifts')))
  })
})

describe('Wichtige Mitteilungen', () => {
  const text = (t: unknown = 'Heute beginnt Isha früher') => ({ text: t, at: ts(NOW) })
  it('schreibt, ändert und löscht nur die Leitung, alle mit Namen lesen mit', async () => {
    const ref = doc(admin(), HAUPT, 'messages/m1')
    await assertSucceeds(setDoc(ref, text()))
    await assertSucceeds(getDocs(collection(amina(), HAUPT, 'messages')))
    for (const db of [amina(), nobody(), as('m', { email: ADMIN })]) {
      await assertFails(setDoc(doc(db, HAUPT, 'messages/m2'), text()))
      await assertFails(updateDoc(doc(db, HAUPT, 'messages/m1'), { text: 'gefälscht' }))
      await assertFails(deleteDoc(doc(db, HAUPT, 'messages/m1')))
    }
    await assertSucceeds(updateDoc(ref, { text: 'Neu' }))
    await assertSucceeds(deleteDoc(ref))
  })
  it('nimmt keine leeren, zu langen oder kaputten Texte', async () => {
    for (const t of ['', 'x'.repeat(501), 5, null]) await assertFails(setDoc(doc(admin(), HAUPT, 'messages/m1'), text(t)))
    await assertFails(setDoc(doc(admin(), HAUPT, 'messages/m1'), { ...text(), extra: 1 }))
  })
})

describe('Feedback', () => {
  const post = (db: Firestore, uid: string, note = 'n1', text: unknown = 'Danke fürs Essen', over: Data = {}, area = HAUPT) => {
    const b = writeBatch(db)
    b.set(doc(db, area, 'feedback', note), { text, at: serverTimestamp(), ...over })
    b.set(doc(db, area, 'brakes', uid), { note, at: serverTimestamp() })
    return b.commit()
  }
  it('nimmt einen Zettel an und speichert nur Text und Zeit', async () => {
    await assertSucceeds(post(as('stift'), 'stift'))
    expect(Object.keys(await raw(`${HAUPT}/feedback/n1`)).sort()).toEqual(['at', 'text'])
    await assertSucceeds(getDocs(collection(amina(), HAUPT, 'feedback')))
  })
  it('lehnt Namen, Kennungen und falsche Zeiten im Zettel ab', async () => {
    for (const over of [{ name: 'Amina K.' }, { uid: 'stift' }, { at: ts(NOW - H) }]) await assertFails(post(as('stift'), 'stift', 'n1', 'Hallo', over))
  })
  it('begrenzt die Länge auf 100 Zeichen', async () => {
    for (const t of ['', '   ', '\n', 'x'.repeat(101), 5]) await assertFails(post(as('stift'), 'stift', 'n1', t))
    await assertSucceeds(post(as('stift'), 'stift', 'n1', 'ä'.repeat(100)))
  })
  it('bremst Spam: ein Zettel alle 10 Minuten pro Gerät', async () => {
    const db = as('stift')
    await assertSucceeds(post(db, 'stift'))
    await assertFails(post(db, 'stift', 'n2'))
    await seed((d) => setDoc(doc(d, HAUPT, 'brakes/stift'), { note: 'n1', at: ts(Date.now() - 11 * 60_000) }))
    await assertSucceeds(post(db, 'stift', 'n2'))
  })
  it('lässt die Bremse nicht umgehen', async () => {
    const db = as('stift')
    await assertFails(setDoc(doc(db, HAUPT, 'feedback/n1'), { text: 'ohne Bremse', at: serverTimestamp() }))
    await assertFails(post(db, 'jemand'))
    const b = writeBatch(db)
    for (const n of ['n1', 'n2', 'n3']) b.set(doc(db, HAUPT, 'feedback', n), { text: n, at: serverTimestamp() })
    b.set(doc(db, HAUPT, 'brakes/stift'), { note: 'n1', at: serverTimestamp() })
    await assertFails(b.commit())
    await assertSucceeds(post(db, 'stift'))
    await assertFails(deleteDoc(doc(db, HAUPT, 'brakes/stift')))
    await assertFails(setDoc(doc(db, HAUPT, 'brakes/stift'), { note: 'n1', at: ts(0) }))
  })
  it('hält die Bremse vor allen geheim, auch vor der Leitung', async () => {
    await post(as('stift'), 'stift')
    for (const db of [as('stift'), amina(), admin()]) {
      await assertFails(getDoc(doc(db, HAUPT, 'brakes/stift')))
      await assertFails(getDocs(collection(db, HAUPT, 'brakes')))
    }
  })
  it('löscht und ändert kein Helfer, die Leitung löscht alles', async () => {
    await post(as('stift'), 'stift')
    for (const db of [as('stift'), amina()]) {
      await assertFails(deleteDoc(doc(db, HAUPT, 'feedback/n1')))
      await assertFails(updateDoc(doc(db, HAUPT, 'feedback/n1'), { text: 'anders' }))
    }
    await assertFails(updateDoc(doc(admin(), HAUPT, 'feedback/n1'), { text: 'anders' }))
    await assertSucceeds(deleteDoc(doc(admin(), HAUPT, 'feedback/n1')))
  })
})

describe('Namen', () => {
  it.each(['Amina', 'Amina K.', 'Özgür Ş.', 'Jürgen Ä.', 'Anna-Lena M.', "D'Angelo B.", 'محمد ع.', 'مُحَمَّد ع.', 'Abd ar Rahman S.', 'A B.'])('erlaubt %s', (name) =>
    assertSucceeds(setDoc(doc(as('neu'), HAUPT, 'members/neu'), member(name))))
  it.each([
    ['HTML', '<b>A</b> K.'], ['Script', '<script>alert(1)</script> K.'],
    ['zu lang', `${'a'.repeat(31)} K.`], ['leer', ''], ['Ziffern', 'Amina 1.'], ['Telefon', '0176 1.'], ['Zeilenumbruch', 'Amina\nK.'], ['Zeile davor', 'x\nAmina K.'],
    ['Zeile danach', 'Amina K.\n'], ['Formel', '=1+1 K.'],
  ])('verbietet %s', (_, name) => assertFails(setDoc(doc(as('neu'), HAUPT, 'members/neu'), member(name))))
  it('verlangt Einwilligung, Serverzeit und keine weiteren Felder', async () => {
    const ref = doc(as('neu'), HAUPT, 'members/neu')
    await assertFails(setDoc(ref, { ...member('Neu N.'), consent: false }))
    await assertFails(setDoc(ref, { ...member('Neu N.'), at: ts(NOW - H) }))
    await assertFails(setDoc(ref, { ...member('Neu N.'), phone: '0176' }))
    await assertFails(setDoc(ref, { ...member('Neu N.'), name: 42 }))
  })
  it('lässt nur das eigene Profil ändern und löschen', async () => {
    await assertFails(setDoc(doc(amina(), HAUPT, 'members/bilal'), member('Bilal X.')))
    await assertFails(deleteDoc(doc(amina(), HAUPT, 'members/bilal')))
    await assertSucceeds(updateDoc(doc(amina(), HAUPT, 'members/amina'), { name: 'Amina L.', at: serverTimestamp() }))
    await assertSucceeds(deleteDoc(doc(amina(), HAUPT, 'members/amina')))
  })
})

describe('Eintragen', () => {
  it('trägt den eigenen Namen ein und wieder aus', async () => {
    await assertSucceeds(join(amina(), 'amina', id('parken'), 'Amina K.'))
    expect((await raw(`${HAUPT}/shifts/${id('parken')}`)).people.amina.name).toBe('Amina K.')
    await assertSucceeds(leave(amina(), 'amina', id('parken')))
    expect((await raw(`${HAUPT}/shifts/${id('parken')}`)).people).toEqual({})
  })
  it('verbietet fremde Namen, fremde Schlüssel und falsche Felder', async () => {
    const s = id('parken')
    await assertFails(join(amina(), 'amina', s, 'Bilal S.'))
    await assertFails(join(amina(), 'bilal', s, 'Bilal S.'))
    await assertFails(join(amina(), 'bilal', s, 'Amina K.'))
    await assertFails(join(amina(), 'a_123', s, 'Amina K.'))
    await assertFails(join(amina(), 'amina', s, 'Amina K.', { role: 'x' }))
    await assertFails(join(amina(), 'amina', s, 'Amina K.', { at: ts(NOW - 2 * H) }))
    await assertFails(updateDoc(doc(amina(), HAUPT, 'shifts', s), new FieldPath('people', 'amina'), 'Amina K.'))
    await assertFails(updateDoc(doc(amina(), HAUPT, 'shifts', s), new FieldPath('people', 'amina'), { name: 'Amina K.' }))
  })
  it('nimmt in via nichts Fremdes an, auch wenn die Aufgabe offen ist', async () => {
    for (const via of ['x'.repeat(5000), { a: 1 }, ['x'], 42]) await assertFails(join(amina(), 'amina', id('parken'), 'Amina K.', { via }))
  })
  it('lässt niemanden sich selbst und dazu einen Zweiten eintragen', () =>
    assertFails(updateDoc(doc(amina(), HAUPT, 'shifts', id('parken')), {
      'people.amina': { name: 'Amina K.', at: serverTimestamp() }, 'people.x': { name: 'Amina K.', at: serverTimestamp() },
    })))
  it('schützt fremde Einträge', async () => {
    await put('parken', 0, { people: { bilal: person('Bilal S.') } })
    const s = id('parken')
    await assertFails(leave(amina(), 'bilal', s))
    await assertFails(updateDoc(doc(amina(), HAUPT, 'shifts', s), new FieldPath('people', 'bilal', 'name'), 'Amina K.'))
    await assertFails(updateDoc(doc(amina(), HAUPT, 'shifts', s), { people: {} }))
    await assertFails(updateDoc(doc(amina(), HAUPT, 'shifts', s), { people: { amina: { name: 'Amina K.', at: serverTimestamp() } } }))
    await assertSucceeds(leave(bilal(), 'bilal', s))
  })
  it('lässt den eigenen Eintrag nicht nachträglich umschreiben', async () => {
    await put('parken', 0, { people: { amina: person('Amina K.') } })
    await assertFails(join(amina(), 'amina', id('parken'), 'Amina K.'))
    await assertFails(updateDoc(doc(amina(), HAUPT, 'shifts', id('parken')), new FieldPath('people', 'amina', 'name'), 'Gast G.'))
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
    await seed((db) => Promise.all(crowd.map((u) => setDoc(doc(db, HAUPT, 'members', u), { ...member('Gast G.'), at: ts(NOW) }))))
    const tries = await Promise.allSettled(crowd.map((u) => {
      const db = as(u)
      const ref = doc(db, HAUPT, 'shifts', id('video'))
      return runTransaction(db, async (tx) => {
        const s = (await tx.get(ref)).data()!
        if (Object.keys(s.people).length >= s.seats) throw new Error('voll')
        tx.update(ref, new FieldPath('people', u), { name: 'Gast G.', at: serverTimestamp() })
      })
    }))
    expect(tries.filter((t) => t.status === 'fulfilled')).toHaveLength(1)
    expect(Object.keys((await raw(`${HAUPT}/shifts/${id('video')}`)).people)).toHaveLength(1)
  })
  it('überbucht auch ohne Transaktion nicht', async () => {
    await put('video', 0, { seats: 1 })
    const tries = await Promise.allSettled([join(amina(), 'amina', id('video'), 'Amina K.'), join(bilal(), 'bilal', id('video'), 'Bilal S.')])
    expect(tries.filter((t) => t.status === 'fulfilled')).toHaveLength(1)
  })
  it.each<[string, Data]>([
    ['seats', { seats: 50 }], ['closesAt', { closesAt: ts(NOW + 99 * H) }], ['opensAt', { opensAt: ts(0) }],
    ['title', { title: 'Hallo' }], ['cancelled', { cancelled: true }], ['neues Feld', { x: 1 }],
  ])('verbietet Helfern, %s zu ändern, auch zusammen mit einer Eintragung', async (_, change) => {
    const ref = doc(amina(), HAUPT, 'shifts', id('parken'))
    await assertFails(updateDoc(ref, change))
    await assertFails(updateDoc(ref, { ...change, 'people.amina': { name: 'Amina K.', at: serverTimestamp() } }))
  })
  it('verbietet Helfern, Tage anzulegen oder zu löschen', async () => {
    await assertFails(setDoc(doc(amina(), HAUPT, 'shifts', id('neu')), shift('neu')))
    await assertFails(deleteDoc(doc(amina(), HAUPT, 'shifts', id('parken'))))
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
    for (const via of ['gibt-es-nicht', '', 42, null, id('parken', 1), '../../admins/admin-uid', 'a/b']) await assertFails(next(1, via))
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

describe('Rechte der Leitung', () => {
  it('gibt sich niemand selbst, auch nicht mit derselben Adresse', async () => {
    const attackers: [string, Firestore][] = [
      ['amina', amina()], ['x', nobody()],
      ['m', as('m', { email: 'mallory@example.org', email_verified: true })],
      ['m', as('m', { email: ADMIN, email_verified: true })], ['m', as('m', { email: ADMIN, email_verified: false })],
    ]
    for (const [uid, db] of attackers) {
      for (const key of [uid, 'admin-uid', ADMIN]) {
        await assertFails(setDoc(doc(db, 'admins', key), { area: 'haupt', at: serverTimestamp() }))
        await assertFails(deleteDoc(doc(db, 'admins', key)))
      }
      await assertFails(getDocs(collection(db, 'admins')))
      await assertFails(getDoc(doc(db, HAUPT, 'tasks/parken')))
      await assertFails(setDoc(doc(db, HAUPT, 'tasks/parken'), { title: 'x', note: '', seats: 1 }))
      await assertFails(setDoc(doc(db, HAUPT, 'config/app'), { seasonStart: 'x' }))
    }
  })
  it('vergibt auch die Leitung nicht weiter, das macht nur das Skript', async () => {
    await assertFails(setDoc(doc(admin(), 'admins/direkt'), { area: 'haupt', at: serverTimestamp() }))
    await assertFails(deleteDoc(doc(admin(), 'admins/admin-uid')))
    await assertFails(getDocs(collection(admin(), 'admins')))
  })
})

describe('Leitung', () => {
  it('liest und pflegt alles', async () => {
    const db = admin()
    for (const c of ['shifts', 'tasks', 'members', 'messages', 'feedback']) await assertSucceeds(getDocs(collection(db, HAUPT, c)))
    await assertSucceeds(setDoc(doc(db, HAUPT, 'config/app'), { seasonStart: TODAY }))
    await assertSucceeds(setDoc(doc(db, HAUPT, 'tasks/essen'), { title: 'Essen', note: '', seats: 6 }))
    await assertSucceeds(deleteDoc(doc(db, HAUPT, 'tasks/essen')))
    await assertSucceeds(deleteDoc(doc(db, HAUPT, 'members/amina')))
  })
  it('trägt Personen ein und aus, auch nach Schluss, aber nie über die Plätze hinaus', async () => {
    await put('zu', 0, { closesAt: ts(NOW - H), people: { bilal: person('Bilal S.') } })
    const ref = doc(admin(), HAUPT, 'shifts', id('zu'))
    await assertSucceeds(updateDoc(ref, { 'people.a_1': { name: 'Gast G.', at: serverTimestamp() } }))
    await assertFails(updateDoc(ref, { 'people.a_2': { name: 'Gast H.', at: serverTimestamp() } }))
    await assertFails(updateDoc(ref, { seats: 1 }))
    await assertSucceeds(updateDoc(ref, { 'people.bilal': deleteField() }))
    await assertFails(updateDoc(ref, { verantwortlich: 'Yusuf A.' }))
  })
  it('erzeugt 15 Tage in einem Schwung und lässt vorhandene Einträge stehen', async () => {
    await put('essen', 0, { people: { amina: person('Amina K.') } })
    const db = admin()
    const b = writeBatch(db)
    for (let d = 1; d < 15; d++) b.set(doc(db, HAUPT, 'shifts', id('essen', d)), shift('essen', d))
    const { people: _, ...template } = shift('essen', 0, { title: 'Essen', seats: 6 })
    b.set(doc(db, HAUPT, 'shifts', id('essen')), template, { merge: true })
    await assertSucceeds(b.commit())
    const s = await raw(`${HAUPT}/shifts/${id('essen')}`)
    expect(s.title).toBe('Essen')
    expect(s.people.amina.name).toBe('Amina K.')
  })
  it('kann keine kaputten Tage oder Aufgaben speichern', async () => {
    const ref = doc(admin(), HAUPT, 'shifts', id('neu'))
    await assertSucceeds(setDoc(ref, shift('neu')))
    for (const over of [{ seats: -1 }, { seats: 61 }, { seats: 1.5 }, { title: '' }, { title: 'x'.repeat(61) }, { closesAt: null }, { people: [] }, { taskId: 'anders' }, { cancelled: null }, { timeText: 5 }, { timeText: 'x'.repeat(41) }] as Data[])
      await assertFails(setDoc(ref, shift('neu', 0, over)))
    await assertFails(setDoc(doc(admin(), HAUPT, 'tasks/x'), { title: '', note: '', seats: 1 }))
  })
})

describe('Alles andere', () => {
  it('bleibt verboten', async () => {
    for (const db of [admin(), amina(), nobody()]) {
      await assertFails(getDoc(doc(db, 'irgendwas/x')))
      await assertFails(setDoc(doc(db, 'irgendwas/x'), { a: 1 }))
      // Der alte Aufbau vor der zweiten Webseite
      for (const old of ['shifts', 'members', 'tasks', 'secrets', 'config', 'invites']) await assertFails(getDocs(collection(db, old)))
      await assertFails(setDoc(doc(db, HAUPT, 'shifts', id('parken'), 'unter/x'), { a: 1 }))
    }
  })
})

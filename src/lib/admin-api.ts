import { FirebaseError } from 'firebase/app'
import {
  createUserWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut,
} from 'firebase/auth'
import {
  type DocumentReference, type Firestore, FieldPath, Timestamp, collection, deleteDoc, deleteField, doc, getDoc, getDocFromServer, getDocsFromServer,
  onSnapshot, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore'
import { type Backup, BackupError } from './export'
import { type Backend, backend, toShift } from './firebase'
import { PROBLEM_TEXT, normalizeCode, problemOf } from './helper-api'
import { DEFAULT_PRAYER } from './prayer'
import { DEFAULT_CLOSES, DEFAULT_OPENS, SERIES_DAYS, type ShiftTemplate, planDay, shiftId, taken, testDays } from './schedule'
import { addDays, dateKey, eachDay } from './time'
import type { AppConfig, Shift, Task, TimeRef } from './types'

/** Fehler mit fertigem Text für die Oberfläche. */
export class AdminError extends Error {}

const AUTH_TEXT: Record<string, string> = {
  'auth/invalid-credential': 'E-Mail oder Passwort stimmen nicht.',
  'auth/wrong-password': 'E-Mail oder Passwort stimmen nicht.',
  'auth/user-not-found': 'E-Mail oder Passwort stimmen nicht.',
  'auth/invalid-email': 'Diese E-Mail-Adresse ist nicht vollständig.',
  'auth/email-already-in-use': 'Für diese E-Mail gibt es schon ein Konto. Nimm das Passwort von damals oder setz ein neues.',
  'auth/weak-password': 'Das Passwort ist zu kurz. Nimm mindestens 10 Zeichen.',
  'auth/password-does-not-meet-requirements': 'Das Passwort ist zu einfach. Nimm mindestens 10 Zeichen.',
  'auth/too-many-requests': 'Zu viele Versuche. Warte ein paar Minuten und versuch es noch mal.',
  'auth/user-disabled': 'Dieses Konto ist gesperrt.',
  'auth/operation-not-allowed': 'Die Anmeldung per E-Mail ist in Firebase noch nicht eingeschaltet.',
}

export function textOf(e: unknown): string {
  if (e instanceof AdminError || e instanceof BackupError) return e.message
  if (e instanceof FirebaseError && AUTH_TEXT[e.code]) return AUTH_TEXT[e.code]!
  return PROBLEM_TEXT[problemOf(e)]
}

// ---------- Anmeldung ----------

export type Access =
  | { kind: 'out' }
  | { kind: 'noRights'; email: string }
  | { kind: 'admin'; email: string; uid: string }

const BAD_INVITE = 'Diese Einladung gilt nicht mehr. Lass dir vom Orga-Team einen neuen Link schicken.'

const mail = (s: string) => s.trim().toLowerCase()

async function auth() {
  const { auth: a } = await backend('admin')
  a.languageCode = 'de'
  return a
}

/** Startet ein Live-Abo und meldet auch Fehler vor dem Abo (Konfiguration fehlt, offline). */
async function live(start: (b: Backend) => () => void, fail: (text: string) => void): Promise<() => void> {
  try {
    return start(await backend('admin'))
  } catch (e) {
    fail(textOf(e))
    return () => {}
  }
}

/**
 * Admin ist, wer ein eigenes Dokument in /admins hat. Einzige Quelle dafür: Nach dem Einlösen einer Einladung
 * und nach dem Entzug der Rechte meldet sich dieses Abo von selbst.
 */
export const watchAccess = (cb: (a: Access) => void, fail: (text: string) => void) =>
  live(({ auth: a, db }) => {
    let stop = () => {}
    const off = onAuthStateChanged(a, (user) => {
      stop()
      stop = () => {}
      if (!user?.email) return cb({ kind: 'out' })
      const { email, uid } = user
      stop = onSnapshot(
        doc(db, 'admins', uid), { includeMetadataChanges: true },
        (s) => {
          // Was der Server noch nicht bestätigt hat, zählt nicht.
          if (s.metadata.hasPendingWrites || (!s.exists() && s.metadata.fromCache)) return
          cb(s.exists() ? { kind: 'admin', email, uid } : { kind: 'noRights', email })
        },
        (e) => fail(textOf(e)),
      )
    })
    return () => { off(); stop() }
  }, fail)

export async function login(email: string, password: string) {
  await signInWithEmailAndPassword(await auth(), mail(email), password)
}

/** Gibt es das Konto schon, zählt das Passwort von damals. */
export async function createAccount(email: string, password: string) {
  if (password.length < 10) throw new AdminError('Das Passwort ist zu kurz. Nimm mindestens 10 Zeichen.')
  try {
    await createUserWithEmailAndPassword(await auth(), mail(email), password)
  } catch (e) {
    if (!(e instanceof FirebaseError) || e.code !== 'auth/email-already-in-use') throw e
    await login(email, password).catch(() => { throw e })
  }
}

/** Einladung einlösen. Die Rules prüfen, ob sie gilt, und verlangen, dass sie dabei verschwindet. Danach meldet sich watchAccess. */
export async function redeem(code: string) {
  const invite = normalizeCode(code)
  const user = (await auth()).currentUser
  const db = await online()
  if (!user || !/^[a-z0-9-]{16,60}$/.test(invite)) throw new AdminError(BAD_INVITE)
  try {
    // Transaktion statt Paket: Ein Paket gilt lokal schon als gespeichert, bevor der Server zugestimmt hat.
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'admins', user.uid), { email: user.email, invite, at: serverTimestamp() })
      tx.delete(doc(db, 'invites', invite))
    })
  } catch (e) {
    throw problemOf(e) === 'denied' ? new AdminError(BAD_INVITE) : e
  }
}

export async function resetPassword(email: string) {
  await sendPasswordResetEmail(await auth(), mail(email))
}

export async function logout() {
  await signOut(await auth())
}

// ---------- Live-Daten ----------

/** `namesDeletedFor` merkt sich, für welchen Ramadan die Namen schon gelöscht sind. Dann entfällt die Erinnerung. */
export type AdminConfig = AppConfig & { namesDeletedFor?: string }

/** null heißt: noch nie eingerichtet. Offline ohne Zwischenspeicher meldet die Funktion nichts. */
export const watchAdminConfig = (cb: (c: AdminConfig | null) => void, fail: (text: string) => void) =>
  live(({ db }) => onSnapshot(
    doc(db, 'config', 'app'), { includeMetadataChanges: true },
    (s) => { if (s.exists()) cb(s.data() as AdminConfig); else if (!s.metadata.fromCache) cb(null) },
    (e) => fail(textOf(e)),
  ), fail)

export const watchTasks = (cb: (t: Task[]) => void, fail: (text: string) => void) =>
  live(({ db }) => onSnapshot(
    collection(db, 'tasks'),
    (s) => cb(s.docs.map((d) => ({ ...(d.data() as Task), id: d.id })).sort((a, b) => a.order - b.order)),
    (e) => fail(textOf(e)),
  ), fail)

const byDay = (a: Shift, b: Shift) => a.date.localeCompare(b.date) || a.order - b.order

export const watchAdminShifts = (from: string, to: string, cb: (s: Shift[]) => void, fail: (text: string) => void) =>
  live(({ db }) => onSnapshot(
    query(collection(db, 'shifts'), where('date', '>=', from), where('date', '<=', to)), { includeMetadataChanges: true },
    // Leerer Zwischenspeicher heißt "noch nicht geladen", nicht "keine Aufgaben"
    (s) => { if (!s.empty || !s.metadata.fromCache) cb(s.docs.map(toShift).sort(byDay)) },
    (e) => fail(textOf(e)),
  ), fail)

export interface TeamMember { uid: string; email: string }

export const watchTeam = (cb: (team: TeamMember[]) => void, fail: (text: string) => void) =>
  live(({ db }) => onSnapshot(
    collection(db, 'admins'),
    (s) => cb(s.docs.map((d) => ({ uid: d.id, email: String(d.data().email) })).sort((a, b) => a.email.localeCompare(b.email))),
    (e) => fail(textOf(e)),
  ), fail)

export interface Invite { code: string; until: Date }

export const watchInvites = (cb: (invites: Invite[]) => void, fail: (text: string) => void) =>
  live(({ db }) => onSnapshot(
    collection(db, 'invites'),
    (s) => cb(s.docs.map((d) => ({ code: d.id, until: (d.data().until as Timestamp).toDate() })).filter((i) => i.until > new Date()).sort((a, b) => +a.until - +b.until)),
    (e) => fail(textOf(e)),
  ), fail)

// ---------- Schreiben in kleinen Paketen ----------

/** Die Rules erlauben pro Paket nur 20 Nachschläge, deshalb höchstens 15 Schreibvorgänge. */
const CHUNK = 15

function chunks<T>(list: T[]): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += CHUNK) out.push(list.slice(i, i + CHUNK))
  return out
}

type Write = { ref: DocumentReference; data: Record<string, unknown>; mode: 'set' | 'update' } | { ref: DocumentReference; mode: 'delete' }

async function writeAll(db: Firestore, writes: Write[]) {
  for (const part of chunks(writes)) {
    const batch = writeBatch(db)
    for (const w of part) {
      if (w.mode === 'delete') batch.delete(w.ref)
      else if (w.mode === 'set') batch.set(w.ref, w.data)
      else batch.update(w.ref, w.data)
    }
    await batch.commit()
  }
}

/** Schreibvorgänge warten offline endlos. Mit dieser Prüfung kommt sofort eine Meldung. */
async function online(): Promise<Firestore> {
  if (!navigator.onLine) throw new AdminError(PROBLEM_TEXT.offline)
  return (await backend('admin')).db
}

// ---------- Tage erzeugen ----------

export interface SyncResult {
  created: number
  updated: number
  removed: number
  /** Von Hand geändert, deshalb ausgelassen */
  custom: number
  /** Außerhalb des Zeitraums, aber mit Einträgen */
  kept: Shift[]
  /** Mehr Einträge als die Aufgabe Plätze vorsieht */
  over: Shift[]
}

const same = (a: unknown, b: unknown) => (a instanceof Date && b instanceof Date ? +a === +b : a === b)
const hasNames = (s: Shift) => taken(s) > 0 || (s.leadsCustom && !!(s.chief || s.deputy))

async function syncOnce(cfg: AppConfig, tasks: Task[], only?: string): Promise<SyncResult> {
  const db = await online()
  const today = dateKey(new Date())
  const col = collection(db, 'shifts')
  const snap = await getDocsFromServer(only ? query(col, where('taskId', '==', only)) : query(col, where('date', '>=', today)))
  const existing = new Map(snap.docs.map(toShift).filter((s) => s.date >= today).map((s) => [s.id, s]))
  const days = [...testDays(cfg).filter((d) => d >= today), ...eachDay(cfg.seasonStart > today ? cfg.seasonStart : today, cfg.seasonEnd)]
  const result: SyncResult = { created: 0, updated: 0, removed: 0, custom: 0, kept: [], over: [] }
  const missing: { id: string; data: ShiftTemplate }[] = []
  const updates: Write[] = []

  for (const task of tasks) {
    if (only && task.id !== only) continue
    for (const date of days) {
      const id = shiftId(date, task.id)
      const want = planDay(task, date, cfg)
      const have = existing.get(id)
      existing.delete(id)
      if (!have) { missing.push({ id, data: want }); continue }
      if (have.custom) { result.custom++; continue }
      if (taken(have) > want.seats) { want.seats = taken(have); result.over.push(have) }
      if (have.leadsCustom) { want.chief = have.chief; want.deputy = have.deputy }
      const diff = Object.fromEntries(Object.entries(want).filter(([k, v]) => !same(v, have[k as keyof Shift])))
      if (Object.keys(diff).length) updates.push({ ref: doc(col, id), data: diff, mode: 'update' })
    }
  }

  // Anlegen nur, wenn das Dokument wirklich noch fehlt: Ein zweiter Admin könnte gerade dasselbe tun.
  for (const part of chunks(missing)) {
    result.created += await runTransaction(db, async (tx) => {
      const found = await Promise.all(part.map((m) => tx.get(doc(col, m.id))))
      const fresh = part.filter((_, i) => !found[i]!.exists())
      for (const m of fresh) tx.set(doc(col, m.id), { ...m.data, people: {}, cancelled: false, custom: false, leadsCustom: false })
      return fresh.length
    })
  }
  await writeAll(db, updates)
  result.updated = updates.length

  // Übrig sind Tage außerhalb des Zeitraums oder von gelöschten Aufgaben. Leere kommen weg.
  for (const s of existing.values()) {
    const gone = !hasNames(s) && await runTransaction(db, async (tx) => {
      const now = await tx.get(doc(col, s.id))
      if (!now.exists() || hasNames(toShift(now))) return false
      tx.delete(now.ref)
      return true
    })
    if (gone) result.removed++
    else result.kept.push(s)
  }
  return result
}

/** Darf beliebig oft laufen: Fasst nie Einträge an, nur Vorlagenfelder. `only` begrenzt auf eine Aufgabe. */
export async function syncDays(cfg: AppConfig, tasks: Task[], only?: string): Promise<SyncResult> {
  try {
    return await syncOnce(cfg, tasks, only)
  } catch (e) {
    // Trägt sich währenddessen jemand auf den letzten Platz ein, lehnen die Rules das Paket ab. Dann mit frischem Stand.
    const p = problemOf(e)
    if (p === 'offline' || p === 'quota' || e instanceof AdminError) throw e
    return syncOnce(cfg, tasks, only)
  }
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function syncText(r: SyncResult): string {
  const did = [
    r.created ? `${r.created} neu angelegt` : '', r.updated ? `${r.updated} aktualisiert` : '', r.removed ? `${r.removed} leere entfernt` : '',
  ].filter(Boolean)
  return [
    did.length ? `Tagespläne: ${did.join(', ')}.` : 'Alle Tagespläne waren schon aktuell.',
    r.custom === 1 ? 'Einen von Hand geänderten Tagesplan habe ich so gelassen.' : '',
    r.custom > 1 ? `${r.custom} von Hand geänderte Tagespläne habe ich so gelassen.` : '',
    r.kept.length ? `${count(r.kept.length, 'Tagesplan', 'Tagespläne')} außerhalb des Zeitraums mit Einträgen habe ich behalten.` : '',
    r.over.length ? `An ${count(r.over.length, 'Tag', 'Tagen')} sind mehr Leute eingetragen als Plätze vorgesehen. Niemand wurde ausgetragen.` : '',
  ].filter(Boolean).join(' ')
}

// ---------- Einrichtung ----------

const WORDS = (
  'ahorn amsel anker apfel birne blatt blume brot brunnen buche dach dattel distel eiche fahne feder feige fenster flieder fluss ' +
  'garten gasse granit hafen harfe himmel honig insel kamel kanne kerze kiefer kirsche koffer krone kuppel lampe laterne laub linde ' +
  'mandel melone minze mond morgen muschel nadel olive perle pinsel quelle regen rosine safran sand schatten segel sommer stein ' +
  'stern teppich trommel ufer vogel walnuss weide wolke zeder zimt'
).split(' ')

/** Mindestlänge, steht genauso in firestore.rules. */
export const CODE_MIN = 12

/**
 * Vorschlag wie "dattel-laterne-minze-4827". Mehr als 2 Milliarden Möglichkeiten: Wer im kostenlosen Kontingent
 * durchprobiert (50.000 Versuche am Tag), braucht dafür Jahrzehnte.
 */
export function suggestCode(): string {
  const pick = (n: number) => {
    // Werte über dem letzten Vielfachen von n verwerfen, damit alle Ergebnisse gleich wahrscheinlich sind.
    const limit = Math.floor(2 ** 32 / n) * n
    for (;;) {
      const r = crypto.getRandomValues(new Uint32Array(1))[0]!
      if (r < limit) return r % n
    }
  }
  const word = () => WORDS[pick(WORDS.length)]
  return `${word()}-${word()}-${word()}-${1000 + pick(9000)}`
}

const ISHA: TimeRef = { kind: 'prayer', prayer: 'isha', offset: 0 }
const IFTAR: TimeRef = { kind: 'prayer', prayer: 'maghrib', offset: 0 }
const ALL_DAY: TimeRef = { kind: 'text', text: 'Ganzer Tag' }

const START: { id: string; title: string; seats: number; note?: string; hasLeads?: boolean; start?: TimeRef }[] = [
  { id: 'parken', title: 'Parken', seats: 2, start: ISHA },
  { id: 'ordner', title: 'Ordner', seats: 8, note: 'Einteilung vor Ort', hasLeads: true, start: ISHA },
  { id: 'essen', title: 'Essen', seats: 6, start: IFTAR },
  { id: 'staubsaugen', title: 'Staubsaugen', seats: 2, start: { kind: 'text', text: 'Nach Isha' } },
  { id: 'video', title: 'Video', seats: 1, start: ALL_DAY },
  { id: 'aufpasser', title: 'Aufpasser', seats: 2, start: ALL_DAY },
]

const NONE = { kind: 'none' } as const
const START_TASKS: Task[] = START.map((t, order) => ({
  note: '', hasLeads: false, chief: null, deputy: null, start: NONE, end: NONE, opens: DEFAULT_OPENS, closes: DEFAULT_CLOSES, ...t, order,
}))

const bare = ({ id: _, ...rest }: Task) => rest

/** Ein Paket für alles, damit nach einem Abbruch nichts Halbes übrig bleibt. Danach entstehen die Tage. */
export async function setUp(seasonStart: string, seasonEnd: string, code: string): Promise<SyncResult> {
  const db = await online()
  if ((await getDocFromServer(doc(db, 'config', 'app'))).exists()) throw new AdminError('Der Helferplan ist schon eingerichtet. Lade die Seite neu.')
  const cfg: AppConfig = { seasonStart, seasonEnd, prayer: DEFAULT_PRAYER }
  await writeAll(db, [
    { ref: doc(db, 'secrets', 'access'), data: { code }, mode: 'set' },
    ...START_TASKS.map((t): Write => ({ ref: doc(db, 'tasks', t.id), data: bare(t), mode: 'set' })),
    { ref: doc(db, 'config', 'app'), data: { ...cfg }, mode: 'set' },
  ])
  return syncDays(cfg, START_TASKS)
}

// ---------- Aufgaben und Zeitraum ----------

export type TaskDraft = Omit<Task, 'id' | 'order'>

export async function saveTask(cfg: AppConfig, tasks: Task[], draft: TaskDraft, id?: string): Promise<SyncResult> {
  const db = await online()
  const ref = id ? doc(db, 'tasks', id) : doc(collection(db, 'tasks'))
  const old = tasks.find((t) => t.id === id)
  const task: Task = { ...draft, id: ref.id, order: old?.order ?? Math.max(-1, ...tasks.map((t) => t.order)) + 1 }
  await setDoc(ref, bare(task))
  return syncDays(cfg, [task], task.id)
}

export async function saveOrder(cfg: AppConfig, ordered: Task[]): Promise<SyncResult> {
  const db = await online()
  const next = ordered.map((t, order) => ({ ...t, order }))
  await writeAll(db, next.map((t): Write => ({ ref: doc(db, 'tasks', t.id), data: { order: t.order }, mode: 'update' })))
  return syncDays(cfg, next)
}

async function futureOf(db: Firestore, taskId: string) {
  const today = dateKey(new Date())
  const snap = await getDocsFromServer(query(collection(db, 'shifts'), where('taskId', '==', taskId)))
  return snap.docs.map(toShift).filter((s) => s.date >= today)
}

export async function futureEntries(taskId: string): Promise<number> {
  return (await futureOf(await online(), taskId)).reduce((n, s) => n + taken(s), 0)
}

/** Vergangene Tage bleiben für die Übersicht stehen. */
export async function deleteTask(taskId: string) {
  const db = await online()
  await deleteDoc(doc(db, 'tasks', taskId))
  await writeAll(db, (await futureOf(db, taskId)).map((s): Write => ({ ref: doc(db, 'shifts', s.id), mode: 'delete' })))
}

export async function saveConfig(cfg: AppConfig, tasks: Task[]): Promise<SyncResult> {
  const db = await online()
  if (cfg.test && cfg.test.to >= cfg.seasonStart && cfg.test.from <= cfg.seasonEnd) throw new AdminError('In diesem Zeitraum läuft noch der Testbetrieb. Beende ihn zuerst.')
  await setDoc(doc(db, 'config', 'app'), { seasonStart: cfg.seasonStart, seasonEnd: cfg.seasonEnd, prayer: cfg.prayer }, { merge: true })
  return syncDays(cfg, tasks)
}

// ---------- Ein Tag ----------

export async function addPerson(id: string, name: string) {
  const db = await online()
  const key = 'a_' + [...crypto.getRandomValues(new Uint8Array(10))].map((b) => b.toString(16).padStart(2, '0')).join('')
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'shifts', id)
    const s = toShift(await tx.get(ref))
    if (taken(s) >= s.seats) throw new AdminError('Alle Plätze sind belegt. Trag jemanden aus oder gib dem Tag mehr Plätze.')
    tx.update(ref, new FieldPath('people', key), { name, at: serverTimestamp() })
  })
}

export async function removePerson(id: string, key: string) {
  await updateDoc(doc(await online(), 'shifts', id), new FieldPath('people', key), deleteField())
}

export async function setLeads(id: string, chief: string | null, deputy: string | null) {
  await updateDoc(doc(await online(), 'shifts', id), { chief, deputy, leadsCustom: true })
}

/** Einen Tag abweichend setzen. Ab dann lässt syncDays ihn in Ruhe. */
export async function overrideDay(id: string, fields: Pick<ShiftTemplate, 'title' | 'note' | 'seats' | 'timeText' | 'startAt' | 'endAt' | 'opensAt' | 'closesAt'>, cancelled: boolean) {
  const db = await online()
  const { title, note, seats, timeText, startAt, endAt, opensAt, closesAt } = fields
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'shifts', id)
    const n = taken(toShift(await tx.get(ref)))
    if (n > seats) throw new AdminError(`Es sind schon ${n} Leute eingetragen. Trag erst jemanden aus, dann kannst du die Plätze senken.`)
    tx.update(ref, { title, note, seats, timeText, startAt, endAt, opensAt, closesAt, cancelled, custom: true })
  })
}

export async function resetDay(s: Shift, task: Task, cfg: AppConfig) {
  const db = await online()
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'shifts', s.id)
    const want = planDay(task, s.date, cfg)
    want.seats = Math.max(want.seats, taken(toShift(await tx.get(ref))))
    tx.update(ref, { ...want, cancelled: false, custom: false, leadsCustom: false })
  })
}

// ---------- Verein ----------

export async function readCode(): Promise<string> {
  const { db } = await backend('admin')
  return String((await getDoc(doc(db, 'secrets', 'access'))).data()?.code ?? '')
}

export async function saveCode(code: string) {
  await setDoc(doc(await online(), 'secrets', 'access'), { code })
}

export async function createInvite(): Promise<string> {
  const code = suggestCode()
  await setDoc(doc(await online(), 'invites', code), { until: Timestamp.fromMillis(Date.now() + 7 * 86400000) })
  return code
}

export async function removeInvite(code: string) {
  await deleteDoc(doc(await online(), 'invites', code))
}

export async function removeAdmin(uid: string) {
  await deleteDoc(doc(await online(), 'admins', uid))
}

export async function loadShifts(from: string, to: string): Promise<Shift[]> {
  const snap = await getDocsFromServer(query(collection(await online(), 'shifts'), where('date', '>=', from), where('date', '<=', to)))
  return snap.docs.map(toShift).sort(byDay)
}

export const loadAllShifts = () => loadShifts('0000-00-00', '9999-99-99')

/** Überschreibt alles, was in der Sicherung steht. Tage, die dort fehlen, bleiben. */
export async function restoreBackup(b: Backup) {
  const db = await online()
  await writeAll(db, [
    ...b.tasks.map((t): Write => ({ ref: doc(db, 'tasks', t.id), data: bare(t), mode: 'set' })),
    ...b.shifts.map(({ id, ...s }): Write => ({ ref: doc(db, 'shifts', id), data: s, mode: 'set' })),
    { ref: doc(db, 'config', 'app'), data: { ...b.config }, mode: 'set' },
  ])
}

/** Heute und die nächsten 7 Tage zum Ausprobieren, so weit reicht auch die Übernahme für Helfer. */
export async function startTest(cfg: AppConfig, tasks: Task[]): Promise<SyncResult> {
  const from = dateKey(new Date())
  const test = { from, to: addDays(from, SERIES_DAYS) }
  if (test.to >= cfg.seasonStart && from <= cfg.seasonEnd) throw new AdminError('Dafür ist der Ramadan zu nah. Der Testbetrieb geht nur, wenn noch mehr als eine Woche Zeit ist.')
  await updateDoc(doc(await online(), 'config', 'app'), { test })
  return syncDays({ ...cfg, test }, tasks)
}

/** Löscht die Testtage samt Einträgen. Der Ramadan selbst bleibt unberührt. */
export async function endTest(cfg: AppConfig) {
  const db = await online()
  const days = testDays(cfg)
  if (days.length) {
    const snap = await getDocsFromServer(query(collection(db, 'shifts'), where('date', '>=', days[0]), where('date', '<=', days.at(-1))))
    await writeAll(db, snap.docs.filter((d) => days.includes(d.data().date)).map((d): Write => ({ ref: d.ref, mode: 'delete' })))
  }
  await updateDoc(doc(db, 'config', 'app'), { test: deleteField() })
}

/** Namen aus vergangenen Tagen und die Geräteliste löschen. Kommende Tage bleiben, wie sie sind. */
export async function deleteNames(cfg: AppConfig, tasks: Task[]): Promise<{ days: number; devices: number }> {
  const db = await online()
  const today = dateKey(new Date())
  const past = (await getDocsFromServer(query(collection(db, 'shifts'), where('date', '<', today)))).docs.map(toShift)
    .filter((s) => taken(s) || s.chief || s.deputy)
  const members = (await getDocsFromServer(collection(db, 'members'))).docs
  const over = today > cfg.seasonEnd
  await writeAll(db, [
    ...past.map((s): Write => ({ ref: doc(db, 'shifts', s.id), data: { people: {}, chief: null, deputy: null }, mode: 'update' })),
    ...members.map((m): Write => ({ ref: m.ref, mode: 'delete' })),
    ...(over ? tasks.filter((t) => t.chief || t.deputy).map((t): Write => ({ ref: doc(db, 'tasks', t.id), data: { chief: null, deputy: null }, mode: 'update' })) : []),
    ...(over ? [{ ref: doc(db, 'config', 'app'), data: { namesDeletedFor: cfg.seasonEnd }, mode: 'update' } satisfies Write] : []),
  ])
  return { days: past.length, devices: members.length }
}


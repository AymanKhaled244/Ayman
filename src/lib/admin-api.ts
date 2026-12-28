import { FirebaseError } from 'firebase/app'
import { EmailAuthProvider, onAuthStateChanged, reauthenticateWithCredential, signInWithEmailAndPassword, signOut, updatePassword } from 'firebase/auth'
import {
  type DocumentReference, type Firestore, FieldPath, collection, deleteDoc, deleteField, doc, getDocFromServer, getDocsFromServer,
  limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore'
import { type Backup, BackupError } from './export'
import { type Backend, backend, toNote, toShift } from './firebase'
import { PROBLEM_TEXT, problemOf } from './helper-api'
import { CALENDAR } from './mawaqit'
import { DEFAULT_CLOSES, DEFAULT_OPENS, SERIES_DAYS, type ShiftTemplate, planDay, shiftId, taken, testDays } from './schedule'
import { addDays, dateKey, eachDay } from './time'
import type { AppConfig, Message, Shift, Task, TimeRef } from './types'

/** Fehler mit fertigem Text für die Oberfläche. */
export class AdminError extends Error {}

const AUTH_TEXT: Record<string, string> = {
  'auth/invalid-credential': 'Das Passwort stimmt nicht.',
  'auth/wrong-password': 'Das Passwort stimmt nicht.',
  'auth/user-not-found': 'Das Passwort stimmt nicht.',
  'auth/too-many-requests': 'Zu viele Versuche. Warte ein paar Minuten und versuch es noch mal.',
  'auth/operation-not-allowed': 'Die Anmeldung ist in Firebase noch nicht eingeschaltet.',
}

export function textOf(e: unknown): string {
  if (e instanceof AdminError || e instanceof BackupError) return e.message
  if (e instanceof FirebaseError && AUTH_TEXT[e.code]) return AUTH_TEXT[e.code]!
  return PROBLEM_TEXT[problemOf(e)]
}

// ---------- Anmeldung ----------

export type Access = { kind: 'out' } | { kind: 'admin'; uid: string }

/** Ein Konto für die ganze Leitung. Die Adresse ist kein Geheimnis und empfängt keine Post, geprüft wird das Passwort bei Google. */
export const leitungMail = (project: string) => `leitung@${project}.web.app`

/** Startet ein Live-Abo und meldet auch Fehler vor dem Abo (Konfiguration fehlt, offline). */
async function live(start: (b: Backend) => () => void, fail: (text: string) => void): Promise<() => void> {
  try {
    return start(await backend('admin'))
  } catch (e) {
    fail(textOf(e))
    return () => {}
  }
}

/** Zur Leitung gehört, wessen Konto in /admins steht. Nach einer Passwortänderung meldet Google die anderen Geräte ab. */
export const watchAccess = (cb: (a: Access) => void, fail: (text: string) => void) =>
  live(({ auth: a, db }) => {
    let stop = () => {}
    const off = onAuthStateChanged(a, (user) => {
      stop()
      stop = () => {}
      if (!user) return cb({ kind: 'out' })
      stop = onSnapshot(
        doc(db, 'admins', user.uid), { includeMetadataChanges: true },
        (s) => {
          if (s.exists()) cb({ kind: 'admin', uid: user.uid })
          else if (!s.metadata.fromCache) void signOut(a)
        },
        (e) => fail(textOf(e)),
      )
    })
    return () => { off(); stop() }
  }, fail)

export async function login(password: string) {
  const { auth, project } = await backend('admin')
  await signInWithEmailAndPassword(auth, leitungMail(project), password)
}

export const PASSWORD_MIN = 12

export async function changePassword(old: string, next: string) {
  const { auth, project } = await backend('admin')
  await reauthenticateWithCredential(auth.currentUser!, EmailAuthProvider.credential(leitungMail(project), old))
  await updatePassword(auth.currentUser!, next)
}

export async function logout() {
  await signOut((await backend('admin')).auth)
}

// ---------- Live-Daten ----------

/** `namesDeletedFor` merkt sich, für welchen Ramadan die Namen schon gelöscht sind. Dann entfällt die Erinnerung. */
export type AdminConfig = AppConfig & { namesDeletedFor?: string }

const byDay = (a: Shift, b: Shift) => a.date.localeCompare(b.date) || a.order - b.order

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
const hasNames = (s: Shift) => taken(s) > 0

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

const ISHA: TimeRef = { kind: 'prayer', prayer: 'isha', offset: 0 }
const IFTAR: TimeRef = { kind: 'prayer', prayer: 'maghrib', offset: 0 }
const ALL_DAY: TimeRef = { kind: 'text', text: 'Ganzer Tag' }

const START: { id: string; title: string; seats: number; note?: string; start?: TimeRef }[] = [
  { id: 'parken', title: 'Parken', seats: 2, start: ISHA },
  { id: 'ordner', title: 'Ordner', seats: 10, note: 'Einteilung vor Ort', start: ISHA },
  { id: 'essen', title: 'Essen', seats: 6, start: IFTAR },
  { id: 'staubsaugen', title: 'Staubsaugen', seats: 2, start: { kind: 'text', text: 'Nach Isha' } },
  { id: 'video', title: 'Video', seats: 1, start: ALL_DAY },
  { id: 'aufpasser', title: 'Aufpasser', seats: 2, start: ALL_DAY },
]

const NONE = { kind: 'none' } as const
const START_TASKS: Task[] = START.map((t, order) => ({
  note: '', start: NONE, end: NONE, opens: DEFAULT_OPENS, closes: DEFAULT_CLOSES, ...t, order,
}))

const bare = ({ id: _, ...rest }: Task) => rest

export type TaskDraft = Omit<Task, 'id' | 'order'>

export interface Area { id: string; label: string; name: string; url: string; people?: string; look?: string }

/** Alle Webseiten, die diese Leitung steuert */
export const watchAreas = (cb: (a: Area[]) => void, fail: (text: string) => void) =>
  live(({ db }) => onSnapshot(
    collection(db, 'areas'),
    (s) => { if (!s.empty || !s.metadata.fromCache) cb(s.docs.map((d) => ({ ...d.data(), id: d.id }) as Area & { order: number }).sort((a, b) => a.order - b.order)) },
    (e) => fail(textOf(e)),
  ), fail)

export type Office = ReturnType<typeof officeOf>

/** Alle Funktionen der Leitung für genau eine Webseite. Ein Wechsel mitten in einer Aktion kann so nie auf der falschen Seite landen. */
export function officeOf(area: string) {
  const ref = (db: Firestore, ...path: string[]) => doc(db, 'areas', area, ...path)
  const list = (db: Firestore, name: string) => collection(db, 'areas', area, name)

  /** null heißt: noch nie eingerichtet. Offline ohne Zwischenspeicher meldet die Funktion nichts. */
  const watchAdminConfig = (cb: (c: AdminConfig | null) => void, fail: (text: string) => void) =>
    live(({ db }) => onSnapshot(
      ref(db, 'config', 'app'), { includeMetadataChanges: true },
      (s) => { if (s.exists()) cb(s.data() as AdminConfig); else if (!s.metadata.fromCache) cb(null) },
      (e) => fail(textOf(e)),
    ), fail)

  const watchTasks = (cb: (t: Task[]) => void, fail: (text: string) => void) =>
    live(({ db }) => onSnapshot(
      list(db, 'tasks'),
      (s) => cb(s.docs.map((d) => ({ ...(d.data() as Task), id: d.id })).sort((a, b) => a.order - b.order)),
      (e) => fail(textOf(e)),
    ), fail)

  const watchAdminShifts = (from: string, to: string, cb: (s: Shift[]) => void, fail: (text: string) => void) =>
    live(({ db }) => onSnapshot(
      query(list(db, 'shifts'), where('date', '>=', from), where('date', '<=', to)), { includeMetadataChanges: true },
      // Leerer Zwischenspeicher heißt "noch nicht geladen", nicht "keine Aufgaben"
      (s) => { if (!s.empty || !s.metadata.fromCache) cb(s.docs.map(toShift).sort(byDay)) },
      (e) => fail(textOf(e)),
    ), fail)

  // ---------- Schreiben in kleinen Paketen ----------

  // ---------- Tage erzeugen ----------

  async function syncOnce(cfg: AppConfig, tasks: Task[], only?: string): Promise<SyncResult> {
    const db = await online()
    const today = dateKey(new Date())
    const col = list(db, 'shifts')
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
        const diff = Object.fromEntries(Object.entries(want).filter(([k, v]) => !same(v, have[k as keyof Shift])))
        if (Object.keys(diff).length) updates.push({ ref: doc(col, id), data: diff, mode: 'update' })
      }
    }

    // Anlegen nur, wenn das Dokument wirklich noch fehlt: Ein zweiter Admin könnte gerade dasselbe tun.
    for (const part of chunks(missing)) {
      result.created += await runTransaction(db, async (tx) => {
        const found = await Promise.all(part.map((m) => tx.get(doc(col, m.id))))
        const fresh = part.filter((_, i) => !found[i]!.exists())
        for (const m of fresh) tx.set(doc(col, m.id), { ...m.data, people: {}, cancelled: false, custom: false })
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
  async function syncDays(cfg: AppConfig, tasks: Task[], only?: string): Promise<SyncResult> {
    try {
      return await syncOnce(cfg, tasks, only)
    } catch (e) {
      // Trägt sich währenddessen jemand auf den letzten Platz ein, lehnen die Rules das Paket ab. Dann mit frischem Stand.
      const p = problemOf(e)
      if (p === 'offline' || p === 'quota' || e instanceof AdminError) throw e
      return syncOnce(cfg, tasks, only)
    }
  }

  // ---------- Einrichtung ----------

  /** Ein Paket für alles, damit nach einem Abbruch nichts Halbes übrig bleibt. Danach entstehen die Tage. */
  async function setUp(from: Pick<AppConfig, 'seasonStart' | 'seasonEnd' | 'prayer'>, tasks: Task[] = START_TASKS): Promise<SyncResult> {
    const db = await online()
    if ((await getDocFromServer(ref(db, 'config', 'app'))).exists()) throw new AdminError('Der Helferplan ist schon eingerichtet. Lade die Seite neu.')
    const cfg: AppConfig = { seasonStart: from.seasonStart, seasonEnd: from.seasonEnd, prayer: from.prayer, calendar: CALENDAR }
    await writeAll(db, [
      ...tasks.map((t): Write => ({ ref: ref(db, 'tasks', t.id), data: bare(t), mode: 'set' })),
      { ref: ref(db, 'config', 'app'), data: { ...cfg }, mode: 'set' },
    ])
    return syncDays(cfg, tasks)
  }

  /** Einstellungen und Aufgaben frisch vom Server */
  async function readPlan(): Promise<{ cfg: AdminConfig | null; tasks: Task[] }> {
    const db = await online()
    const [c, t] = await Promise.all([getDocFromServer(ref(db, 'config', 'app')), getDocsFromServer(list(db, 'tasks'))])
    return { cfg: c.exists() ? (c.data() as AdminConfig) : null, tasks: t.docs.map((d) => ({ ...(d.data() as Task), id: d.id })).sort((a, b) => a.order - b.order) }
  }

  /** Neue Gebetszeiten in alle kommenden Tage übernehmen */
  async function takeCalendar(cfg: AppConfig, tasks: Task[]) {
    await syncDays(cfg, tasks)
    await updateDoc(ref(await online(), 'config', 'app'), { calendar: CALENDAR })
  }

  // ---------- Aufgaben und Zeitraum ----------

  async function saveTask(cfg: AppConfig, tasks: Task[], draft: TaskDraft, id?: string): Promise<SyncResult> {
    const db = await online()
    const target = id ? ref(db, 'tasks', id) : doc(list(db, 'tasks'))
    const old = tasks.find((t) => t.id === id)
    const task: Task = { ...draft, id: target.id, order: old?.order ?? Math.max(-1, ...tasks.map((t) => t.order)) + 1 }
    await setDoc(target, bare(task))
    return syncDays(cfg, [task], task.id)
  }

  async function saveOrder(cfg: AppConfig, ordered: Task[]): Promise<SyncResult> {
    const db = await online()
    const next = ordered.map((t, order) => ({ ...t, order }))
    await writeAll(db, next.map((t): Write => ({ ref: ref(db, 'tasks', t.id), data: { order: t.order }, mode: 'update' })))
    return syncDays(cfg, next)
  }

  async function futureOf(db: Firestore, taskId: string) {
    const today = dateKey(new Date())
    const snap = await getDocsFromServer(query(list(db, 'shifts'), where('taskId', '==', taskId)))
    return snap.docs.map(toShift).filter((s) => s.date >= today)
  }

  async function futureEntries(taskId: string): Promise<number> {
    return (await futureOf(await online(), taskId)).reduce((n, s) => n + taken(s), 0)
  }

  /** Vergangene Tage bleiben für die Übersicht stehen. */
  async function deleteTask(taskId: string) {
    const db = await online()
    await deleteDoc(ref(db, 'tasks', taskId))
    await writeAll(db, (await futureOf(db, taskId)).map((s): Write => ({ ref: ref(db, 'shifts', s.id), mode: 'delete' })))
  }

  async function saveConfig(cfg: AppConfig, tasks: Task[]): Promise<SyncResult> {
    const db = await online()
    if (cfg.test && cfg.test.to >= cfg.seasonStart && cfg.test.from <= cfg.seasonEnd) throw new AdminError('In diesem Zeitraum läuft noch der Testbetrieb. Beende ihn zuerst.')
    await setDoc(ref(db, 'config', 'app'), { seasonStart: cfg.seasonStart, seasonEnd: cfg.seasonEnd, prayer: cfg.prayer }, { merge: true })
    return syncDays(cfg, tasks)
  }

  // ---------- Ein Tag ----------

  async function addPerson(id: string, name: string) {
    const db = await online()
    const key = 'a_' + [...crypto.getRandomValues(new Uint8Array(10))].map((b) => b.toString(16).padStart(2, '0')).join('')
    await runTransaction(db, async (tx) => {
      const day = ref(db, 'shifts', id)
      const s = toShift(await tx.get(day))
      if (taken(s) >= s.seats) throw new AdminError('Alle Plätze sind belegt. Trag jemanden aus oder gib dem Tag mehr Plätze.')
      tx.update(day, new FieldPath('people', key), { name, at: serverTimestamp() })
    })
  }

  async function removePerson(id: string, key: string) {
    await updateDoc(ref(await online(), 'shifts', id), new FieldPath('people', key), deleteField())
  }

  /** Einen Tag abweichend setzen. Ab dann lässt syncDays ihn in Ruhe. */
  async function overrideDay(id: string, fields: Pick<ShiftTemplate, 'title' | 'note' | 'seats' | 'timeText' | 'startAt' | 'endAt' | 'opensAt' | 'closesAt'>, cancelled: boolean) {
    const db = await online()
    const { title, note, seats, timeText, startAt, endAt, opensAt, closesAt } = fields
    await runTransaction(db, async (tx) => {
      const day = ref(db, 'shifts', id)
      const n = taken(toShift(await tx.get(day)))
      if (n > seats) throw new AdminError(`Es sind schon ${n} Leute eingetragen. Trag erst jemanden aus, dann kannst du die Plätze senken.`)
      tx.update(day, { title, note, seats, timeText, startAt, endAt, opensAt, closesAt, cancelled, custom: true })
    })
  }

  async function resetDay(s: Shift, task: Task, cfg: AppConfig) {
    const db = await online()
    await runTransaction(db, async (tx) => {
      const day = ref(db, 'shifts', s.id)
      const want = planDay(task, s.date, cfg)
      want.seats = Math.max(want.seats, taken(toShift(await tx.get(day))))
      tx.update(day, { ...want, cancelled: false, custom: false })
    })
  }

  // ---------- Verein ----------

  async function loadShifts(from: string, to: string): Promise<Shift[]> {
    const snap = await getDocsFromServer(query(list(await online(), 'shifts'), where('date', '>=', from), where('date', '<=', to)))
    return snap.docs.map(toShift).sort(byDay)
  }

  const loadAllShifts = () => loadShifts('0000-00-00', '9999-99-99')

  /** Überschreibt alles, was in der Sicherung steht. Tage, die dort fehlen, bleiben. */
  async function restoreBackup(b: Backup) {
    const db = await online()
    await writeAll(db, [
      ...b.tasks.map((t): Write => ({ ref: ref(db, 'tasks', t.id), data: bare(t), mode: 'set' })),
      ...b.shifts.map(({ id, ...s }): Write => ({ ref: ref(db, 'shifts', id), data: s, mode: 'set' })),
      { ref: ref(db, 'config', 'app'), data: { ...b.config }, mode: 'set' },
    ])
  }

  /** Heute und die nächsten 7 Tage zum Ausprobieren, so weit reicht auch die Übernahme für Helfer. */
  async function startTest(cfg: AppConfig, tasks: Task[]): Promise<SyncResult> {
    const from = dateKey(new Date())
    const test = { from, to: addDays(from, SERIES_DAYS) }
    if (test.to >= cfg.seasonStart && from <= cfg.seasonEnd) throw new AdminError('Dafür ist der Ramadan zu nah. Der Testbetrieb geht nur, wenn noch mehr als eine Woche Zeit ist.')
    await updateDoc(ref(await online(), 'config', 'app'), { test })
    return syncDays({ ...cfg, test }, tasks)
  }

  /** Löscht die Testtage samt Einträgen. Der Ramadan selbst bleibt unberührt. */
  async function endTest(cfg: AppConfig) {
    const db = await online()
    const days = testDays(cfg)
    if (days.length) {
      const snap = await getDocsFromServer(query(list(db, 'shifts'), where('date', '>=', days[0]), where('date', '<=', days.at(-1))))
      await writeAll(db, snap.docs.filter((d) => days.includes(d.data().date)).map((d): Write => ({ ref: d.ref, mode: 'delete' })))
    }
    await updateDoc(ref(db, 'config', 'app'), { test: deleteField() })
  }

  /** Namen aus vergangenen Tagen und die Geräteliste löschen. Kommende Tage bleiben, wie sie sind. */
  async function deleteNames(cfg: AppConfig): Promise<{ days: number; devices: number }> {
    const db = await online()
    const today = dateKey(new Date())
    const past = (await getDocsFromServer(query(list(db, 'shifts'), where('date', '<', today)))).docs.map(toShift)
      .filter((s) => taken(s))
    const members = (await getDocsFromServer(list(db, 'members'))).docs
    const over = today > cfg.seasonEnd
    await writeAll(db, [
      ...past.map((s): Write => ({ ref: ref(db, 'shifts', s.id), data: { people: {} }, mode: 'update' })),
      ...members.map((m): Write => ({ ref: m.ref, mode: 'delete' })),
      ...(over ? [{ ref: ref(db, 'config', 'app'), data: { namesDeletedFor: cfg.seasonEnd }, mode: 'update' } satisfies Write] : []),
    ])
    return { days: past.length, devices: members.length }
  }

  // ---------- Wichtig und Feedback ----------

  const watchTexts = (name: 'messages' | 'feedback', cb: (m: Message[]) => void, fail: (text: string) => void) =>
    live(({ db }) => onSnapshot(query(list(db, name), orderBy('at', 'desc'), limit(200)), (s) => cb(s.docs.map(toNote)), (e) => fail(textOf(e))), fail)

  /** Ohne `id` neu. Beim Bearbeiten bleibt das Datum stehen. */
  async function saveMessage(text: string, id?: string) {
    const db = await online()
    if (id) await updateDoc(ref(db, 'messages', id), { text })
    else await setDoc(doc(list(db, 'messages')), { text, at: serverTimestamp() })
  }

  async function removeText(name: 'messages' | 'feedback', id: string) {
    await deleteDoc(ref(await online(), name, id))
  }

  return {
    watchAdminConfig, watchTasks, watchAdminShifts, syncDays, setUp, readPlan, takeCalendar, saveTask, saveOrder, futureEntries, deleteTask, saveConfig, addPerson, removePerson, overrideDay, resetDay, loadShifts, loadAllShifts, restoreBackup, startTest, endTest, deleteNames, watchTexts, saveMessage, removeText,
  }
}

/** Nach dem Login: neue Webseiten bekommen Zeitraum und Aufgaben der ersten, geänderte Gebetszeiten kommen in alle Tage. */
export async function prepare(areas: Area[]) {
  if (!areas[0] || !navigator.onLine) return
  const first = await officeOf(areas[0].id).readPlan()
  for (const a of areas) {
    const office = officeOf(a.id)
    const { cfg, tasks } = a === areas[0] ? first : await office.readPlan()
    if (cfg && cfg.calendar !== CALENDAR) await office.takeCalendar(cfg, tasks)
    if (!cfg && first.cfg) await office.setUp(first.cfg, first.tasks)
  }
}

import { FirebaseError } from 'firebase/app'
import { signInAnonymously } from 'firebase/auth'
import {
  type DocumentSnapshot, FieldPath, collection, deleteField, doc, getDocFromServer, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, where, writeBatch,
} from 'firebase/firestore'
import { type Backend, backend, site, toNote, toShift } from './firebase'
import { taken } from './schedule'
import type { AppConfig, Message, Note, Shift } from './types'

export type Problem = 'tooFast' | 'full' | 'closed' | 'already' | 'offline' | 'denied' | 'quota' | 'config' | 'unknown'

export class HelperError extends Error {
  constructor(public problem: Problem) { super(problem) }
}

export const PROBLEM_TEXT: Record<Problem, string> = {
  tooFast: 'Du hast gerade erst etwas geschrieben. In 10 Minuten geht der nächste Zettel.',
  full: 'Jemand war schneller. Alle Plätze sind belegt.',
  closed: 'Das Eintragen ist gerade geschlossen.',
  already: 'Du bist hier schon eingetragen.',
  offline: 'Keine Verbindung. Prüf dein Internet und versuch es noch mal.',
  denied: 'Das hat nicht geklappt. Lade die Seite neu und versuch es noch mal.',
  quota: 'Heute waren zu viele Zugriffe. Melde dich direkt bei der Leitung.',
  config: 'Die Seite ist noch nicht fertig eingerichtet. Sag bitte der Leitung Bescheid.',
  unknown: 'Da ist etwas schiefgegangen. Versuch es noch mal.',
}

export function problemOf(e: unknown): Problem {
  if (e instanceof HelperError) return e.problem
  if (e instanceof FirebaseError) {
    if (e.code === 'permission-denied') return 'denied'
    if (e.code === 'unavailable' || e.code === 'auth/network-request-failed') return 'offline'
    if (e.code === 'resource-exhausted' || e.code === 'auth/too-many-requests') return 'quota'
  }
  if (e instanceof Error && e.message === 'config') return 'config'
  return navigator.onLine ? 'unknown' : 'offline'
}

/** "amina khalil" wird zu "Amina K.", "Amina" bleibt "Amina". Mehr vom Nachnamen verlässt das Gerät nicht. */
export function displayName(full: string): string {
  const words = full.normalize('NFC').replace(/[.,]/g, ' ').trim().split(/\s+/).filter(Boolean).map((w) => w[0]!.toLocaleUpperCase('de') + w.slice(1))
  const last = words.length > 1 ? words.pop()! : ''
  return `${words.join(' ')}${last && ` ${[...last][0]}.`}`
}
export const NAME_RE = /^\p{L}[\p{L}\p{M} '’-]{0,29}( \p{L}\.)?$/u

/** Alles liegt im Bereich dieser Webseite. */
const ref = (db: Backend['db'], ...path: string[]) => doc(db, 'areas', site().area, ...path)
const list = (db: Backend['db'], name: string) => collection(db, 'areas', site().area, name)

async function uid(who: 'helper' | 'note' = 'helper'): Promise<string> {
  const { auth } = await backend(who)
  await auth.authStateReady()
  return (auth.currentUser ?? (await signInAnonymously(auth)).user).uid
}

export interface Member { uid: string; name: string }

/** Meldet null, solange dieses Gerät keinen Namen gespeichert hat. */
export async function watchMember(cb: (m: Member | null) => void, fail: (p: Problem) => void): Promise<() => void> {
  const { db } = await backend('helper')
  const id = await uid()
  return onSnapshot(
    ref(db, 'members', id),
    { includeMetadataChanges: true },
    // Ein lokal gespeicherter, aber noch nicht bestätigter Name zählt nicht.
    (s) => { if (!s.metadata.hasPendingWrites) cb(s.exists() ? { uid: id, name: String(s.data().name) } : null) },
    (e) => fail(problemOf(e)),
  )
}

/** Namen speichern, beim ersten Mal und beim Ändern. */
export async function saveName(name: string): Promise<void> {
  const { db } = await backend('helper')
  try {
    await setDoc(ref(db, 'members', await uid()), { name, consent: true, at: serverTimestamp() })
  } catch (e) {
    throw new HelperError(problemOf(e))
  }
}

export async function watchConfig(cb: (c: AppConfig | null) => void, fail: (p: Problem) => void) {
  const { db } = await backend('helper')
  return onSnapshot(ref(db, 'config', 'app'), (s) => cb(s.exists() ? (s.data() as AppConfig) : null), (e) => fail(problemOf(e)))
}

export async function watchShifts(from: string, to: string, cb: (s: Shift[], fromCache: boolean) => void, fail: (p: Problem) => void) {
  const { db } = await backend('helper')
  const q = query(list(db, 'shifts'), where('date', '>=', from), where('date', '<=', to))
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (s) => cb(s.docs.map(toShift).sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order), s.metadata.fromCache),
    (e) => fail(problemOf(e)),
  )
}

/**
 * Eintragen als Transaktion. `via` ist der heutige Einsatz, wenn sich jemand gleich für die nächsten Tage festlegt.
 * Die Rules prüfen Platz, Zeitfenster und Namen noch einmal auf dem Server.
 */
export async function signUp(shiftId: string, name: string, via?: string): Promise<void> {
  const { db } = await backend('helper')
  const id = await uid()
  const shift = ref(db, 'shifts', shiftId)
  const check = (snap: DocumentSnapshot) => {
    if (!snap.exists()) throw new HelperError('denied')
    const s = toShift(snap)
    if (s.people[id]) throw new HelperError('already')
    if (s.cancelled || new Date() >= s.closesAt) throw new HelperError('closed')
    if (taken(s) >= s.seats) throw new HelperError('full')
  }
  const attempt = () => runTransaction(db, async (tx) => {
    check(await tx.get(shift))
    tx.update(shift, new FieldPath('people', id), { name, at: serverTimestamp(), ...(via ? { via } : {}) })
  })
  try {
    try {
      await attempt()
    } catch (e) {
      if (problemOf(e) !== 'denied' || e instanceof HelperError) throw e
      // Der Server hat abgelehnt, meist weil jemand schneller war. Nachsehen, woran es lag, sonst einmal wiederholen.
      check(await getDocFromServer(shift))
      await attempt()
    }
  } catch (e) {
    throw new HelperError(problemOf(e))
  }
}

export async function signOff(shiftId: string): Promise<void> {
  const { db } = await backend('helper')
  const id = await uid()
  try {
    await runTransaction(db, async (tx) => {
      const shift = ref(db, 'shifts', shiftId)
      const snap = await tx.get(shift)
      if (!snap.exists() || !toShift(snap).people[id]) return
      if (new Date() >= toShift(snap).closesAt) throw new HelperError('closed')
      tx.update(shift, new FieldPath('people', id), deleteField())
    })
  } catch (e) {
    throw new HelperError(problemOf(e))
  }
}

// ---------- Wichtig und Feedback ----------

export async function watchMessages(cb: (m: Message[]) => void, fail: (p: Problem) => void) {
  const { db } = await backend('helper')
  return onSnapshot(query(list(db, 'messages'), orderBy('at', 'desc'), limit(20)), (s) => cb(s.docs.map(toNote)), (e) => fail(problemOf(e)))
}

export const NOTE_MAX = 100
/** Steht genauso in firestore.rules. */
export const NOTE_EVERY_MIN = 10

export async function watchNotes(cb: (n: Note[]) => void, fail: (p: Problem) => void) {
  const { db } = await backend('helper')
  return onSnapshot(query(list(db, 'feedback'), orderBy('at', 'desc'), limit(100)), (s) => cb(s.docs.map(toNote)), (e) => fail(problemOf(e)))
}

/** Anonym: eigene Kennung ohne Namen, der Zettel enthält nur Text und Zeit. */
export async function postNote(text: string): Promise<void> {
  try {
    const { db } = await backend('note')
    const id = await uid('note')
    const note = doc(list(db, 'feedback'))
    const batch = writeBatch(db)
    batch.set(note, { text, at: serverTimestamp() })
    batch.set(ref(db, 'brakes', id), { note: note.id, at: serverTimestamp() })
    await batch.commit()
  } catch (e) {
    throw new HelperError(problemOf(e) === 'denied' ? 'tooFast' : problemOf(e))
  }
}

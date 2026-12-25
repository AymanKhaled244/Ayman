import { FirebaseError } from 'firebase/app'
import { signInAnonymously } from 'firebase/auth'
import {
  type DocumentSnapshot, FieldPath, collection, deleteField, doc, getDocFromServer, onSnapshot, query, runTransaction, serverTimestamp, setDoc, where,
} from 'firebase/firestore'
import { backend, toShift } from './firebase'
import { taken } from './schedule'
import type { AppConfig, Shift } from './types'

export type Problem = 'code' | 'full' | 'closed' | 'already' | 'offline' | 'denied' | 'quota' | 'config' | 'unknown'

export class HelperError extends Error {
  constructor(public problem: Problem) { super(problem) }
}

export const PROBLEM_TEXT: Record<Problem, string> = {
  code: 'Dieser Code stimmt nicht. Frag das Orga-Team nach dem aktuellen Vereinscode.',
  full: 'Jemand war schneller. Alle Plätze sind belegt.',
  closed: 'Das Eintragen ist gerade geschlossen.',
  already: 'Du bist hier schon eingetragen.',
  offline: 'Keine Verbindung. Prüf dein Internet und versuch es noch mal.',
  denied: 'Das hat nicht geklappt. Lade die Seite neu und versuch es noch mal.',
  quota: 'Heute waren zu viele Zugriffe. Melde dich direkt beim Orga-Team.',
  config: 'Die Seite ist noch nicht fertig eingerichtet. Sag bitte dem Orga-Team Bescheid.',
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

/** "Dattel Laterne 482" und "dattel-laterne-482" sind derselbe Code. */
export const normalizeCode = (c: string) => c.trim().toLowerCase().replace(/[\s-]+/g, '-')

/** Vorname plus erster Buchstabe des Nachnamens: "Amina K." */
export function displayName(first: string, last: string): string {
  const f = first.normalize('NFC').trim().replace(/\s+/g, ' ')
  const l = [...last.normalize('NFC').trim()][0] ?? ''
  return `${f} ${l.toUpperCase()}.`
}
export const NAME_RE = /^\p{L}[\p{L}\p{M} '’-]{0,29} \p{L}\.$/u

async function uid(): Promise<string> {
  const { auth } = await backend('helper')
  await auth.authStateReady()
  return (auth.currentUser ?? (await signInAnonymously(auth)).user).uid
}

export interface Member { uid: string; name: string }

/** Meldet null, solange dieses Gerät keinen Code bestätigt hat. */
export async function watchMember(cb: (m: Member | null) => void, fail: (p: Problem) => void): Promise<() => void> {
  const { db } = await backend('helper')
  const id = await uid()
  return onSnapshot(
    doc(db, 'members', id),
    { includeMetadataChanges: true },
    // Ein lokal gespeicherter, aber noch nicht bestätigter Code zählt nicht.
    (s) => { if (!s.metadata.hasPendingWrites) cb(s.exists() ? { uid: id, name: String(s.data().name) } : null) },
    (e) => fail(problemOf(e)),
  )
}

/** Code bestätigen und Namen speichern. Die Rules vergleichen den Code, die App bekommt ihn nie zu sehen. */
export async function enter(code: string, name: string): Promise<void> {
  const { db } = await backend('helper')
  try {
    await setDoc(doc(db, 'members', await uid()), { code: normalizeCode(code), name, consent: true, at: serverTimestamp() })
  } catch (e) {
    throw new HelperError(problemOf(e) === 'denied' ? 'code' : problemOf(e))
  }
}

export async function rename(name: string): Promise<void> {
  const { db } = await backend('helper')
  await setDoc(doc(db, 'members', await uid()), { name, at: serverTimestamp() }, { merge: true })
}

export async function watchConfig(cb: (c: AppConfig | null) => void, fail: (p: Problem) => void) {
  const { db } = await backend('helper')
  return onSnapshot(doc(db, 'config', 'app'), (s) => cb(s.exists() ? (s.data() as AppConfig) : null), (e) => fail(problemOf(e)))
}

export async function watchShifts(from: string, to: string, cb: (s: Shift[], fromCache: boolean) => void, fail: (p: Problem) => void) {
  const { db } = await backend('helper')
  const q = query(collection(db, 'shifts'), where('date', '>=', from), where('date', '<=', to))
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
  const ref = doc(db, 'shifts', shiftId)
  const check = (snap: DocumentSnapshot) => {
    if (!snap.exists()) throw new HelperError('denied')
    const s = toShift(snap)
    if (s.people[id]) throw new HelperError('already')
    if (s.cancelled || new Date() >= s.closesAt) throw new HelperError('closed')
    if (taken(s) >= s.seats) throw new HelperError('full')
  }
  const attempt = () => runTransaction(db, async (tx) => {
    check(await tx.get(ref))
    tx.update(ref, new FieldPath('people', id), { name, at: serverTimestamp(), ...(via ? { via } : {}) })
  })
  try {
    try {
      await attempt()
    } catch (e) {
      if (problemOf(e) !== 'denied' || e instanceof HelperError) throw e
      // Der Server hat abgelehnt, meist weil jemand schneller war. Nachsehen, woran es lag, sonst einmal wiederholen.
      check(await getDocFromServer(ref))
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
      const ref = doc(db, 'shifts', shiftId)
      const snap = await tx.get(ref)
      if (!snap.exists() || !toShift(snap).people[id]) return
      if (new Date() >= toShift(snap).closesAt) throw new HelperError('closed')
      tx.update(ref, new FieldPath('people', id), deleteField())
    })
  } catch (e) {
    throw new HelperError(problemOf(e))
  }
}

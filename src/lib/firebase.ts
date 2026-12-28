import { type FirebaseOptions, initializeApp } from 'firebase/app'
import { type Auth, browserLocalPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth'
import {
  type DocumentData, type DocumentSnapshot, type Firestore, Timestamp, connectFirestoreEmulator, initializeFirestore,
  persistentLocalCache, persistentMultipleTabManager,
} from 'firebase/firestore'
import type { Message, Person, Shift } from './types'

/** Zu welcher Webseite dieses Gerät gehört. Steht neben der Seite in firebase-config.json, geschrieben von online-stellen.mjs. */
export interface Site {
  /** Bereich in der Datenbank: "haupt" oder eine zufällige Kennung */
  area: string
  name: string
  /** Wie die Leute dort heißen: "3 von 5 Helfern" */
  people: string
  /** Farbwelt aus base.css, leer heißt Petrol */
  look?: string
}

export interface Backend { auth: Auth; db: Firestore; project: string }

const EMULATOR = import.meta.env.VITE_EMULATOR === '1'
const HOME: Site = { area: 'haupt', name: 'Verein der Zukunft', people: 'Helfern' }

let loading: Promise<{ options: FirebaseOptions; site: Site }> | undefined
let current = HOME

/** Die öffentliche Projekt-Konfiguration legt online-stellen.mjs neben die Seite, deshalb steht sie nicht im Code. */
function load() {
  loading ??= (async () => {
    const r = await fetch('/firebase-config.json')
    if (!r.ok || !r.headers.get('content-type')?.includes('json')) {
      if (EMULATOR) return { options: { projectId: 'demo-helferplan', apiKey: 'demo', appId: 'demo' }, site: HOME }
      throw new Error('config')
    }
    const { site, ...options } = await r.json() as FirebaseOptions & { site: Site }
    return { options, site }
  })()
  loading.catch(() => { loading = undefined })
  return loading
}

/** Einmal vor dem ersten Zeichnen, damit Name und Bereich feststehen. */
export async function loadSite() {
  try { current = (await load()).site } catch { /* backend() meldet den Fehler gleich noch einmal mit Text */ }
  setLook(current.look)
}
export const site = () => current
export const setLook = (look = '') => { document.documentElement.dataset.look = look }

const open = new Map<string, Promise<Backend>>()

/**
 * Getrennte Anmeldungen: Ein Login der Leitung verwaist so nicht die Einträge vom selben Handy.
 * 'note' ist nur für Feedback da. Diese Kennung taucht nirgends neben einem Namen auf.
 */
export function backend(name: 'helper' | 'admin' | 'note'): Promise<Backend> {
  let b = open.get(name)
  if (!b) {
    b = load().then(({ options }) => {
      const app = initializeApp(options, name)
      const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
      const db = name === 'note' ? initializeFirestore(app, {}) : initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
      if (EMULATOR) {
        connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
        connectFirestoreEmulator(db, '127.0.0.1', 8080)
      }
      return { auth, db, project: options.projectId! }
    })
    b.catch(() => open.delete(name))
    open.set(name, b)
  }
  return b
}

const date = (v: unknown) => (v instanceof Timestamp ? v.toDate() : null)

export function toShift(snap: DocumentSnapshot<DocumentData>): Shift {
  const d = snap.data({ serverTimestamps: 'estimate' })!
  const people: Record<string, Person> = {}
  for (const [k, p] of Object.entries((d.people ?? {}) as Record<string, DocumentData>)) {
    people[k] = { name: String(p.name), at: date(p.at), ...(p.via ? { via: String(p.via) } : {}) }
  }
  return {
    ...(d as Shift),
    id: snap.id,
    timeText: typeof d.timeText === 'string' ? d.timeText : null,
    dayAt: date(d.dayAt)!, startAt: date(d.startAt), endAt: date(d.endAt), opensAt: date(d.opensAt)!, closesAt: date(d.closesAt)!,
    people,
  }
}

export function toNote(snap: DocumentSnapshot<DocumentData>): Message {
  const d = snap.data({ serverTimestamps: 'estimate' })!
  return { id: snap.id, text: String(d.text), at: date(d.at) }
}

import { type FirebaseOptions, initializeApp } from 'firebase/app'
import { type Auth, browserLocalPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth'
import {
  type DocumentData, type DocumentSnapshot, type Firestore, Timestamp, connectFirestoreEmulator, initializeFirestore,
  persistentLocalCache, persistentMultipleTabManager,
} from 'firebase/firestore'
import type { Person, Shift } from './types'

export interface Backend { auth: Auth; db: Firestore }

const EMULATOR = import.meta.env.VITE_EMULATOR === '1'

/** Die öffentliche Projekt-Konfiguration legt online-stellen.mjs neben die Seite, deshalb steht sie nicht im Code. */
async function loadOptions(): Promise<FirebaseOptions> {
  if (EMULATOR) return { projectId: 'demo-helferplan', apiKey: 'demo', appId: 'demo' }
  const r = await fetch('/firebase-config.json')
  if (!r.ok) throw new Error('config')
  return r.json()
}

const open = new Map<string, Promise<Backend>>()

/** Helfer und Admin laufen getrennt, damit ein Admin-Login die Einträge vom selben Handy nicht verwaist. */
export function backend(name: 'helper' | 'admin'): Promise<Backend> {
  let b = open.get(name)
  if (!b) {
    b = loadOptions().then((options) => {
      const app = initializeApp(options, name)
      const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
      const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
      if (EMULATOR) {
        connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
        connectFirestoreEmulator(db, '127.0.0.1', 8080)
      }
      return { auth, db }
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

import { createContext, useContext, useEffect, useState } from 'react'
import { type AdminConfig, watchAdminShifts } from '../lib/admin-api'
import { dateKey } from '../lib/time'
import type { Shift, Task } from '../lib/types'

export type Tab = 'tag' | 'luecken' | 'aufgaben' | 'zeitraum' | 'verein'

export interface AdminCtx {
  cfg: AdminConfig
  tasks: Task[]
  uid: string
  date: string
  goDay: (date: string) => void
  /** Aktion ausführen, Knöpfe sperren, Ergebnis oder Fehler melden. Gibt true zurück, wenn sie geklappt hat. */
  run: (action: () => Promise<string | void>) => Promise<boolean>
  busy: boolean
}

export const Ctx = createContext<AdminCtx | null>(null)
export const useAdmin = () => useContext(Ctx)!

/** Erster Tag, für den Planung noch etwas ändert: heute oder der Beginn des Ramadan. */
export const firstDay = (cfg: AdminConfig, today = dateKey(new Date())) =>
  today < cfg.seasonStart && !(cfg.test && today <= cfg.test.to) ? cfg.seasonStart : today

export interface Loaded { shifts: Shift[] | null; error: string }

/** Lädt nur den gefragten Zeitraum, das schont das kostenlose Kontingent. */
export function useShifts(from: string, to: string): Loaded {
  const [got, set] = useState<Loaded & { key: string }>({ key: '', shifts: null, error: '' })
  const key = `${from}/${to}`
  useEffect(() => {
    let stop: (() => void) | undefined
    let gone = false
    void watchAdminShifts(
      from, to,
      (shifts) => { if (!gone) set({ key, shifts, error: '' }) },
      (error) => { if (!gone) set({ key, shifts: null, error }) },
    ).then((s) => { if (gone) s(); else stop = s })
    return () => { gone = true; stop?.() }
  }, [key])
  return got.key === key ? got : { shifts: null, error: '' }
}

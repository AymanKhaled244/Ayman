import { createContext, useContext, useEffect, useState } from 'react'
import type { AdminConfig, Office } from '../lib/admin-api'
import { dateKey } from '../lib/time'
import { useWatch } from '../ui/hooks'
import type { Message, Shift, Task } from '../lib/types'

export type Tab = 'tag' | 'wichtig' | 'feedback' | 'aufgaben' | 'mehr'

export interface AdminCtx {
  cfg: AdminConfig
  tasks: Task[]
  /** Datenbank-Funktionen der gewählten Webseite */
  office: Office
  /** Name im Umschalter, zum Beispiel "Männer" */
  label: string
  /** "Helfern" oder "Helferinnen" */
  people?: string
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
  const { office } = useAdmin()
  const [got, set] = useState<Loaded & { key: string }>({ key: '', shifts: null, error: '' })
  const key = `${from}/${to}`
  useEffect(() => {
    let stop: (() => void) | undefined
    let gone = false
    void office.watchAdminShifts(
      from, to,
      (shifts) => { if (!gone) set({ key, shifts, error: '' }) },
      (error) => { if (!gone) set({ key, shifts: null, error }) },
    ).then((s) => { if (gone) s(); else stop = s })
    return () => { gone = true; stop?.() }
  }, [key, office])
  return got.key === key ? got : { shifts: null, error: '' }
}

/** Mitteilungen oder Zettel, live */
export function useTexts(name: 'messages' | 'feedback') {
  const { office } = useAdmin()
  const [texts, setTexts] = useState<Message[] | null>(null)
  const [error, setError] = useState('')
  useWatch(() => office.watchTexts(name, setTexts, setError), [office, name])
  return { texts, error }
}

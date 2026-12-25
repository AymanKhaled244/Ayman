import { useEffect, useState, useSyncExternalStore } from 'react'

/** Aktuelle Zeit, alle 15 Sekunden und sofort beim Zurückkehren zur Seite. */
export function useNow(every = 15000): Date {
  const [now, set] = useState(() => new Date())
  useEffect(() => {
    const tick = () => set(new Date())
    const t = setInterval(tick, every)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick) }
  }, [every])
  return now
}

const subscribeOnline = (cb: () => void) => {
  addEventListener('online', cb)
  addEventListener('offline', cb)
  return () => { removeEventListener('online', cb); removeEventListener('offline', cb) }
}
export const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine)

/** Ein asynchrones Abo starten und beim Verlassen sauber beenden. */
export function useWatch(start: () => Promise<() => void>, deps: unknown[]) {
  useEffect(() => {
    let stop: (() => void) | undefined
    let gone = false
    start().then((s) => (gone ? s() : (stop = s)))
    return () => { gone = true; stop?.() }
  }, deps)
}

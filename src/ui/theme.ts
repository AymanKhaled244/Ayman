import { DEFAULT_PRAYER, prayerTimes } from '../lib/prayer'
import { dateKey } from '../lib/time'

export type Theme = 'auto' | 'light' | 'dark'
const KEY = 'helferplan-ansicht'

export const getTheme = (): Theme => {
  try { return (localStorage.getItem(KEY) as Theme | null) ?? 'auto' } catch { return 'auto' }
}

/** Automatisch heißt: dunkel nach Maghrib und vor Fajr, oder wenn das Gerät dunkel eingestellt ist. */
export function applyTheme(now = new Date()) {
  const t = getTheme()
  const p = prayerTimes(dateKey(now), DEFAULT_PRAYER)
  const dark = t === 'dark' || (t === 'auto' && (matchMedia('(prefers-color-scheme: dark)').matches || now >= p.maghrib || now < p.fajr))
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

export function setTheme(t: Theme) {
  try { localStorage.setItem(KEY, t) } catch { /* privater Modus: gilt nur bis zum Neuladen */ }
  applyTheme()
}

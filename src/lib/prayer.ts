import { SUMMER, TIMES } from './mawaqit'
import type { Prayer, PrayerConfig } from './types'

export const PRAYERS: Prayer[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']
export const PRAYER_LABEL: Record<Prayer, string> = {
  fajr: 'Fajr', sunrise: 'Sonnenaufgang', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha',
}

/** Keine Korrektur: Die Zeiten sind genau die vom Mawaqit-Kalender der Moschee. */
export const DEFAULT_PRAYER: PrayerConfig = { adjust: { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 } }

/** Tag im Jahr ("02-08") zu Minuten nach Mitternacht in Winterzeit */
const table = new Map(TIMES.trim().split('\n').map((line) => {
  const [day, ...times] = line.split(' ') as [string, ...string[]]
  const summer = day >= SUMMER[0] && day <= SUMMER[1] ? 60 : 0
  return [day, times.map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) - summer)]
}))

/** Der Kalender gilt jedes Jahr. Weil er in Winterzeit umgerechnet ist, stimmt er auch, wenn die Uhr an einem anderen Tag umgestellt wird. */
export function prayerTimes(date: string, cfg: PrayerConfig): Record<Prayer, Date> {
  const midnight = Date.parse(`${date}T00:00:00+01:00`)
  const day = table.get(date.slice(5))!
  return Object.fromEntries(PRAYERS.map((p, i) => [p, new Date(midnight + (day[i]! + (cfg.adjust[p] ?? 0)) * 60000)])) as Record<Prayer, Date>
}

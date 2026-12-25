import { CalculationMethod, Coordinates, PrayerTimes } from 'adhan'
import type { Prayer, PrayerConfig } from './types'

export const PRAYERS: Prayer[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']
export const PRAYER_LABEL: Record<Prayer, string> = {
  fajr: 'Fajr', sunrise: 'Sonnenaufgang', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha',
}

/**
 * Abgeglichen mit dem Mawaqit-Kalender der Moschee (Am Moosfeld 3, München) für den 8.2. bis 9.3.2027:
 * Mit diesen Werten weichen alle Zeiten höchstens 2 Minuten ab.
 */
export const DEFAULT_PRAYER: PrayerConfig = {
  latitude: 48.1349,
  longitude: 11.6567,
  adjust: { fajr: 0, sunrise: 1, dhuhr: 0, asr: -1, maghrib: 0, isha: -7 },
}

export function prayerTimes(date: string, cfg: PrayerConfig): Record<Prayer, Date> {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const t = new PrayerTimes(new Coordinates(cfg.latitude, cfg.longitude), new Date(y, m - 1, d), CalculationMethod.Turkey())
  const at = (p: Prayer) => new Date(t[p].getTime() + (cfg.adjust[p] ?? 0) * 60000)
  return { fajr: at('fajr'), sunrise: at('sunrise'), dhuhr: at('dhuhr'), asr: at('asr'), maghrib: at('maghrib'), isha: at('isha') }
}

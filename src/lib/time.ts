/** Alle Uhrzeiten der App gelten in Europe/Berlin, egal wo das Gerät steht. */
export const ZONE = 'Europe/Berlin'

const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
const timeFmt = new Intl.DateTimeFormat('de-DE', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hour12: false })
const partsFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

/** Datum in Berlin als YYYY-MM-DD. */
export const dateKey = (d: Date) => dateFmt.format(d)
/** Uhrzeit in Berlin als HH:MM. */
export const clock = (d: Date) => timeFmt.format(d)

function offsetMinutes(at: Date): number {
  const p = Object.fromEntries(partsFmt.formatToParts(at).map((x) => [x.type, Number(x.value)]))
  const wall = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!)
  return Math.round((wall - Math.floor(at.getTime() / 1000) * 1000) / 60000)
}

/** Berliner Wanduhrzeit in einen echten Zeitpunkt umrechnen, auch rund um die Zeitumstellung. */
export function berlin(date: string, time: string): Date {
  const wall = Date.parse(`${date}T${time}:00Z`)
  const guess = wall - offsetMinutes(new Date(wall)) * 60000
  return new Date(wall - offsetMinutes(new Date(guess)) * 60000)
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function eachDay(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d)
  return out
}

const named = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', ...o })
const longFmt = named({ weekday: 'long', day: 'numeric', month: 'long' })
const shortFmt = named({ weekday: 'short', day: 'numeric', month: 'numeric' })
const weekdayFmt = named({ weekday: 'long' })
const noon = (date: string) => new Date(`${date}T12:00:00Z`)
/** "Montag, 8. Februar" */
export const longDate = (date: string) => longFmt.format(noon(date)).replace('. ', '.\u00a0')
/** "Mo., 8.2." */
export const shortDate = (date: string) => shortFmt.format(noon(date))
export const weekday = (date: string) => weekdayFmt.format(noon(date))

/** "2 Std. 5 Min." */
export function duration(ms: number): string {
  const min = Math.max(0, Math.ceil(ms / 60000))
  const h = Math.floor(min / 60)
  const d = Math.floor(h / 24)
  if (d >= 1) return d === 1 ? '1 Tag' : `${d} Tage`
  const m = min % 60
  return [h ? `${h} Std.` : '', m || !h ? `${m} Min.` : ''].filter(Boolean).join(' ')
}

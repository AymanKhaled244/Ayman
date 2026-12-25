import { free, peopleList } from './schedule'
import { clock, longDate, weekday } from './time'
import type { AppConfig, Person, Shift, Task } from './types'

export function timeRange(s: Pick<Shift, 'timeText' | 'startAt' | 'endAt'>): string {
  if (!s.startAt) return s.timeText || 'Uhrzeit folgt'
  return s.endAt ? `${clock(s.startAt)} bis ${clock(s.endAt)} Uhr` : `ab ${clock(s.startAt)} Uhr`
}

export const seatsLeft = (n: number) => (n === 1 ? 'Noch 1 Platz frei' : `Noch ${n} Plätze frei`)

/** As-salāmu ʿalaikum wa-raḥmatu llāhi taʿālā wa-barakātuh. Steht allein in der ersten Zeile, damit die Schreibrichtung stimmt. */
export const SALAM = 'السلام عليكم ورحمة الله تعالى وبركاته'

/** Aufruf an die Gruppe: nur Aufgaben und Zahlen, keine Namen. */
export function askText(open: Shift[], link: string): string {
  const until = new Date(Math.max(...open.map((s) => s.closesAt.getTime())))
  return `${SALAM}\n\nFür heute suchen wir noch Helfer:\n${open.map((s) => `• ${s.title}: noch ${free(s)}`).join('\n')}\n\nEintragen bis ${clock(until)} Uhr: ${link}`
}

/** Tagesplan zum Einfügen in WhatsApp. Sternchen macht WhatsApp fett. */
export function dayPlanText(shifts: Shift[], date: string): string {
  const day = shifts.filter((s) => s.date === date).sort((a, b) => a.order - b.order)
  const blocks = day.map((s) => {
    if (s.cancelled) return `*${s.title}*\nFällt aus`
    const lines = [`*${s.title}* (${timeRange(s)})`]
    if (s.note) lines.push(s.note)
    if (s.hasLeads) lines.push(`Chef: ${s.chief ?? 'offen'}`, `Stellvertreter: ${s.deputy ?? 'offen'}`)
    const names = peopleList(s).map((p) => p.name)
    if (names.length) lines.push(names.join(', '))
    lines.push(free(s) ? seatsLeft(free(s)) : 'Voll besetzt')
    return lines.join('\n')
  })
  return [SALAM, `*Helferplan für ${longDate(date)}*`, ...(blocks.length ? blocks : ['Für diesen Tag gibt es keine Aufgaben.'])].join('\n\n')
}

/** Excel führt Zellen aus, die wie Formeln anfangen. Ein Hochkomma davor macht sie zu Text. */
function cell(v: string | number): string {
  let s = String(v)
  if (typeof v === 'string' && /^[\s]*[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[";\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

/** Eine Zeile pro Person. Semikolon und BOM, damit ein deutsches Excel Spalten und Umlaute erkennt. */
export function csv(shifts: Shift[]): string {
  const rows: (string | number)[][] = [['Datum', 'Wochentag', 'Aufgabe', 'Beginn', 'Ende', 'Rolle', 'Name', 'Plätze', 'Frei', 'Hinweis']]
  for (const s of [...shifts].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)) {
    const people: [string, string][] = [
      ...(s.chief ? [['Chef', s.chief] as [string, string]] : []),
      ...(s.deputy ? [['Stellvertreter', s.deputy] as [string, string]] : []),
      ...peopleList(s).map((p) => ['Helfer', p.name] as [string, string]),
    ]
    for (const [role, name] of people.length ? people : [['', ''] as [string, string]]) {
      rows.push([
        s.date, weekday(s.date), s.title, s.startAt ? clock(s.startAt) : s.timeText ?? '', s.endAt ? clock(s.endAt) : '',
        role, name, s.seats, free(s), s.cancelled ? 'fällt aus' : '',
      ])
    }
  }
  return '\uFEFF' + rows.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n'
}

export interface Backup {
  config: AppConfig
  tasks: Task[]
  shifts: Shift[]
}

const FORMAT = 'helferplan-sicherung-1'
const SHIFT_KEYS = [
  'id', 'date', 'dayAt', 'taskId', 'title', 'note', 'seats', 'order', 'hasLeads', 'chief', 'deputy',
  'timeText', 'startAt', 'endAt', 'opensAt', 'closesAt', 'cancelled', 'custom', 'leadsCustom', 'people',
] as const satisfies readonly (keyof Shift)[]

/** Enthält Aufgaben, Zeitraum und Einträge. Vereinscode und Geräteliste bleiben draußen. */
export function serializeBackup(b: Backup, now = new Date()): string {
  const shifts = b.shifts.map((s) => Object.fromEntries(SHIFT_KEYS.map((k) => [k, s[k]])))
  return JSON.stringify({ format: FORMAT, savedAt: now.toISOString(), config: b.config, tasks: b.tasks, shifts }, null, 1)
}

export class BackupError extends Error {}

type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)

export function parseBackup(text: string): Backup & { savedAt: string } {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new BackupError('Diese Datei ist keine Sicherung vom Helferplan.') }
  if (!isObj(raw) || raw.format !== FORMAT || !isObj(raw.config) || !Array.isArray(raw.tasks) || !Array.isArray(raw.shifts)) {
    throw new BackupError('Diese Datei ist keine Sicherung vom Helferplan.')
  }
  const broken = () => new BackupError('Die Sicherung ist beschädigt. Nimm eine andere Datei.')
  const day = (v: unknown) => { if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw broken(); return v }
  const time = (v: unknown): Date => { const d = new Date(typeof v === 'string' ? v : NaN); if (Number.isNaN(+d)) throw broken(); return d }
  const maybe = (v: unknown) => (v == null ? null : time(v))
  day(raw.config.seasonStart)
  day(raw.config.seasonEnd)
  if (!isObj(raw.config.prayer) || !isObj(raw.config.prayer.adjust)) throw broken()
  for (const t of raw.tasks) {
    if (!isObj(t) || typeof t.id !== 'string' || !t.id || t.id.includes('/') || typeof t.title !== 'string' || typeof t.seats !== 'number') throw broken()
  }
  const shifts = raw.shifts.map((s: unknown): Shift => {
    if (!isObj(s) || !isObj(s.people) || typeof s.taskId !== 'string' || s.id !== `${day(s.date)}_${s.taskId}` || s.id.includes('/')) throw broken()
    const people: Record<string, Person> = {}
    for (const [k, p] of Object.entries(s.people)) {
      if (!isObj(p) || typeof p.name !== 'string') throw broken()
      people[k] = { name: p.name, at: maybe(p.at), ...(typeof p.via === 'string' ? { via: p.via } : {}) }
    }
    const known = Object.fromEntries(SHIFT_KEYS.map((k) => [k, s[k] ?? null])) as unknown as Shift
    return {
      ...known, people, timeText: typeof s.timeText === 'string' ? s.timeText : null,
      dayAt: time(s.dayAt), startAt: maybe(s.startAt), endAt: maybe(s.endAt), opensAt: time(s.opensAt), closesAt: time(s.closesAt),
      cancelled: s.cancelled === true, custom: s.custom === true, leadsCustom: s.leadsCustom === true,
    }
  })
  return {
    savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : '',
    config: raw.config as unknown as AppConfig,
    tasks: raw.tasks as Task[],
    shifts,
  }
}

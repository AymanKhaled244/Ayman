import { prayerTimes } from './prayer'
import { addDays, berlin, dateKey, eachDay } from './time'
import type { AppConfig, PrayerConfig, Shift, ShiftState, Task, TimeRef } from './types'

export const DEFAULT_OPENS: TimeRef = { kind: 'prayer', prayer: 'fajr', offset: 0 }
export const DEFAULT_CLOSES: TimeRef = { kind: 'prayer', prayer: 'asr', offset: 0 }
/** So weit im Voraus kann sich ein Helfer nach einer Eintragung festlegen. Steht genauso in firestore.rules. */
export const SERIES_DAYS = 7

export function resolveRef(ref: TimeRef, date: string, cfg: PrayerConfig, startAt: Date | null = null): Date | null {
  switch (ref.kind) {
    case 'none':
    case 'text':
      return null
    case 'clock':
      return berlin(addDays(date, -(ref.daysBefore ?? 0)), ref.time)
    case 'prayer':
      return new Date(prayerTimes(addDays(date, -(ref.daysBefore ?? 0)), cfg)[ref.prayer].getTime() + ref.offset * 60000)
    case 'beforeStart':
      return startAt && new Date(startAt.getTime() - ref.minutes * 60000)
  }
}

export type ShiftTemplate = Omit<Shift, 'id' | 'people' | 'cancelled' | 'custom' | 'leadsCustom'>

export function shiftId(date: string, taskId: string) {
  return `${date}_${taskId}`
}

/** Die Vorlage auf ein Datum anwenden. Enthält nie Einträge (`people`), damit Erzeugen nichts überschreibt. */
export function buildShift(task: Task, date: string, cfg: PrayerConfig): ShiftTemplate {
  const startAt = resolveRef(task.start, date, cfg)
  let endAt = startAt && resolveRef(task.end, date, cfg)
  // Ende nach Mitternacht, z. B. 22:00 bis 01:00
  if (startAt && endAt && endAt <= startAt) endAt = berlin(addDays(date, 1), clockOf(endAt))
  return {
    date,
    dayAt: berlin(date, '12:00'),
    taskId: task.id,
    title: task.title,
    note: task.note,
    seats: task.seats,
    order: task.order,
    hasLeads: task.hasLeads,
    chief: task.hasLeads ? task.chief : null,
    deputy: task.hasLeads ? task.deputy : null,
    timeText: task.start.kind === 'text' ? task.start.text : null,
    startAt,
    endAt,
    opensAt: resolveRef(task.opens, date, cfg, startAt) ?? resolveRef(DEFAULT_OPENS, date, cfg)!,
    closesAt: resolveRef(task.closes, date, cfg, startAt) ?? resolveRef(DEFAULT_CLOSES, date, cfg)!,
  }
}

/** Tage im Testbetrieb. Der echte Zeitraum hat immer Vorrang. */
export const testDays = ({ test, seasonStart, seasonEnd }: AppConfig) =>
  test ? eachDay(test.from, test.to).filter((d) => d < seasonStart || d > seasonEnd) : []

/** Wie buildShift, im Testbetrieb aber den ganzen Tag offen. */
export function planDay(task: Task, date: string, cfg: AppConfig): ShiftTemplate {
  const open: Partial<Task> = testDays(cfg).includes(date) ? { opens: { kind: 'clock', time: '00:00' }, closes: { kind: 'clock', time: '23:59' } } : {}
  return buildShift({ ...task, ...open }, date, cfg.prayer)
}

function clockOf(d: Date) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)
}

export const taken = (s: Shift) => Object.keys(s.people).length
export const free = (s: Shift) => Math.max(0, s.seats - taken(s))

export function shiftState(s: Shift, now: Date): ShiftState {
  if (s.cancelled) return 'cancelled'
  if (s.endAt ? now >= s.endAt : s.date < dateKey(now)) return 'past'
  if (now >= s.closesAt) return 'closed'
  if (free(s) === 0) return 'full'
  if (now < s.opensAt) return 'upcoming'
  return 'open'
}

/** Eigene Einsätze, die sich mit `s` zeitlich überschneiden. Ohne Beginn und Ende gibt es nichts zu vergleichen. */
export function overlaps(s: Shift, mine: Shift[]): Shift[] {
  if (!s.startAt || !s.endAt) return []
  return mine.filter((o) => o.id !== s.id && !o.cancelled && o.startAt && o.endAt && o.startAt < s.endAt! && s.startAt! < o.endAt)
}

/** Namen in der Reihenfolge der Eintragung. */
export function peopleList(s: Shift) {
  return Object.entries(s.people)
    .map(([key, p]) => ({ key, ...p }))
    .sort((a, b) => (a.at?.getTime() ?? Infinity) - (b.at?.getTime() ?? Infinity) || a.name.localeCompare(b.name, 'de'))
}

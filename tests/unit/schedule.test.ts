import { describe, expect, it } from 'vitest'
import { DEFAULT_PRAYER, PRAYERS, prayerTimes } from '../../src/lib/prayer'
import { DEFAULT_CLOSES, DEFAULT_OPENS, buildShift, free, overlaps, peopleList, planDay, resolveRef, shiftId, shiftState } from '../../src/lib/schedule'
import { berlin, clock, eachDay } from '../../src/lib/time'
import type { Shift, Task } from '../../src/lib/types'

const DAY = '2027-02-08'
const task: Task = {
  id: 'essen', title: 'Essen', note: '', seats: 2, order: 1,
  start: { kind: 'none' }, end: { kind: 'none' }, opens: DEFAULT_OPENS, closes: DEFAULT_CLOSES,
}
const build = (over: Partial<Task> = {}, date = DAY) => buildShift({ ...task, ...over }, date, DEFAULT_PRAYER)
const shift = (over: Partial<Task> = {}, extra: Partial<Shift> = {}): Shift => ({
  id: shiftId(DAY, over.id ?? 'essen'), ...build(over), people: {}, cancelled: false, custom: false, ...extra,
})
const at = (time: string, date = DAY) => berlin(date, time)

describe('Gebetszeiten', () => {
  it.each([
    ['2027-02-08', '05:47 07:26 12:33 15:01 17:30 18:56'],
    ['2027-02-22', '05:26 07:03 12:32 15:18 17:52 19:17'],
    ['2027-03-09', '04:55 06:32 12:29 15:36 18:17 19:41'],
    ['2028-02-29', '05:13 06:50 12:31 15:26 18:03 19:27'],
  ])('stimmen am %s auf die Minute mit dem Mawaqit-Kalender der Moschee', (date, times) => {
    const t = prayerTimes(date, DEFAULT_PRAYER)
    expect(PRAYERS.map((p) => clock(t[p])).join(' ')).toBe(times)
  })
  it('springen bei der Zeitumstellung mit, auch wenn sie auf einen anderen Tag fällt als im Kalender', () => {
    // 2027 stellt die Uhr am 28.3. und am 31.10. um, im Kalender steht der 29.3. und der 25.10.
    expect(clock(prayerTimes('2027-03-27', DEFAULT_PRAYER).fajr)).toBe('04:15')
    expect(clock(prayerTimes('2027-03-28', DEFAULT_PRAYER).fajr)).toBe('05:12')
    expect(clock(prayerTimes('2027-10-26', DEFAULT_PRAYER).fajr)).toBe('06:05')
  })
  it('stehen an jedem Tag des Jahres in der richtigen Reihenfolge', () => {
    for (const d of eachDay('2027-01-01', '2027-12-31')) {
      const t = prayerTimes(d, DEFAULT_PRAYER)
      const ms = PRAYERS.map((p) => t[p].getTime())
      expect(ms, d).toEqual([...ms].sort((a, b) => a - b))
    }
  })
  it('übernehmen die Korrektur in Minuten', () => {
    const later = { ...DEFAULT_PRAYER, adjust: { ...DEFAULT_PRAYER.adjust, maghrib: 5 } }
    expect(prayerTimes(DAY, later).maghrib.getTime() - prayerTimes(DAY, DEFAULT_PRAYER).maghrib.getTime()).toBe(5 * 60000)
  })
})

describe('resolveRef und buildShift', () => {
  const p = prayerTimes(DAY, DEFAULT_PRAYER)
  it('öffnet zu Fajr und schließt zu Asr', () => {
    const s = build()
    expect([s.opensAt, s.closesAt, s.startAt, s.endAt]).toEqual([p.fajr, p.asr, null, null])
    expect(s.dayAt).toEqual(at('12:00'))
  })
  it('rechnet relativ zum Gebet und zur festen Uhrzeit', () => {
    expect(resolveRef({ kind: 'prayer', prayer: 'maghrib', offset: -60 }, DAY, DEFAULT_PRAYER)).toEqual(new Date(p.maghrib.getTime() - 3600_000))
    expect(resolveRef({ kind: 'clock', time: '18:00' }, DAY, DEFAULT_PRAYER)).toEqual(at('18:00'))
  })
  it('öffnet auf Wunsch Tage vorher, auch über die Zeitumstellung', () => {
    expect(resolveRef({ kind: 'clock', time: '07:00', daysBefore: 2 }, DAY, DEFAULT_PRAYER)).toEqual(at('07:00', '2027-02-06'))
    expect(resolveRef({ kind: 'clock', time: '07:00', daysBefore: 1 }, '2027-03-28', DEFAULT_PRAYER)).toEqual(at('07:00', '2027-03-27'))
    expect(resolveRef({ kind: 'prayer', prayer: 'fajr', offset: 0, daysBefore: 3 }, DAY, DEFAULT_PRAYER)).toEqual(prayerTimes('2027-02-05', DEFAULT_PRAYER).fajr)
  })
  it('schließt 60 Minuten vor Beginn, und zu Asr, solange der Beginn fehlt', () => {
    const closes = { kind: 'beforeStart', minutes: 60 } as const
    expect(build({ closes, start: { kind: 'clock', time: '18:00' } }).closesAt).toEqual(at('17:00'))
    expect(build({ closes }).closesAt).toEqual(p.asr)
  })
  it('legt ein Ende nach Mitternacht auf den nächsten Tag', () => {
    const s = build({ start: { kind: 'clock', time: '22:00' }, end: { kind: 'clock', time: '01:00' } })
    expect(s.endAt).toEqual(at('01:00', '2027-02-09'))
  })
  it('übernimmt nie Einträge', () => {
    expect(build()).not.toHaveProperty('people')
  })
})

describe('shiftState', () => {
  const evening: Partial<Task> = { start: { kind: 'clock', time: '18:00' }, end: { kind: 'clock', time: '19:00' } }
  const two = { a: { name: 'A A.', at: null }, b: { name: 'B B.', at: null } }
  it.each<[string, Shift, string, string]>([
    ['vor Fajr', shift(evening), '04:00', 'upcoming'],
    ['vormittags', shift(evening), '10:00', 'open'],
    ['alle Plätze belegt', shift(evening, { people: two }), '10:00', 'full'],
    ['belegt vor Fajr', shift(evening, { people: two }), '04:00', 'full'],
    ['genau zu Asr', shift(evening, { closesAt: at('15:00') }), '15:00', 'closed'],
    ['belegt nach Asr', shift(evening, { people: two }), '16:00', 'closed'],
    ['nach dem Ende', shift(evening), '19:00', 'past'],
    ['ohne Ende am selben Tag', shift(), '23:59', 'closed'],
    ['abgesagt', shift(evening, { cancelled: true }), '10:00', 'cancelled'],
  ])('%s', (_, s, time, want) => expect(shiftState(s, at(time))).toBe(want))
  it('ist ohne Ende am nächsten Tag vorbei', () => expect(shiftState(shift(), at('00:00', '2027-02-09'))).toBe('past'))
  it('zählt freie Plätze nie negativ', () => expect(free(shift({ seats: 1 }, { people: two }))).toBe(0))
})

describe('overlaps', () => {
  const span = (id: string, from: string, to: string, extra: Partial<Shift> = {}) =>
    shift({ id, start: { kind: 'clock', time: from }, end: { kind: 'clock', time: to } }, extra)
  const essen = span('essen', '18:00', '19:00')
  it('findet Überschneidungen', () => {
    const inside = span('a', '18:15', '18:30')
    const edge = span('b', '17:00', '18:01')
    expect(overlaps(essen, [inside, edge])).toEqual([inside, edge])
  })
  it('ignoriert Anschluss, sich selbst, Abgesagtes und Aufgaben ohne Uhrzeit', () => {
    expect(overlaps(essen, [span('a', '19:00', '20:00'), span('b', '17:00', '18:00'), essen, span('c', '18:00', '19:00', { cancelled: true }), shift({ id: 'd' })])).toEqual([])
    expect(overlaps(shift({ id: 'd' }), [essen])).toEqual([])
  })
})

it('peopleList sortiert nach Eintragung', () => {
  const s = shift({}, { people: { x: { name: 'Später S.', at: at('11:00') }, y: { name: 'Früh F.', at: at('10:00') }, z: { name: 'Gerade G.', at: null } } })
  expect(peopleList(s).map((p) => p.name)).toEqual(['Früh F.', 'Später S.', 'Gerade G.'])
})

describe('Testbetrieb', () => {
  const cfg = { seasonStart: DAY, seasonEnd: '2027-03-09', prayer: DEFAULT_PRAYER, test: { from: '2027-01-10', to: '2027-02-08' } }
  const window = (date: string, c = cfg) => { const s = planDay(task, date, c); return `${clock(s.opensAt)} ${clock(s.closesAt)}` }
  it('öffnet Testtage rund um die Uhr, den Ramadan aber nie', () => {
    expect(window('2027-01-10')).toBe('00:00 23:59')
    expect(planDay(task, DAY, cfg)).toEqual(build())
    expect(window('2027-01-09')).not.toBe('00:00 23:59')
  })
})

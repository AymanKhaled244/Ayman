import { describe, expect, it } from 'vitest'
import { addDays, berlin, clock, dateKey, duration, eachDay, longDate, weekday } from '../../src/lib/time'

describe('berlin', () => {
  it.each([
    ['2027-02-08', '17:30', '2027-02-08T16:30:00.000Z'],
    ['2027-07-01', '17:30', '2027-07-01T15:30:00.000Z'],
    // Uhren gehen am 28.3.2027 um 2 Uhr vor und am 31.10.2027 um 3 Uhr zurück
    ['2027-03-28', '01:59', '2027-03-28T00:59:00.000Z'],
    ['2027-03-28', '03:00', '2027-03-28T01:00:00.000Z'],
    ['2027-03-28', '00:00', '2027-03-27T23:00:00.000Z'],
    ['2027-10-31', '00:30', '2027-10-30T22:30:00.000Z'],
    ['2027-10-31', '04:00', '2027-10-31T03:00:00.000Z'],
  ])('%s %s', (d, t, iso) => expect(berlin(d, t).toISOString()).toBe(iso))
  it('läuft zurück in dieselbe Uhrzeit', () => {
    for (const d of eachDay('2027-01-01', '2027-12-31'))
      for (const t of ['00:00', '05:47', '12:00', '23:59']) {
        expect(dateKey(berlin(d, t))).toBe(d)
        expect(clock(berlin(d, t))).toBe(t)
      }
  })
})

describe('Tage', () => {
  it('rechnet über Monate, Jahre und Schaltjahre', () => {
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(eachDay('2027-02-08', '2027-03-09')).toHaveLength(30)
    expect(eachDay('2027-02-09', '2027-02-08')).toEqual([])
  })
  it('wechselt das Datum um Mitternacht in Berlin', () => {
    expect(dateKey(new Date('2027-02-08T22:59:59Z'))).toBe('2027-02-08')
    expect(dateKey(new Date('2027-02-08T23:00:00Z'))).toBe('2027-02-09')
  })
  it('schreibt Tage auf Deutsch', () => {
    expect(longDate('2027-02-08')).toBe('Montag, 8.\u00a0Februar')
    expect(weekday('2027-02-09')).toBe('Dienstag')
  })
})

it('duration', () => {
  const min = 60000
  expect([0, 30_000, 45 * min, 60 * min, 125 * min, 24 * 60 * min, 50 * 60 * min].map(duration))
    .toEqual(['0 Min.', '1 Min.', '45 Min.', '1 Std.', '2 Std. 5 Min.', '1 Tag', '2 Tage'])
  expect(duration(-5)).toBe('0 Min.')
})

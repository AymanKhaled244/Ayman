import { describe, expect, it } from 'vitest'
import { askText, BackupError, csv, dayPlanText, parseBackup, serializeBackup } from '../../src/lib/export'
import { DEFAULT_PRAYER } from '../../src/lib/prayer'
import { DEFAULT_CLOSES, DEFAULT_OPENS, buildShift } from '../../src/lib/schedule'
import type { AppConfig, Shift, Task } from '../../src/lib/types'

const cfg: AppConfig = { seasonStart: '2027-02-08', seasonEnd: '2027-03-09', prayer: DEFAULT_PRAYER }
const task = (o: Partial<Task>): Task => ({
  id: 'essen', title: 'Essen', note: '', seats: 3, order: 1, hasLeads: false, chief: null, deputy: null,
  start: { kind: 'clock', time: '18:00' }, end: { kind: 'clock', time: '19:30' }, opens: DEFAULT_OPENS, closes: DEFAULT_CLOSES, ...o,
})
const shift = (t: Partial<Task>, o: Partial<Shift> = {}, date = '2027-02-08'): Shift => {
  const full = task(t)
  return { ...buildShift(full, date, cfg.prayer), id: `${date}_${full.id}`, cancelled: false, custom: false, leadsCustom: false, people: {}, ...o }
}
const at = (iso: string) => new Date(iso)

describe('Tagesplan für WhatsApp', () => {
  it('nennt Zeit, Namen in der Reihenfolge der Eintragung und freie Plätze', () => {
    const s = shift({}, { people: { b: { name: 'Yusuf B.', at: at('2027-02-08T09:00:00Z') }, a: { name: 'Amina K.', at: at('2027-02-08T08:00:00Z') } } })
    expect(dayPlanText([s], '2027-02-08')).toBe(
      'السلام عليكم ورحمة الله تعالى وبركاته\n\n*Helferplan für Montag, 8.\u00a0Februar*\n\n*Essen* (18:00 bis 19:30 Uhr)\nAmina K., Yusuf B.\nNoch 1 Platz frei',
    )
  })
  it('zeigt Chef, Hinweis, fehlende Uhrzeit, Absage und nur den gewählten Tag', () => {
    const text = dayPlanText([
      shift({ id: 'ordner', title: 'Ordner', order: 2, seats: 8, note: 'Einteilung vor Ort', hasLeads: true, chief: 'Bilal S.', start: { kind: 'none' }, end: { kind: 'none' } }),
      shift({ id: 'video', title: 'Video', order: 3 }, { cancelled: true }),
      shift({ id: 'parken', title: 'Parken' }, {}, '2027-02-09'),
    ], '2027-02-08')
    expect(text).toContain('*Ordner* (Uhrzeit folgt)\nEinteilung vor Ort\nChef: Bilal S.\nStellvertreter: offen\nNoch 8 Plätze frei')
    expect(text).toContain('*Video*\nFällt aus')
    expect(text).not.toContain('Parken')
  })
  it('zeigt eine Zeitangabe in Worten', () => {
    const s = shift({ start: { kind: 'text', text: 'Ganzer Tag' } })
    expect([s.timeText, s.startAt, s.endAt]).toEqual(['Ganzer Tag', null, null])
    expect(dayPlanText([s], '2027-02-08')).toContain('*Essen* (Ganzer Tag)')
    expect(csv([s])).toContain(';Essen;Ganzer Tag;;')
    expect(parseBackup(serializeBackup({ config: cfg, tasks: [], shifts: [s] })).shifts).toEqual([s])
  })
  it('ruft mit Salam nach Helfern, ohne Namen', () => {
    const s = shift({}, { people: { a: { name: 'Amina K.', at: at('2027-02-08T08:00:00Z') } }, closesAt: at('2027-02-08T14:05:00Z') })
    expect(askText([s], 'https://x.example')).toBe('السلام عليكم ورحمة الله تعالى وبركاته\n\nFür heute suchen wir noch Helfer:\n• Essen: noch 2\n\nEintragen bis 15:05 Uhr: https://x.example')
  })
  it('meldet einen leeren Tag', () => {
    expect(dayPlanText([], '2027-02-08')).toContain('keine Aufgaben')
  })
})

describe('CSV', () => {
  it('beginnt mit BOM, trennt mit Semikolon und schreibt eine Zeile pro Person', () => {
    const out = csv([shift({ hasLeads: true, chief: 'Bilal S.' }, { people: { a: { name: 'Amina K.', at: null } } })])
    expect(out.startsWith('\uFEFFDatum;Wochentag;')).toBe(true)
    const rows = out.trimEnd().split('\r\n')
    expect(rows).toHaveLength(3)
    expect(rows[1]).toBe('2027-02-08;Montag;Essen;18:00;19:30;Chef;Bilal S.;3;2;')
    expect(rows[2]).toContain('Helfer;Amina K.')
  })
  it('behält Aufgaben ohne Helfer', () => {
    expect(csv([shift({})]).trimEnd().split('\r\n')).toHaveLength(2)
  })
  it.each(['=1+1', '+49', '-2', '@SUM(A1)', ' =1', '\t=1'])('entschärft Formeln: %j', (title) => {
    expect(csv([shift({ title })])).toContain(`;'${title}`)
  })
  it('maskiert Semikolon, Anführungszeichen und Umbrüche', () => {
    expect(csv([shift({ title: 'Tee; "heiß"\nKaffee' })])).toContain('"Tee; ""heiß""\nKaffee"')
  })
})

describe('Sicherung', () => {
  const s = shift({ start: { kind: 'none' }, end: { kind: 'none' } }, { custom: true, people: { u1: { name: 'Amina K.', at: at('2027-02-08T08:00:00Z'), via: '2027-02-07_essen' } } })
  it('liest zurück, was sie geschrieben hat', () => {
    const back = parseBackup(serializeBackup({ config: cfg, tasks: [task({})], shifts: [s] }))
    expect(back.shifts).toEqual([s])
    expect(back.tasks).toEqual([task({})])
    expect(back.config).toEqual(cfg)
  })
  it('nimmt keine fremden Felder mit', () => {
    expect(serializeBackup({ config: cfg, tasks: [], shifts: [{ ...s, geheim: 'x' } as Shift] })).not.toContain('geheim')
  })
  it('lehnt fremde und beschädigte Dateien ab', () => {
    expect(() => parseBackup('hallo')).toThrow(BackupError)
    expect(() => parseBackup('{"a":1}')).toThrow(BackupError)
    const text = serializeBackup({ config: cfg, tasks: [], shifts: [s] })
    expect(() => parseBackup(text.replace(/"opensAt": "[^"]+"/, '"opensAt": "nie"'))).toThrow(BackupError)
    expect(() => parseBackup(text.replace('"id": "2027-02-08_essen"', '"id": "../admins/x"'))).toThrow(BackupError)
  })
})

import { describe, expect, it } from 'vitest'
// @ts-expect-error reines JavaScript, läuft ohne Build in der Cloud Shell
import { convert, isOld } from '../../umzug.mjs'

const t = (stringValue: string) => ({ stringValue })
const n = (v: number) => ({ integerValue: String(v) })
const b = (booleanValue: boolean) => ({ booleanValue })
const person = (name: string) => ({ mapValue: { fields: { name: t(name), at: { timestampValue: '2027-02-08T08:00:00Z' } } } })
const shift = (over = {}) => ({
  path: 'shifts/2027-02-08_ordner',
  fields: { title: t('Ordner'), seats: n(8), hasLeads: b(true), chief: { nullValue: null }, deputy: { nullValue: null }, leadsCustom: b(false), people: { mapValue: { fields: { u1: person('Amina K.') } } }, ...over },
})
const names = (d: any) => Object.values(d.fields.people.mapValue.fields).map((p: any) => p.mapValue.fields.name.stringValue)

describe('Umzug der alten Daten', () => {
  it('macht aus Chef und Stellvertreter normale Helfer und behält alle anderen', () => {
    const [d] = convert([shift({ chief: t('Ali R.'), deputy: t('Omar T.') })])
    expect(d.path).toBe('areas/haupt/shifts/2027-02-08_ordner')
    expect(names(d)).toEqual(['Amina K.', 'Ali R.', 'Omar T.'])
    expect(d.fields.people.mapValue.fields.u1).toEqual(person('Amina K.'))
    expect(d.fields.seats).toEqual(n(10))
    for (const k of ['hasLeads', 'chief', 'deputy', 'leadsCustom']) expect(d.fields).not.toHaveProperty(k)
  })
  it('hat auch bei voller Aufgabe Platz für alle, trägt niemanden doppelt ein und kommt zweimal auf dasselbe', () => {
    const full = { people: { mapValue: { fields: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`u${i}`, person(`Gast ${'ABCDEFGH'[i]}.`)])) } } }
    const old = [shift({ ...full, chief: t('Ali R.'), deputy: t('Gast A.') })]
    const now = new Date()
    expect(names(convert(old, now)[0])).toHaveLength(9)
    expect(convert(old, now)).toEqual(convert(old, now))
  })
  it('lässt Aufgaben ohne Chef in Ruhe', () => {
    const [d] = convert([{ path: 'tasks/essen', fields: { title: t('Essen'), seats: n(6), hasLeads: b(false), chief: { nullValue: null }, deputy: { nullValue: null } } }])
    expect(d.fields).toEqual({ title: t('Essen'), seats: n(6) })
  })
  it('entfernt den Vereinscode vom Gerät und behält eigene Korrekturen der Gebetszeiten', () => {
    const adjust = (o: Record<string, number>) => ({ mapValue: { fields: { adjust: { mapValue: { fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, n(v)])) } } } } })
    const [m, c] = convert([
      { path: 'members/u1', fields: { name: t('Amina K.'), code: t('geheim'), consent: b(true) } },
      { path: 'config/app', fields: { seasonStart: t('2027-02-08'), prayer: adjust({ fajr: 0, sunrise: 1, dhuhr: 0, asr: -1, maghrib: 2, isha: -7 }) } },
      { path: 'secrets/access', fields: { code: t('geheim') } },
    ])
    expect(m.fields).toEqual({ name: t('Amina K.'), consent: b(true) })
    expect(c.fields.prayer).toEqual(adjust({ fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 2, isha: 0 }))
    expect(['secrets/access', 'invites/x', 'shifts/y', 'areas/haupt/shifts/y', 'admins/z'].map((path) => isOld({ path }))).toEqual([true, true, true, false, false])
  })
})

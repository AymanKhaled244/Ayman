// Einmaliger Umzug vom Dezember 2026: Aus einer Webseite werden mehrere, jede mit eigenem Bereich in der Datenbank.
// Rechnet nur um, schreibt nichts. Eingabe und Ausgabe sind Dokumente im Format der Firestore-REST-Schnittstelle: { path, fields }.
import { createHash } from 'node:crypto'

const OLD = ['shifts', 'tasks', 'members', 'config']
const DROP = ['secrets', 'invites']
/** Die alte Rechnung brauchte diese Korrektur, der Mawaqit-Kalender nicht mehr. Eigene Korrekturen der Leitung bleiben. */
const OLD_ADJUST = { fajr: 0, sunrise: 1, dhuhr: 0, asr: -1, maghrib: 0, isha: -7 }

export const isOld = ({ path }) => [...OLD, ...DROP].includes(path.split('/')[0])

const int = (v) => Number(v?.integerValue ?? 0)

export function convert(docs, now = new Date()) {
  return docs.filter(({ path }) => OLD.includes(path.split('/')[0])).map(({ path, fields }) => {
    const f = structuredClone(fields)
    const kind = path.split('/')[0]
    if (kind === 'members') delete f.code
    if (kind === 'config') {
      const old = f.prayer?.mapValue?.fields?.adjust?.mapValue?.fields ?? {}
      const adjust = Object.fromEntries(Object.entries(OLD_ADJUST).map(([p, was]) => [p, { integerValue: String(int(old[p] ?? { integerValue: was }) - was) }]))
      f.prayer = { mapValue: { fields: { adjust: { mapValue: { fields: adjust } } } } }
    }
    if (kind === 'tasks' || kind === 'shifts') {
      const leads = f.hasLeads?.booleanValue === true
      // Chef und Stellvertreter kamen bisher zu den Plätzen dazu. Jetzt sind es zwei normale Plätze mehr.
      let seats = int(f.seats) + (leads ? 2 : 0)
      if (kind === 'shifts') {
        const people = f.people?.mapValue?.fields ?? {}
        const names = Object.values(people).map((p) => p.mapValue.fields.name.stringValue)
        for (const role of ['chief', 'deputy']) {
          const name = leads && f[role]?.stringValue
          if (!name || names.includes(name)) continue
          const key = 'a_' + createHash('sha256').update(`${path}/${role}`).digest('hex').slice(0, 20)
          people[key] = { mapValue: { fields: { name: { stringValue: name }, at: { timestampValue: now.toISOString() } } } }
          names.push(name)
        }
        f.people = { mapValue: { fields: people } }
        seats = Math.max(seats, names.length)
      }
      f.seats = { integerValue: String(Math.min(60, seats)) }
      for (const k of ['hasLeads', 'chief', 'deputy', 'leadsCustom']) delete f[k]
    }
    return { path: `areas/haupt/${path}`, fields: f }
  })
}

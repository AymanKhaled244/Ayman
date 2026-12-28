import { type FormEvent, useState } from 'react'
import { syncText, textOf } from '../lib/admin-api'
import type { Office } from '../lib/admin-api'
import { DEFAULT_PRAYER } from '../lib/prayer'
import { eachDay } from '../lib/time'
import { Icon } from '../ui/Icon'
import { Bad, Field } from './parts'

export const seasonProblem = (from: string, to: string) => {
  if (!from || !to) return 'Trag Beginn und Ende ein.'
  if (to < from) return 'Das Ende liegt vor dem Beginn.'
  if (eachDay(from, to).length > 40) return 'Das sind mehr als 40 Tage. Prüf Beginn und Ende.'
  return ''
}

/** Erscheint einmal, solange es noch keine Einstellungen gibt. */
export function Setup({ office, busy, onSetUp }: { office: Office; busy: boolean; onSetUp: (action: () => Promise<string>) => Promise<boolean> }) {
  const [from, setFrom] = useState('2027-02-08')
  const [to, setTo] = useState('2027-03-09')
  const [error, setError] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const season = seasonProblem(from, to)
    if (season) return setError(season)
    setError('')
    void onSetUp(async () => {
      try { return `Fertig. ${syncText(await office.setUp({ seasonStart: from, seasonEnd: to, prayer: DEFAULT_PRAYER }))}` } catch (x) { setError(textOf(x)); throw x }
    })
  }

  return (
    <section className="adm-gate">
      <h1>Helferplan einrichten</h1>
      <p>Die Seite legt Parken, Ordner, Essen, Staubsaugen, Video und Aufpasser an, dazu einen Plan für jeden Tag. Du kannst danach alles ändern.</p>
      <form onSubmit={submit}>
        <div className="adm-two">
          <Field label="Erster Fastentag">{(id) => <input id={id} type="date" required value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
          <Field label="Letzter Fastentag">{(id) => <input id={id} type="date" required value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
        </div>
        {error && <Bad>{error}</Bad>}
        <button className="btn wide" disabled={busy} aria-busy={busy}>{busy ? 'Pläne werden angelegt' : 'Einrichten'}</button>
        {busy && <p className="note" role="status"><Icon name="clock" /><span>Das kann einen Moment dauern. Lass die Seite offen.</span></p>}
      </form>
    </section>
  )
}

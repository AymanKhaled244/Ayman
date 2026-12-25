import { useState } from 'react'
import { HelperError, PROBLEM_TEXT, type Problem, signUp } from '../lib/helper-api'
import { SERIES_DAYS, free, overlaps } from '../lib/schedule'
import { addDays, shortDate } from '../lib/time'
import type { Shift } from '../lib/types'
import { Icon } from '../ui/Icon'
import { Sheet } from '../ui/Sheet'

const list = new Intl.ListFormat('de-DE', { type: 'conjunction' })
/** "Sa., 6.3. bis Mo., 8.3." bei Tagen am Stück, sonst einzeln aufgezählt */
function days(s: Shift[]): string {
  const row = s.length > 2 && s.every((x, i) => i === 0 || x.date === addDays(s[i - 1]!.date, 1))
  return row ? `${shortDate(s[0]!.date)} bis ${shortDate(s.at(-1)!.date)}` : list.format(s.map((x) => shortDate(x.date)))
}

interface Props { today: Shift; shifts: Shift[]; uid: string; name: string; ready: boolean; fresh: boolean; onClose: (message?: string) => void }

/** Nach dem Eintragen: dieselbe Aufgabe gleich für die nächsten Tage übernehmen. Die Plätze sind dann fest besetzt. */
export function SeriesSheet({ today, shifts, uid, name, ready, fresh, onClose }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const next = shifts.filter((s) => s.taskId === today.taskId && s.date > today.date && s.date <= addDays(today.date, SERIES_DAYS) && !s.cancelled)
  const mine = shifts.filter((s) => uid in s.people)
  const possible = (n: number) => next.filter((s) => s.date <= addDays(today.date, n) && !(uid in s.people) && free(s) > 0)
  const three = possible(3)
  const week = possible(SERIES_DAYS)
  const full = next.filter((s) => !(uid in s.people) && free(s) === 0)
  const clash = week.filter((s) => overlaps(s, mine).length)

  async function take(targets: Shift[]) {
    setBusy(true)
    setError('')
    const done: Shift[] = []
    const failed: Shift[] = []
    let problem: Problem | null = null
    for (const s of targets) {
      try {
        await signUp(s.id, name, today.id)
        done.push(s)
      } catch (e) {
        failed.push(s)
        problem = e instanceof HelperError ? e.problem : 'unknown'
        if (problem === 'offline' || problem === 'quota') break
      }
    }
    setBusy(false)
    if (!done.length) return setError(PROBLEM_TEXT[problem ?? 'unknown'])
    onClose(`Dein Platz bei ${today.title} ist fest: ${days(done)}${failed.length ? `. Nicht geklappt: ${days(failed)}` : ''}`)
  }

  return (
    <Sheet title={fresh ? 'Du bist eingetragen' : `${today.title} an den nächsten Tagen`} onClose={() => !busy && onClose()}>
      <p>{fresh ? <>Danke! Willst du <strong>{today.title}</strong> auch an den nächsten Tagen übernehmen? Dein Platz ist dann fest.</> : 'Für welche Tage willst du deinen Platz fest belegen?'}</p>
      {!ready && <p className="note"><Icon name="clock" /><span>Ich schaue nach freien Plätzen.</span></p>}
      {ready && week.length === 0 && <p className="note"><Icon name="check" /><span>An den nächsten 7 Tagen ist kein weiterer Platz frei.</span></p>}
      {ready && full.length > 0 && week.length > 0 && <p className="note"><Icon name="lock" /><span>Schon voll: {days(full)}</span></p>}
      {ready && clash.length > 0 && <p className="note need"><Icon name="alert" /><span>Zur gleichen Zeit hast du schon etwas anderes: {days(clash)}</span></p>}
      <p role="alert">{error && <span className="note bad"><Icon name="alert" /><span>{error}</span></span>}</p>
      <div className="actions">
        {three.length > 0 && week.length > three.length && (
          <button className="btn" onClick={() => take(three)} disabled={busy}><span>Nächste 3 Tage<small>{days(three)}</small></span></button>
        )}
        {week.length > 0 && (
          <button className="btn" onClick={() => take(week)} disabled={busy}><span>{busy ? 'Moment …' : week.length > three.length ? 'Nächste 7 Tage' : 'Diese Tage übernehmen'}<small>{days(week)}</small></span></button>
        )}
        <button className="btn quiet" onClick={() => onClose()} disabled={busy}>{fresh ? 'Nur heute' : 'Schließen'}</button>
      </div>
    </Sheet>
  )
}

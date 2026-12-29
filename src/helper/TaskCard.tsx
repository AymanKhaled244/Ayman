import { timeRange } from '../lib/export'
import { shiftState } from '../lib/schedule'
import { clock, dateKey, shortDate } from '../lib/time'
import type { Shift } from '../lib/types'
import { Icon } from '../ui/Icon'
import { Names, Seats } from '../ui/TaskParts'

interface Props {
  shift: Shift; uid: string; now: Date; online: boolean; busy: boolean; anyBusy: boolean
  /** Schließen heute alle Aufgaben zur selben Zeit, steht sie schon im Kopf. */
  sameClose?: boolean
  onJoin: () => void; onLeave: () => void; onSeries?: () => void; level?: 'h2' | 'h3'
}

export function TaskCard({ shift: s, uid, now, online, busy, anyBusy, sameClose, onJoin, onLeave, onSeries, level: H = 'h2' }: Props) {
  const mine = uid in s.people
  const state = shiftState(s, now)
  const canLeave = mine && !s.cancelled && now < s.closesAt && state !== 'past'
  const locked = !online || anyBusy
  // Steht nur da, wenn diese Aufgabe andere Zeiten hat als die übrigen. Sonst reicht die Zeit im Kopf.
  const early = dateKey(s.opensAt) !== s.date
  const hint = state === 'open' && !mine && !sameClose ? `bis ${clock(s.closesAt)}`
    : state === 'upcoming' && (early || (s.date === dateKey(now) && !sameClose)) ? `ab ${early ? `${shortDate(dateKey(s.opensAt))}, ` : ''}${clock(s.opensAt)}` : ''
  return (
    <li className={`card is-${state}${mine ? ' mine' : ''}`} data-task={s.title}>
      <div>
        <div className="card-title">
          <H>{s.title}</H>
          {state === 'open' && !mine && <button className="btn" onClick={onJoin} disabled={locked} aria-busy={busy} aria-label={`${s.title}: eintragen`}>{busy ? 'Moment …' : 'Eintragen'}</button>}
        </div>
        <p className="card-when">{timeRange(s)}</p>
        {s.note && <p className="card-when">{s.note}</p>}
      </div>
      <Seats shift={s} uid={uid} now={now} />
      <Names shift={s} uid={uid} />
      {hint && <p className="card-hint">Eintragen geht {hint} Uhr.</p>}
      {canLeave && (
        <div className="card-own">
          {onSeries && state !== 'closed' && <button className="btn" onClick={onSeries} disabled={locked}><Icon name="repeat" />Auch nächste Tage</button>}
          <button className="btn bad" onClick={onLeave} disabled={locked} aria-busy={busy} aria-label={`${s.title}, ${shortDate(s.date)}: austragen`}>Austragen</button>
        </div>
      )}
    </li>
  )
}

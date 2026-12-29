import { timeRange } from '../lib/export'
import { shiftState } from '../lib/schedule'
import { clock, dateKey, shortDate } from '../lib/time'
import type { Shift } from '../lib/types'
import { Icon } from '../ui/Icon'
import { Names, Seats, Status } from '../ui/TaskParts'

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
  return (
    <li className={`card is-${state}${mine ? ' mine' : ''}`} data-task={s.title}>
      <div className="card-head">
        <div className="card-title">
          <H>{s.title}</H>
          {state === 'open' && !mine && <button className="btn" onClick={onJoin} disabled={locked} aria-busy={busy} aria-label={`${s.title}: eintragen`}>{busy ? 'Moment …' : 'Eintragen'}</button>}
        </div>
        <p className="card-when">{s.date === dateKey(now) ? 'Heute' : shortDate(s.date)}{s.timeText ? ':' : ','} {timeRange(s)}</p>
        <Status shift={s} now={now} />
      </div>
      {s.note && <p className="card-note">{s.note}</p>}
      {!s.cancelled && <Seats shift={s} uid={uid} now={now} />}
      <Names shift={s} uid={uid} />
      {state === 'open' && !mine && !sameClose && <p className="card-hint">Eintragen geht bis {clock(s.closesAt)} Uhr.</p>}
      {canLeave && (
        <div className="card-own">
          {onSeries && state !== 'closed' && <button className="btn" onClick={onSeries} disabled={locked}><Icon name="repeat" />Auch nächste Tage</button>}
          <button className="btn bad" onClick={onLeave} disabled={locked} aria-busy={busy} aria-label={`${s.title}, ${shortDate(s.date)}: austragen`}>Austragen</button>
        </div>
      )}
    </li>
  )
}

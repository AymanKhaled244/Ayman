import { clock, dateKey, duration, shortDate } from '../lib/time'
import { free, peopleList, shiftState, taken } from '../lib/schedule'
import type { Shift } from '../lib/types'
import { Icon, type IconName } from '../ui/Icon'
import { Niches } from './Niches'

export function when(s: Shift): string {
  if (!s.startAt) return 'Uhrzeit folgt'
  return s.endAt ? `${clock(s.startAt)} bis ${clock(s.endAt)} Uhr` : `ab ${clock(s.startAt)} Uhr`
}

const moment = (d: Date, date: string) => (dateKey(d) === date ? `um ${clock(d)} Uhr` : `am ${shortDate(dateKey(d))} um ${clock(d)} Uhr`)

function status(s: Shift, now: Date, mine: boolean): { icon: IconName; text: string; need?: boolean } {
  const gap = free(s)
  if (mine && !['cancelled', 'past'].includes(shiftState(s, now))) return { icon: 'check', text: 'Du bist eingetragen' }
  switch (shiftState(s, now)) {
    case 'cancelled': return { icon: 'close', text: 'Fällt aus' }
    case 'past': return { icon: 'check', text: 'Vorbei' }
    case 'full': return { icon: 'check', text: 'Voll besetzt' }
    case 'closed': return gap ? { icon: 'lock', text: `Geschlossen, ${gap} ${gap === 1 ? 'fehlt' : 'fehlen'}`, need: true } : { icon: 'lock', text: 'Geschlossen, voll besetzt' }
    case 'upcoming': return { icon: 'clock', text: `Noch ${gap} frei, öffnet ${moment(s.opensAt, s.date)}` }
    case 'open': return { icon: 'alert', text: gap === 1 ? 'Noch 1 Platz frei' : `Noch ${gap} Plätze frei`, need: true }
  }
}

interface Props {
  shift: Shift; uid: string; now: Date; online: boolean; busy: boolean; anyBusy: boolean
  onJoin: () => void; onLeave: () => void; onSeries?: () => void; level?: 'h2' | 'h3'
}

export function ShiftRow({ shift: s, uid, now, online, busy, anyBusy, onJoin, onLeave, onSeries, level: H = 'h2' }: Props) {
  const mine = uid in s.people
  const state = shiftState(s, now)
  const st = status(s, now, mine)
  const canLeave = mine && !s.cancelled && now < s.closesAt && state !== 'past'
  const names = peopleList(s)
  return (
    <li className={`row is-${state}${mine ? ' mine' : ''}`} data-task={s.title}>
      <div className="row-head">
        <div>
          <H>{s.title}</H>
          <p className="row-when"><Icon name="clock" /><span>{when(s)}</span></p>
        </div>
        {state === 'open' && !mine && (
          <button className="btn" onClick={onJoin} disabled={!online || anyBusy} aria-busy={busy} aria-label={`${s.title}: eintragen`}>
            {busy ? 'Moment' : 'Eintragen'}
          </button>
        )}
      </div>
      {s.note && <p className="row-note">{s.note}</p>}
      {!s.cancelled && <p className="row-count"><Niches shift={s} uid={uid} /><span>{taken(s)} von {s.seats} besetzt</span></p>}
      <p className="row-state">
        <span className={st.need ? 'tag need' : 'tag'}><Icon name={st.icon} />{st.text}</span>
        {canLeave && <span className="row-close">Austragen geht bis {s.date === dateKey(s.closesAt) && s.date !== dateKey(now) ? `${shortDate(s.date)}, ` : ''}{clock(s.closesAt)} Uhr</span>}
        {state === 'open' && !mine && <span className="row-close">Schließt um {clock(s.closesAt)} Uhr, noch {duration(s.closesAt.getTime() - now.getTime())}</span>}
      </p>
      {s.hasLeads && !s.cancelled && (
        <dl className="leads">
          <div><dt>Chef</dt><dd>{s.chief ?? 'noch offen'}</dd></div>
          <div><dt>Stellvertreter</dt><dd>{s.deputy ?? 'noch offen'}</dd></div>
        </dl>
      )}
      {names.length > 0 && (
        <ul className="names" aria-label={`Eingetragen für ${s.title}`}>
          {names.map((p) => <li key={p.key} className={p.key === uid ? 'me' : ''}>{p.name}{p.key === uid && ' (du)'}</li>)}
        </ul>
      )}
      {mine && (canLeave || onSeries) && (
        <div className="row-own">
          {onSeries && state !== 'closed' && state !== 'past' && (
            <button className="btn quiet" onClick={onSeries} disabled={!online || anyBusy}><Icon name="repeat" />Auch nächste Tage</button>
          )}
          {canLeave && (
            <button className="link bad" onClick={onLeave} disabled={!online || anyBusy} aria-label={`${s.title}, ${shortDate(s.date)}: austragen`}>Austragen</button>
          )}
        </div>
      )}
    </li>
  )
}

import { site } from '../lib/firebase'
import { free, peopleList, shiftState, taken } from '../lib/schedule'
import type { Shift } from '../lib/types'
import { Icon, type IconName } from './Icon'
import './task-parts.css'

/** Auf einen Blick: fehlt jemand, oder ist es voll? Immer Farbe und Text zusammen. */
function Status({ shift: s, now }: { shift: Shift; now: Date }) {
  const gap = free(s)
  const [kind, icon, text]: ['need' | 'full' | 'off', IconName | null, string] = (() => {
    switch (shiftState(s, now)) {
      case 'cancelled': return ['off', 'close', 'Fällt aus']
      case 'past': return ['off', null, 'Vorbei']
      case 'full': return ['full', 'check', 'Voll']
      case 'closed': return ['off', 'lock', 'Geschlossen']
      case 'upcoming': return ['off', null, `${gap} frei`]
      case 'open': return ['need', null, gap === 1 ? '1 fehlt' : `${gap} fehlen`]
    }
  })()
  return <span className={`state ${kind}`}>{icon && <Icon name={icon} />}{text}</span>
}

const ARCH = 'M1 45.2V18C1 10.5 8 8.8 13 5.6 16 3.7 17.3 2.4 18 1 18.7 2.4 20 3.7 23 5.6 28 8.8 35 10.5 35 18V45.2z'

/** Ein Torbogen je Platz: besetzte tragen den Anfangsbuchstaben, freie leuchten in Gold, der dunkle bist du. Darunter dasselbe als Text. */
export function Seats({ shift: s, uid, now }: { shift: Shift; uid?: string; now: Date }) {
  const people = peopleList(s)
  const lit = ['open', 'closed'].includes(shiftState(s, now))
  return (
    <div className="seats">
      {!s.cancelled && s.seats <= 20 && (
        <div className={lit ? 'arches lit' : 'arches'} aria-hidden="true">
          {Array.from({ length: s.seats }, (_, i) => {
            const p = people[i]
            return <svg key={i} viewBox="0 0 36 46" className={p ? (p.key === uid ? 'on me' : 'on') : ''}><path d={ARCH} />{p && <text x="18" y="33">{[...p.name][0]}</text>}</svg>
          })}
        </div>
      )}
      <p>{!s.cancelled && <span>{taken(s)} von {s.seats} {site().people}</span>}<Status shift={s} now={now} /></p>
    </div>
  )
}

const FEW = 3

/** Namen untereinander, der eigene zuerst. Ab fünf Leuten eingeklappt. */
export function Names({ shift: s, uid, extra }: { shift: Shift; uid?: string; extra?: (key: string, name: string) => React.ReactNode }) {
  const people = peopleList(s)
  const list = [...people.filter((p) => p.key === uid), ...people.filter((p) => p.key !== uid)]
  if (!list.length) return null
  const item = (p: (typeof list)[number]) => (
    <li key={p.key} className={p.key === uid ? 'me' : ''}><span>{p.name}{p.key === uid && ' (du)'}</span>{extra?.(p.key, p.name)}</li>
  )
  const rest = list.length > FEW + 1 ? list.slice(FEW) : []
  return (
    <div className="people">
      <ul aria-label={`Eingetragen bei ${s.title}`}>{list.slice(0, rest.length ? FEW : undefined).map(item)}</ul>
      {rest.length > 0 && <details><summary><span className="more">{rest.length} weitere Namen zeigen</span><span className="less">Weniger zeigen</span><Icon name="down" /></summary><ul>{rest.map(item)}</ul></details>}
    </div>
  )
}

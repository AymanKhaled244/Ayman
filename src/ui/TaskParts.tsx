import { site } from '../lib/firebase'
import { free, peopleList, shiftState, taken } from '../lib/schedule'
import { clock, dateKey, shortDate } from '../lib/time'
import type { Shift } from '../lib/types'
import { Icon, type IconName } from './Icon'
import './task-parts.css'

const moment = (d: Date, date: string) => (dateKey(d) === date ? `um ${clock(d)} Uhr` : `am ${shortDate(dateKey(d))} um ${clock(d)} Uhr`)

/** Auf einen Blick: fehlt jemand, oder ist es voll? Immer Farbe und Text zusammen. */
export function Status({ shift: s, now }: { shift: Shift; now: Date }) {
  const gap = free(s)
  const [kind, icon, text]: ['need' | 'full' | 'off', IconName, string] = (() => {
    switch (shiftState(s, now)) {
      case 'cancelled': return ['off', 'close', 'Fällt aus']
      case 'past': return ['off', 'check', 'Vorbei']
      case 'full': return ['full', 'check', 'Voll']
      case 'closed': return gap ? ['off', 'lock', `Geschlossen, ${gap} ${gap === 1 ? 'fehlt' : 'fehlen'}`] : ['full', 'check', 'Geschlossen, voll']
      case 'upcoming': return ['off', 'clock', `Öffnet ${moment(s.opensAt, s.date)}`]
      case 'open': return ['need', 'person', gap === 1 ? 'Noch 1 gesucht' : `Noch ${gap} gesucht`]
    }
  })()
  return <span className={`state ${kind}`}><Icon name={icon} />{text}</span>
}

/** "3 von 5 Helfern" mit Balken */
export function Meter({ shift: s, word = site().people }: { shift: Shift; word?: string }) {
  const full = free(s) === 0
  return (
    <div className={full ? 'meter full' : 'meter'}>
      <p>{taken(s)} von {s.seats} {word}</p>
      <svg viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="4" /><rect className="fill" width={s.seats ? Math.min(100, (taken(s) / s.seats) * 100) : 0} height="4" /></svg>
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

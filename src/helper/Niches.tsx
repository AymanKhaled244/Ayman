import { peopleList, shiftState } from '../lib/schedule'
import type { Shift } from '../lib/types'
import './niches.css'

const ARCH = 'M1 45.2V18C1 10.5 8 8.8 13 5.6 16 3.7 17.3 2.4 18 1 18.7 2.4 20 3.7 23 5.6 28 8.8 35 10.5 35 18V45.2z'

/** Jeder Platz ist ein Torbogen. Besetzte tragen den Anfangsbuchstaben, freie leuchten. Der Text daneben sagt dasselbe. */
export function Niches({ shift, uid, now }: { shift: Shift; uid: string; now: Date }) {
  const people = peopleList(shift)
  if (shift.seats > 20) return null
  const lit = ['open', 'closed'].includes(shiftState(shift, now))
  return (
    <span className={lit ? 'niches lit' : 'niches'} aria-hidden="true">
      {Array.from({ length: shift.seats }, (_, i) => {
        const p = people[i]
        return (
          <svg key={i} viewBox="0 0 36 46" className={p ? (p.key === uid ? 'on me' : 'on') : ''}>
            <path d={ARCH} />
            {p && <text x="18" y="33">{[...p.name][0]}</text>}
          </svg>
        )
      })}
    </span>
  )
}

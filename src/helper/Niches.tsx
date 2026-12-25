import type { Shift } from '../lib/types'

const ARCH = 'M2 25V12C2 6.5 5.5 4 10 1.5 14.5 4 18 6.5 18 12V25z'

/** Jeder Platz ist eine kleine Nische: gefüllt = besetzt, leer = frei, Punkt = du. Der Text daneben sagt dasselbe. */
export function Niches({ shift, uid }: { shift: Shift; uid: string }) {
  const n = Object.keys(shift.people).length
  const mine = uid in shift.people
  if (shift.seats > 20) return null
  return (
    <span className="niches" aria-hidden="true">
      {Array.from({ length: shift.seats }, (_, i) => (
        <svg key={i} viewBox="0 0 20 27" className={i < n ? 'on' : ''}>
          <path d={ARCH} />
          {mine && i === 0 && <circle cx="10" cy="16" r="3.2" />}
        </svg>
      ))}
    </span>
  )
}

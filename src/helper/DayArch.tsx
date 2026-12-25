import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { clock } from '../lib/time'

const PATH = 'M20 198V132C20 74 84 50 170 14 256 50 320 74 320 132V198'
const pct = (t: Date, a: Date, b: Date) => Math.min(1, Math.max(0, (t.getTime() - a.getTime()) / (b.getTime() - a.getTime())))

interface Props { now: Date; fajr: Date; maghrib: Date; opens: Date; closes: Date; closesLabel: string; children: ReactNode }

/** Der Fastentag als Bogen: links Fajr, rechts Iftar. Der helle Teil ist die Zeit zum Eintragen, die Sonne steht auf jetzt. */
export function DayArch({ now, fajr, maghrib, opens, closes, closesLabel, children }: Props) {
  const ref = useRef<SVGPathElement>(null)
  const [pos, setPos] = useState<{ sun: DOMPoint; end: DOMPoint } | null>(null)
  const day = now >= fajr && now < maghrib
  const at = pct(now, fajr, maghrib)
  const from = pct(opens, fajr, maghrib)
  const to = pct(closes, fajr, maghrib)
  useLayoutEffect(() => {
    const p = ref.current!
    const len = p.getTotalLength()
    setPos({ sun: p.getPointAtLength(at * len), end: p.getPointAtLength(to * len) })
  }, [at, to])
  return (
    <div className="arch">
      <svg viewBox="0 0 340 204" aria-hidden="true">
        <path ref={ref} d={PATH} className="arch-line" />
        {to > from && <path d={PATH} pathLength={1} className="arch-open" strokeDasharray={`0 ${from} ${to - from} 2`} />}
        {pos && to > 0 && to < 1 && <circle cx={pos.end.x} cy={pos.end.y} r="6" className="arch-stop" />}
        {pos && day && <circle cx={pos.sun.x} cy={pos.sun.y} r="10" className="arch-sun" />}
        {!day && <path className="arch-moon" d="M179 4A11 11 0 11166-9 8.7 8.7 0 00179 4z" />}
      </svg>
      <div className="arch-text">{children}</div>
      <dl className="arch-times">
        <div><dt>Fajr</dt><dd>{clock(fajr)}</dd></div>
        <div className="mid"><dt>{closesLabel}</dt><dd>{clock(closes)}</dd></div>
        <div><dt>Iftar</dt><dd>{clock(maghrib)}</dd></div>
      </dl>
    </div>
  )
}

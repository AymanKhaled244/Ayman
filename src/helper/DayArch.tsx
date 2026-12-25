import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { clock } from '../lib/time'

/** Kielbogen, wie die Kuppel im Logo */
export const GATE = 'M14 226V128C14 76 72 58 114 38 142 25 160 15 170 2 180 15 198 25 226 38 268 58 326 76 326 128'
const PATH = `${GATE}V226`
const INNER = 'M28 226V130C28 88 82 69 120 51 145 39 160 30 170 20 180 30 195 39 220 51 258 69 312 88 312 130V226'
const pct = (t: Date, a: Date, b: Date) => Math.min(1, Math.max(0, (t.getTime() - a.getTime()) / (b.getTime() - a.getTime())))

interface Props { now: Date; fajr: Date; maghrib: Date; opens: Date; closes: Date; children: ReactNode }

/** Der Fastentag als Bogen: links Fajr, rechts Iftar. Der helle Teil ist die Zeit zum Eintragen, die Sonne steht auf jetzt. */
export function DayArch({ now, fajr, maghrib, opens, closes, children }: Props) {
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
      <p className="arch-time"><span>Fajr</span><time>{clock(fajr)}</time></p>
      <div className="arch-gate">
        <svg viewBox="0 0 340 226" aria-hidden="true">
          <path d={PATH} className="arch-fill" />
          <path d={INNER} className="arch-inner" />
          <path ref={ref} d={PATH} className="arch-line" />
          {to > from && <path d={PATH} pathLength={1} className="arch-open" strokeDasharray={`0 ${from} ${to - from} 2`} />}
          {pos && to > 0 && to < 1 && <circle cx={pos.end.x} cy={pos.end.y} r="9" className="arch-stop" />}
          {pos && day && <circle cx={pos.sun.x} cy={pos.sun.y} r="15" className="arch-sun" />}
          {!day && <path className="arch-moon" transform="translate(-85 -20) scale(1.5)" d="M179 4A11 11 0 11166-9 8.7 8.7 0 00179 4z" />}
        </svg>
        <div className="arch-text">{children}</div>
      </div>
      <p className="arch-time"><span>Iftar</span><time>{clock(maghrib)}</time></p>
    </div>
  )
}

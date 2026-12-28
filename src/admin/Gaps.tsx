import { useState } from 'react'
import { timeRange } from '../lib/export'
import { free } from '../lib/schedule'
import { addDays, dateKey, longDate } from '../lib/time'
import type { Shift } from '../lib/types'
import { Icon } from '../ui/Icon'
import { firstDay, useAdmin, useShifts } from './ctx'
import { Bad, Loading } from './parts'

/** Klappt unter dem Tag auf: Wo fehlt in den nächsten Tagen jemand? */
export function Gaps() {
  const { cfg, goDay } = useAdmin()
  const [all, setAll] = useState(false)
  const from = firstDay(cfg)
  const week = addDays(from, 6)
  const { shifts, error } = useShifts(from, all && cfg.seasonEnd > week ? cfg.seasonEnd : week)
  const now = new Date()
  const gaps = shifts?.filter((s) => !s.cancelled && free(s) > 0 && !(s.endAt && s.endAt < now)) ?? []
  const days = new Map<string, Shift[]>()
  for (const s of gaps) days.set(s.date, [...(days.get(s.date) ?? []), s])
  const missing = gaps.reduce((n, s) => n + free(s), 0)

  return (
    <>
      <div className="adm-switch" role="group" aria-label="Zeitraum">
        <button aria-pressed={!all} onClick={() => setAll(false)}>7 Tage</button>
        <button aria-pressed={all} onClick={() => setAll(true)}>Ganzer Ramadan</button>
      </div>
      {from > cfg.seasonEnd ? <p className="note"><Icon name="calendar" /><span>Dieser Ramadan ist vorbei. Den nächsten legst du unter „Mehr“ an.</span></p>
        : error ? <Bad>{error}</Bad> : !shifts ? <Loading /> : !gaps.length ? (
          <p className="note" role="status"><Icon name="check" /><span>{shifts.length ? 'In dieser Zeit sind alle Plätze besetzt.' : 'Für diese Zeit gibt es noch keine Pläne.'}</span></p>
        ) : <>
          <p>{missing === 1 ? 'Es fehlt noch 1 Person' : `Es fehlen noch ${missing} Leute`} {all ? 'im ganzen Ramadan' : from === dateKey(now) ? 'in den nächsten 7 Tagen' : 'in den ersten 7 Tagen'}. Tipp auf eine Aufgabe, um den Tag zu öffnen.</p>
          {[...days].map(([date, list]) => (
            <section key={date}>
              <h3 className="adm-group">{date === dateKey(now) ? `Heute, ${longDate(date)}` : longDate(date)}</h3>
              <ul className="adm-rows tight">
                {list.map((s) => (
                  <li key={s.id}>
                    <button className="adm-jump" onClick={() => goDay(date)}>
                      <span><b>{s.title}</b><small>{timeRange(s)}</small></span>
                      <span className="adm-tag need">{free(s)} von {s.seats} frei</span>
                      <Icon name="next" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>}
    </>
  )
}

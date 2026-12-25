import { useEffect, useRef, useState } from 'react'
import { HelperError, type Member, PROBLEM_TEXT, type Problem, signOff, signUp, watchConfig, watchMember, watchShifts } from '../lib/helper-api'
import { DEFAULT_PRAYER, prayerTimes } from '../lib/prayer'
import { SERIES_DAYS, free, overlaps, shiftState } from '../lib/schedule'
import { addDays, clock, dateKey, duration, longDate, shortDate } from '../lib/time'
import type { AppConfig, Shift } from '../lib/types'
import { Icon, type IconName } from '../ui/Icon'
import { Sheet } from '../ui/Sheet'
import { useNow, useOnline, useWatch } from '../ui/hooks'
import { DayArch } from './DayArch'
import { Gate } from './Gate'
import { SeriesSheet } from './SeriesSheet'
import { SettingsSheet } from './SettingsSheet'
import { ShiftRow } from './ShiftRow'
import { timeRange } from '../lib/export'
import './helper.css'

type Tab = 'heute' | 'woche' | 'meine'
const TABS: [Tab, string, IconName][] = [['heute', 'Heute', 'clock'], ['woche', 'Woche', 'calendar'], ['meine', 'Meine Einsätze', 'person']]
const tabFromHash = (): Tab => TABS.find(([t]) => `#${t}` === location.hash)?.[0] ?? 'heute'

function useTab() {
  const [tab, set] = useState(tabFromHash)
  useEffect(() => {
    const f = () => { set(tabFromHash()); scrollTo(0, 0) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return tab
}

export function HelperApp() {
  const [member, setMember] = useState<Member | null>()
  const [problem, setProblem] = useState<Problem | null>(null)
  const [codeChanged, setCodeChanged] = useState(false)
  const [round, setRound] = useState(0)
  useWatch(() => watchMember(setMember, setProblem).catch((e) => { setProblem(e instanceof HelperError ? e.problem : navigator.onLine ? 'config' : 'offline'); return () => {} }), [round])

  if (problem) return (
    <main className="wrap full-note">
      <img src="/logo.png" alt="" width="96" height="96" />
      <h1>Der Plan lädt nicht</h1>
      <p>{PROBLEM_TEXT[problem]}</p>
      <button className="btn" onClick={() => { setProblem(null); setRound((r) => r + 1) }}>Noch mal versuchen</button>
    </main>
  )
  if (member === undefined) return <Loading />
  if (!member || codeChanged) return <Gate codeChanged={codeChanged} onEntered={() => { setCodeChanged(false); setRound((r) => r + 1) }} />
  return <Plan key={round} member={member} onLocked={() => setCodeChanged(true)} />
}

function Loading() {
  return (
    <div aria-busy="true">
      <div className="day-head skeleton-head" />
      <div className="wrap"><p className="vh" role="status">Der Plan lädt.</p><ul className="rows">{[0, 1, 2].map((i) => <li className="row skeleton" key={i}><span /><span /><span /></li>)}</ul></div>
    </div>
  )
}

function Plan({ member, onLocked }: { member: Member; onLocked: () => void }) {
  const { uid, name } = member
  const now = useNow()
  const online = useOnline()
  const tab = useTab()
  const today = dateKey(now)
  const [wide, setWide] = useState(tab !== 'heute')
  const [config, setConfig] = useState<AppConfig | null>()
  const [data, setData] = useState<{ shifts: Shift[]; to: string } | null>(null)
  const [failed, setFailed] = useState<Problem | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [series, setSeries] = useState<{ id: string; fresh: boolean } | null>(null)
  const [clash, setClash] = useState<{ shift: Shift; others: Shift[] } | null>(null)
  const [leaving, setLeaving] = useState<Shift | null>(null)
  const [settings, setSettings] = useState(false)
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null)
  const timer = useRef(0)

  // Heute reicht zum Start. Die nächsten Tage lädt die Seite erst, wenn sie jemand braucht, das spart Lesezugriffe.
  useEffect(() => { if (tab !== 'heute') setWide(true) }, [tab])
  const to = wide ? addDays(today, SERIES_DAYS) : today
  const denied = (p: Problem) => (p === 'denied' ? onLocked() : setFailed(p))
  useWatch(() => watchConfig(setConfig, denied), [])
  useWatch(() => watchShifts(today, to, (shifts) => { setData({ shifts, to }); setFailed(null) }, denied), [today, to])

  const say = (text: string, bad = false) => {
    clearTimeout(timer.current)
    setToast({ text, bad })
    timer.current = window.setTimeout(() => setToast(null), bad ? 8000 : 5000)
  }

  const shifts = data?.shifts ?? []
  const todays = shifts.filter((s) => s.date === today)
  const mine = shifts.filter((s) => uid in s.people)
  const sameClose = new Set(todays.filter((s) => !s.cancelled).map((s) => s.closesAt.getTime())).size === 1

  async function join(s: Shift, sure = false) {
    const others = overlaps(s, mine)
    if (others.length && !sure) return setClash({ shift: s, others })
    setClash(null)
    setBusy(s.id)
    try {
      await signUp(s.id, name)
      // Die Serie hängt am heutigen Tag, so steht es auch in den Rules.
      if (s.date === today) { setWide(true); setSeries({ id: s.id, fresh: true }) }
      else say(`Du bist bei ${s.title} am ${shortDate(s.date)} eingetragen.`)
    } catch (e) {
      say(PROBLEM_TEXT[e instanceof HelperError ? e.problem : 'unknown'], true)
    } finally {
      setBusy(null)
    }
  }

  async function leave(s: Shift) {
    setLeaving(null)
    setBusy(s.id)
    try {
      await signOff(s.id)
      say(`Du bist bei ${s.title} am ${shortDate(s.date)} ausgetragen.`)
    } catch (e) {
      say(PROBLEM_TEXT[e instanceof HelperError ? e.problem : 'unknown'], true)
    } finally {
      setBusy(null)
    }
  }

  const row = (s: Shift, level: 'h2' | 'h3' = 'h2') => (
    <ShiftRow
      key={s.id} shift={s} uid={uid} now={now} online={online} busy={busy === s.id} anyBusy={busy !== null} level={level} sameClose={s.date === today && sameClose}
      onJoin={() => join(s)} onLeave={() => setLeaving(s)}
      onSeries={s.date === today ? () => { setWide(true); setSeries({ id: s.id, fresh: false }) } : undefined}
    />
  )
  const seriesShift = series && shifts.find((s) => s.id === series.id)

  return (
    <div className="app">
      <DayHead today={today} now={now} shifts={todays} config={config ?? null} compact={tab !== 'heute'} title={tab === 'heute' ? longDate(today) : tab === 'woche' ? 'Die nächsten 7 Tage' : 'Meine Einsätze'} onSettings={() => setSettings(true)} />
      {!online && <div className="wrap"><p className="note need offline" role="status"><Icon name="offline" /><span>Du bist offline. Du siehst den letzten Stand, Eintragen geht erst wieder mit Internet.</span></p></div>}
      <main className="wrap">
        {config?.test && today <= config.test.to && <p className="note need trial"><Icon name="alert" /><span>Testbetrieb: Probier ruhig alles aus. Diese Einträge löschen wir später.</span></p>}
        {failed && <p className="note bad" role="alert"><Icon name="alert" /><span>{PROBLEM_TEXT[failed]}</span></p>}
        {!data && !failed && <ul className="rows" aria-busy="true">{[0, 1, 2].map((i) => <li className="row skeleton" key={i}><span /><span /><span /></li>)}</ul>}
        {data && tab === 'heute' && (todays.length ? <><ul className="rows">{todays.map((s) => row(s))}</ul><Share shifts={todays} now={now} /></> : <NoDay config={config} today={today} />)}
        {data && tab === 'woche' && <Week shifts={shifts.filter((s) => s.date > today)} ready={data.to === to} row={row} />}
        {data && tab === 'meine' && <Mine shifts={mine} row={row} />}
      </main>
      <footer className="wrap foot">
        <p>Dein Name im Plan: <strong>{name}</strong></p>
        <nav aria-label="Rechtliches"><a href="/impressum">Impressum</a><a href="/datenschutz">Datenschutz</a><a href="/admin">Orga-Team</a></nav>
      </footer>
      <nav className="tabs" aria-label="Ansicht">
        {TABS.map(([t, label, icon]) => <a key={t} href={`#${t}`} aria-current={tab === t ? 'page' : undefined}><Icon name={icon} />{label}</a>)}
      </nav>
      <div aria-live="polite" className="toasts">{toast && <p className="toast"><Icon name={toast.bad ? 'alert' : 'check'} /><span>{toast.text}</span></p>}</div>

      {clash && (
        <Sheet title="Zur gleichen Zeit eingetragen" onClose={() => setClash(null)}>
          <p>Du hast schon {clash.others.map((o) => `${o.title} (${timeRange(o)})`).join(' und ')}. {clash.shift.title} geht von {timeRange(clash.shift)}.</p>
          <div className="actions">
            <button className="btn" onClick={() => join(clash.shift, true)}>Trotzdem eintragen</button>
            <button className="btn quiet" onClick={() => setClash(null)}>Abbrechen</button>
          </div>
        </Sheet>
      )}
      {leaving && (
        <Sheet title={`Bei ${leaving.title} austragen?`} onClose={() => setLeaving(null)}>
          <p>{longDate(leaving.date)}. Dein Platz wird wieder frei.</p>
          <div className="actions">
            <button className="btn bad" onClick={() => leave(leaving)}>Austragen</button>
            <button className="btn quiet" onClick={() => setLeaving(null)}>Platz behalten</button>
          </div>
        </Sheet>
      )}
      {seriesShift && <SeriesSheet today={seriesShift} shifts={shifts} uid={uid} name={name} fresh={series!.fresh} ready={data!.to === to && wide} onClose={(m) => { setSeries(null); if (m) say(m) }} />}
      {settings && <SettingsSheet name={name} onClose={(m) => { setSettings(false); if (m) say(m) }} />}
    </div>
  )
}

function DayHead({ today, now, shifts, config, compact, title, onSettings }: {
  today: string; now: Date; shifts: Shift[]; config: AppConfig | null; compact: boolean; title: string; onSettings: () => void
}) {
  const p = prayerTimes(today, config?.prayer ?? DEFAULT_PRAYER)
  const live = shifts.filter((s) => !s.cancelled)
  const opens = live.length ? new Date(Math.min(...live.map((s) => s.opensAt.getTime()))) : p.fajr
  const closes = live.length ? new Date(Math.max(...live.map((s) => s.closesAt.getTime()))) : p.asr
  const until = Math.abs(closes.getTime() - p.asr.getTime()) < 60000 ? `bis Asr, ${clock(closes)}` : `bis ${clock(closes)} Uhr`
  return (
    <header className="day-head">
      <div className="wrap">
        <div className="brand">
          <img src="/logo.png" alt="" width="52" height="52" />
          <span>Verein der Zukunft</span>
          <button className="gear" onClick={onSettings} aria-label="Einstellungen"><Icon name="settings" /></button>
        </div>
        <div className="head-main">
        <div><h1>{title}</h1>{!compact && live.length > 0 && <Summary shifts={shifts} now={now} />}</div>
        {!compact && live.length > 0 && (
          <DayArch now={now} fajr={p.fajr} maghrib={p.maghrib} opens={opens} closes={closes}>
            {now < opens ? <><span>Eintragen öffnet in</span><strong>{duration(opens.getTime() - now.getTime())}</strong></>
              : now < closes ? <><span>Eintragen geht noch</span><strong>{duration(closes.getTime() - now.getTime())}</strong><span>{until}</span></>
                : <><strong>Geschlossen</strong><span>Morgen ab Fajr geht es weiter</span></>}
          </DayArch>
        )}
        </div>
      </div>
    </header>
  )
}

function Summary({ shifts, now }: { shifts: Shift[]; now: Date }) {
  const gap = shifts.filter((s) => !['cancelled', 'past'].includes(shiftState(s, now))).reduce((n, s) => n + free(s), 0)
  return <p className="summary">{gap === 0 ? 'Heute sind alle Plätze besetzt.' : gap === 1 ? 'Heute fehlt noch 1 Helfer.' : `Heute fehlen noch ${gap} Helfer.`}</p>
}

/** Nur Aufgaben und Zahlen, keine Namen. */
function Share({ shifts, now }: { shifts: Shift[]; now: Date }) {
  const open = shifts.filter((s) => shiftState(s, now) === 'open')
  if (!open.length) return null
  const until = new Date(Math.max(...open.map((s) => s.closesAt.getTime())))
  const text = `Assalamu alaikum, für heute suchen wir noch Helfer:\n${open.map((s) => `• ${s.title}: noch ${free(s)}`).join('\n')}\n\nEintragen bis ${clock(until)} Uhr: ${location.origin}`
  return <p className="share"><a className="btn quiet" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><Icon name="share" />In WhatsApp teilen</a></p>
}

function NoDay({ config, today }: { config: AppConfig | null | undefined; today: string }) {
  if (config && today < config.seasonStart) return <div className="empty"><h2>Bald geht es los</h2><p>Der Ramadan beginnt am {longDate(config.seasonStart)}. Ab Fajr kannst du dich hier eintragen.</p></div>
  if (config && today > config.seasonEnd) return <div className="empty"><h2>Der Ramadan ist vorbei</h2><p>Danke an alle, die geholfen haben. Im nächsten Jahr geht es hier weiter.</p></div>
  return <div className="empty"><h2>Heute gibt es keine Aufgaben</h2><p>Schau in der Woche nach, was als Nächstes ansteht.</p></div>
}

function groupByDay(shifts: Shift[]): [string, Shift[]][] {
  const days = new Map<string, Shift[]>()
  for (const s of shifts) days.set(s.date, [...(days.get(s.date) ?? []), s])
  return [...days]
}

function Week({ shifts, ready, row }: { shifts: Shift[]; ready: boolean; row: (s: Shift, level: 'h3') => React.ReactNode }) {
  const byDay = groupByDay(shifts)
  if (!ready) return <ul className="rows" aria-busy="true">{[0, 1, 2].map((i) => <li className="row skeleton" key={i}><span /><span /><span /></li>)}</ul>
  if (!byDay.length) return <div className="empty"><h2>Noch keine Aufgaben</h2><p>Für die nächsten 7 Tage hat das Orga-Team nichts geplant.</p></div>
  return (
    <>
      <p className="lead">Eintragen geht am jeweiligen Tag. Willst du mehrere Tage übernehmen, trag dich heute ein und tippe auf „Auch nächste Tage“.</p>
      {byDay.map(([date, list], i) => {
        const gap = list.reduce((n, s) => n + (s.cancelled ? 0 : free(s)), 0)
        return (
          <details className="day" key={date} open={i === 0}>
            <summary><h2>{longDate(date)}</h2><span className={gap ? 'tag need' : 'tag'}>{!gap && <Icon name="check" />}{gap ? `${gap} frei` : 'Voll'}</span><Icon name="down" /></summary>
            <ul className="rows">{list.map((s) => row(s, 'h3'))}</ul>
          </details>
        )
      })}
    </>
  )
}

function Mine({ shifts, row }: { shifts: Shift[]; row: (s: Shift, level: 'h3') => React.ReactNode }) {
  if (!shifts.length) return <div className="empty"><h2>Du bist noch nirgends eingetragen</h2><p>Such dir unter „Heute“ eine Aufgabe aus.</p><a className="btn" href="#heute">Zu den Aufgaben</a></div>
  const byDay = groupByDay(shifts)
  return <>{byDay.map(([date, list]) => <section className="mine-day" key={date}><h2>{longDate(date)}</h2><ul className="rows">{list.map((s) => row(s, 'h3'))}</ul></section>)}</>
}

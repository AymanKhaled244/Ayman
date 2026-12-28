import { useEffect, useRef, useState } from 'react'
import { HelperError, type Member, PROBLEM_TEXT, type Problem, signOff, signUp, watchConfig, watchMember, watchMessages, watchShifts } from '../lib/helper-api'
import { site } from '../lib/firebase'
import { DEFAULT_PRAYER, prayerTimes } from '../lib/prayer'
import { SERIES_DAYS, free, overlaps, shiftState } from '../lib/schedule'
import { addDays, clock, dateKey, longDate, shortDate } from '../lib/time'
import type { AppConfig, Message, Shift } from '../lib/types'
import { Icon, type IconName } from '../ui/Icon'
import { Important } from '../ui/Important'
import { Sheet } from '../ui/Sheet'
import { useNow, useOnline, useWatch } from '../ui/hooks'
import { Board } from './Board'
import { Gate, NameSheet } from './Gate'
import { SeriesSheet } from './SeriesSheet'
import { TaskCard } from './TaskCard'
import { askText, timeRange } from '../lib/export'
import './helper.css'

type Tab = 'heute' | 'woche' | 'meine' | 'feedback'
const TABS: [Tab, string, IconName][] = [['heute', 'Heute', 'clock'], ['woche', 'Woche', 'calendar'], ['meine', 'Meine', 'person'], ['feedback', 'Feedback', 'pin']]
const TITLE: Record<Tab, string> = { heute: '', woche: 'Die nächsten 7 Tage', meine: 'Meine Einsätze', feedback: 'Feedback' }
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
  if (!member) return <Gate onEntered={() => setRound((r) => r + 1)} />
  return <Plan key={round} member={member} />
}

function Loading() {
  return (
    <div aria-busy="true">
      <div className="day-head skeleton-head" />
      <div className="wrap"><p className="vh" role="status">Der Plan lädt.</p><ul className="cards">{[0, 1, 2].map((i) => <li className="card skeleton" key={i}><span /><span /><span /></li>)}</ul></div>
    </div>
  )
}

function Plan({ member }: { member: Member }) {
  const { uid, name } = member
  const now = useNow()
  const online = useOnline()
  const tab = useTab()
  const today = dateKey(now)
  const [wide, setWide] = useState(tab === 'woche' || tab === 'meine')
  const [config, setConfig] = useState<AppConfig | null>()
  const [data, setData] = useState<{ shifts: Shift[]; to: string } | null>(null)
  const [failed, setFailed] = useState<Problem | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [series, setSeries] = useState<{ id: string; fresh: boolean } | null>(null)
  const [clash, setClash] = useState<{ shift: Shift; others: Shift[] } | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [naming, setNaming] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef(0)

  // Heute reicht zum Start. Die nächsten Tage lädt die Seite erst, wenn sie jemand braucht, das spart Lesezugriffe.
  useEffect(() => { if (tab === 'woche' || tab === 'meine') setWide(true) }, [tab])
  const to = wide ? addDays(today, SERIES_DAYS) : today
  useWatch(() => watchConfig(setConfig, setFailed), [])
  useWatch(() => watchMessages(setMessages, setFailed), [])
  useWatch(() => watchShifts(today, to, (shifts) => { setData({ shifts, to }); setFailed(null) }, setFailed), [today, to])

  const say = (text: string, bad = false, undo?: () => void) => {
    clearTimeout(timer.current)
    setToast({ text, bad, undo })
    timer.current = window.setTimeout(() => setToast(null), bad || undo ? 8000 : 5000)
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

  /** Ein Tipp trägt aus. Wer sich vertippt hat, holt den Platz mit „Rückgängig“ zurück, solange ihn niemand nimmt. */
  async function leave(s: Shift) {
    const via = s.people[uid]?.via
    setBusy(s.id)
    try {
      await signOff(s.id)
      const back = new Date() >= s.opensAt || via
      say(`Du bist bei ${s.title} ausgetragen.`, false, back ? () => void undo(s, via) : undefined)
    } catch (e) {
      say(PROBLEM_TEXT[e instanceof HelperError ? e.problem : 'unknown'], true)
    } finally {
      setBusy(null)
    }
  }

  async function undo(s: Shift, via?: string) {
    setToast(null)
    setBusy(s.id)
    try {
      await signUp(s.id, name, new Date() >= s.opensAt ? undefined : via)
      say(`Du bist wieder bei ${s.title} eingetragen.`)
    } catch (e) {
      say(PROBLEM_TEXT[e instanceof HelperError ? e.problem : 'unknown'], true)
    } finally {
      setBusy(null)
    }
  }

  const row = (s: Shift, level: 'h2' | 'h3' = 'h2') => (
    <TaskCard
      key={s.id} shift={s} uid={uid} now={now} online={online} busy={busy === s.id} anyBusy={busy !== null} level={level} sameClose={s.date === today && sameClose}
      onJoin={() => join(s)} onLeave={() => leave(s)}
      onSeries={s.date === today ? () => { setWide(true); setSeries({ id: s.id, fresh: false }) } : undefined}
    />
  )
  const seriesShift = series && shifts.find((s) => s.id === series.id)

  return (
    <div className="app">
      <Head today={today} now={now} shifts={todays} config={config ?? null} tab={tab} name={name} onName={() => setNaming(true)} />
      {!online && <div className="wrap"><p className="note need offline" role="status"><Icon name="offline" /><span>Du bist offline. Du siehst den letzten Stand, Eintragen geht erst wieder mit Internet.</span></p></div>}
      <main className="wrap">
        {tab !== 'feedback' && <Important messages={messages} />}
        {config?.test && today <= config.test.to && <p className="note trial"><Icon name="alert" /><span>Testbetrieb: Probier ruhig alles aus. Diese Einträge löschen wir später.</span></p>}
        {failed && <p className="note bad" role="alert"><Icon name="alert" /><span>{PROBLEM_TEXT[failed]}</span></p>}
        {!data && !failed && tab !== 'feedback' && <ul className="cards" aria-busy="true">{[0, 1, 2].map((i) => <li className="card skeleton" key={i}><span /><span /><span /></li>)}</ul>}
        {data && tab === 'heute' && (todays.length ? <><ul className="cards">{todays.map((s) => row(s))}</ul><Share shifts={todays} now={now} /></> : <NoDay config={config} today={today} />)}
        {data && tab === 'woche' && <Week shifts={shifts.filter((s) => s.date > today)} ready={data.to === to} row={row} />}
        {data && tab === 'meine' && <Mine shifts={mine} row={row} />}
        {tab === 'feedback' && <Board now={now} online={online} />}
      </main>
      <footer className="wrap foot">
        <nav aria-label="Rechtliches"><a href="/impressum">Impressum</a><a href="/datenschutz">Datenschutz</a><a href="/leitung">Leitung</a></nav>
      </footer>
      <nav className="tabs" aria-label="Ansicht">
        {TABS.map(([t, label, icon]) => <a key={t} href={`#${t}`} aria-current={tab === t ? 'page' : undefined}><Icon name={icon} />{label}</a>)}
      </nav>
      <div aria-live="polite" className="toasts">{toast && <p className="toast"><Icon name={toast.bad ? 'alert' : 'check'} /><span>{toast.text}</span>{toast.undo && <button onClick={toast.undo}>Rückgängig</button>}</p>}</div>

      {clash && (
        <Sheet title="Zur gleichen Zeit eingetragen" onClose={() => setClash(null)}>
          <p>Du hast schon {clash.others.map((o) => `${o.title} (${timeRange(o)})`).join(' und ')}. {clash.shift.title} geht von {timeRange(clash.shift)}.</p>
          <div className="actions">
            <button className="btn" onClick={() => join(clash.shift, true)}>Trotzdem eintragen</button>
            <button className="btn quiet" onClick={() => setClash(null)}>Abbrechen</button>
          </div>
        </Sheet>
      )}
      {seriesShift && <SeriesSheet today={seriesShift} shifts={shifts} uid={uid} name={name} fresh={series!.fresh} ready={data!.to === to && wide} onClose={(m) => { setSeries(null); if (m) say(m) }} />}
      {naming && <NameSheet name={name} onClose={(m) => { setNaming(false); if (m) say(m) }} />}
    </div>
  )
}

interface Toast { text: string; bad?: boolean; undo?: () => void }

function Head({ today, now, shifts, config, tab, name, onName }: {
  today: string; now: Date; shifts: Shift[]; config: AppConfig | null; tab: Tab; name: string; onName: () => void
}) {
  const p = prayerTimes(today, config?.prayer ?? DEFAULT_PRAYER)
  const live = shifts.filter((s) => !s.cancelled)
  const opens = live.length ? new Date(Math.min(...live.map((s) => s.opensAt.getTime()))) : p.fajr
  const closes = live.length ? new Date(Math.max(...live.map((s) => s.closesAt.getTime()))) : p.asr
  const asr = Math.abs(closes.getTime() - p.asr.getTime()) < 60000
  return (
    <header className="day-head">
      <div className="wrap">
        <div className="brand">
          <img src="/logo.png" alt="" width="52" height="52" />
          <div><p>{site().name}</p><p className="who">{name}<button onClick={onName}>Name ändern</button></p></div>
        </div>
        <h1>{TITLE[tab] || longDate(today)}</h1>
        {tab === 'heute' && live.length > 0 && <>
          <Summary shifts={shifts} now={now} />
          <dl className="times">
            <div><dt>Eintragen</dt><dd>{now < opens ? `ab ${clock(opens)} Uhr` : now < closes ? `bis ${asr ? 'Asr, ' : ''}${clock(closes)} Uhr` : 'morgen ab Fajr'}</dd></div>
            <div><dt>Iftar</dt><dd>{clock(p.maghrib)} Uhr</dd></div>
          </dl>
        </>}
      </div>
    </header>
  )
}

function Summary({ shifts, now }: { shifts: Shift[]; now: Date }) {
  const gap = shifts.filter((s) => !['cancelled', 'past'].includes(shiftState(s, now))).reduce((n, s) => n + free(s), 0)
  return <p className="summary">{gap === 0 ? 'Heute sind alle Plätze besetzt.' : gap === 1 ? 'Heute fehlt noch 1 Helfer.' : `Heute fehlen noch ${gap} Helfer.`}</p>
}

function Share({ shifts, now }: { shifts: Shift[]; now: Date }) {
  const open = shifts.filter((s) => shiftState(s, now) === 'open')
  if (!open.length) return null
  return <p className="share"><a className="btn quiet" href={`https://wa.me/?text=${encodeURIComponent(askText(open, location.origin))}`} target="_blank" rel="noopener noreferrer"><Icon name="share" />In WhatsApp teilen</a></p>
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
  if (!ready) return <ul className="cards" aria-busy="true">{[0, 1, 2].map((i) => <li className="card skeleton" key={i}><span /><span /><span /></li>)}</ul>
  if (!byDay.length) return <div className="empty"><h2>Noch keine Aufgaben</h2><p>Für die nächsten 7 Tage hat die Leitung nichts geplant.</p></div>
  return (
    <>
      <p className="lead">Für mehrere Tage trägst du dich heute ein und tippst auf „Auch nächste Tage“.</p>
      {byDay.map(([date, list], i) => {
        const gap = list.reduce((n, s) => n + (s.cancelled ? 0 : free(s)), 0)
        return (
          <details className="day" key={date} open={i === 0}>
            <summary><h2>{longDate(date)}</h2><span className={gap ? 'state need' : 'state full'}>{gap ? `${gap} fehlen` : 'Voll'}</span><Icon name="down" /></summary>
            <ul className="cards">{list.map((s) => row(s, 'h3'))}</ul>
          </details>
        )
      })}
    </>
  )
}

function Mine({ shifts, row }: { shifts: Shift[]; row: (s: Shift, level: 'h3') => React.ReactNode }) {
  if (!shifts.length) return <div className="empty"><h2>Du bist noch nirgends eingetragen</h2><p>Such dir unter „Heute“ eine Aufgabe aus.</p><a className="btn" href="#heute">Zu den Aufgaben</a></div>
  const byDay = groupByDay(shifts)
  return <>{byDay.map(([date, list]) => <section className="mine-day" key={date}><h2>{longDate(date)}</h2><ul className="cards">{list.map((s) => row(s, 'h3'))}</ul></section>)}</>
}

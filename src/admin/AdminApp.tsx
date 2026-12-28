import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type Access, type AdminConfig, type Area, officeOf, prepare, textOf, watchAccess, watchAreas } from '../lib/admin-api'
import { setLook, site } from '../lib/firebase'
import { dateKey } from '../lib/time'
import type { Task } from '../lib/types'
import { Icon, type IconName } from '../ui/Icon'
import { useOnline, useWatch } from '../ui/hooks'
import { DayTab } from './DayTab'
import { FeedbackTab } from './FeedbackTab'
import { Gate } from './Gate'
import { NoticesTab } from './NoticesTab'
import { SettingsTab } from './SettingsTab'
import { Setup } from './Setup'
import { TasksTab } from './TasksTab'
import './admin.css'
import { type AdminCtx, Ctx, type Tab, firstDay } from './ctx'
import { Bad, Loading } from './parts'

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'tag', label: 'Tag', icon: 'calendar' },
  { id: 'wichtig', label: 'Wichtig', icon: 'alert' },
  { id: 'feedback', label: 'Feedback', icon: 'pin' },
  { id: 'aufgaben', label: 'Aufgaben', icon: 'list' },
  { id: 'mehr', label: 'Mehr', icon: 'settings' },
]

interface Say { text: string; bad: boolean }

const readTab = (): Tab => TABS.find((t) => `#${t.id}` === location.hash)?.id ?? 'tag'

function useHash(): Tab {
  const [tab, set] = useState<Tab>(readTab)
  useEffect(() => {
    const on = () => { set(readTab()); scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return tab
}

const Broken = ({ text }: { text: string }) => (
  <main className="adm-wrap"><div className="adm-gate"><Bad>{text}</Bad><button className="btn" onClick={() => location.reload()}>Neu laden</button></div></main>
)

export function AdminApp() {
  const [access, setAccess] = useState<Access | null>(null)
  const [error, setError] = useState('')
  const [home, setHome] = useState('/')
  const online = useOnline()
  useWatch(() => watchAccess((a) => { setAccess(a); setError('') }, setError), [])
  useEffect(() => { document.title = `Leitung | ${site().name}` }, [])

  return (
    <div className="adm">
      <header className="adm-top">
        <div className="adm-wrap">
          <img src="/icon-192.png" alt="" width="40" height="40" />
          <p>Leitung<span>Ramadan-Helferplan</span></p>
          <a href={home}>Zur Seite</a>
        </div>
      </header>
      {!online && <p className="adm-offline" role="status"><Icon name="offline" />Du bist offline. Ändern geht erst wieder mit Internet.</p>}
      {error ? <Broken text={error} />
        : !access ? <main className="adm-wrap adm-main"><Loading /></main>
          : access.kind === 'admin' ? <Desk key={access.uid} onSite={setHome} />
            : <main className="adm-wrap"><Gate /></main>}
    </div>
  )
}

/** Ein Login, alle Webseiten. Der Umschalter steht immer ganz oben. */
function Desk({ onSite }: { onSite: (url: string) => void }) {
  const [areas, setAreas] = useState<Area[]>()
  const [area, setArea] = useState(site().area)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  useWatch(() => watchAreas(setAreas, setError), [])
  const started = useRef(false)
  useEffect(() => {
    if (!areas || started.current) return
    started.current = true
    prepare(areas).catch((e) => setError(textOf(e))).finally(() => setReady(true))
  }, [areas])
  const here = areas?.find((a) => a.id === area) ?? areas?.[0]
  // Die Farbe zeigt, welche Webseite gerade dran ist.
  useEffect(() => {
    if (!here) return
    setLook(here.look)
    onSite(here.id === site().area ? '/' : here.url)
  }, [here?.look, here?.id, here?.url])
  if (error) return <Broken text={error} />
  if (!areas || !ready) return <main className="adm-wrap adm-main"><p role="status">Einen Moment, ich bereite den Plan vor. Lass die Seite offen.</p><Loading /></main>
  if (!here) return <Broken text="Es ist noch keine Seite eingerichtet." />
  return (
    <>
      {areas.length > 1 && (
        <section className="adm-sites" aria-label="Webseite">
          <div className="adm-wrap" role="group" aria-label="Webseite wählen">{areas.map((a) => <button key={a.id} aria-pressed={a.id === here.id} onClick={() => setArea(a.id)}>{a.id === here.id && <Icon name="check" />}{a.label}</button>)}</div>
        </section>
      )}
      <Office key={here.id} area={here} />
    </>
  )
}

function Office({ area }: { area: Area }) {
  const [office] = useState(() => officeOf(area.id))
  const [cfg, setCfg] = useState<AdminConfig | null>()
  const [tasks, setTasks] = useState<Task[]>()
  const [error, setError] = useState('')
  const [picked, setPicked] = useState('')
  const [say, setSay] = useState<Say | null>(null)
  const [busy, setBusy] = useState(false)
  // Die Einrichtung bleibt sichtbar, bis alle Tage stehen, auch wenn die Einstellungen schon da sind.
  const [settingUp, setSettingUp] = useState(false)
  const working = useRef(false)
  const tab = useHash()
  useWatch(() => office.watchAdminConfig(setCfg, setError), [])
  useWatch(() => office.watchTasks(setTasks, setError), [])

  useEffect(() => {
    if (!say) return
    const t = setTimeout(() => setSay(null), say.bad ? 9000 : 5000 + say.text.length * 30)
    return () => clearTimeout(t)
  }, [say])

  const run = useCallback<AdminCtx['run']>(async (action) => {
    if (working.current) return false
    working.current = true
    setBusy(true); setSay(null)
    try {
      const text = await action()
      if (text) setSay({ text, bad: false })
      return true
    } catch (e) {
      setSay({ text: textOf(e), bad: true })
      return false
    } finally {
      working.current = false
      setBusy(false)
    }
  }, [])
  const goDay = useCallback((date: string) => { setPicked(date); if (readTab() !== 'tag') location.hash = 'tag' }, [])
  const date = picked || (cfg ? firstDay(cfg) : '')
  const ctx = useMemo<AdminCtx | null>(() => (cfg && tasks ? { cfg, tasks, office, label: area.label, people: area.people, date, goDay, run, busy } : null), [cfg, tasks, office, area, date, goDay, run, busy])

  if (error) return <Broken text={error} />
  if (cfg === null || settingUp) {
    return (
      <main className="adm-wrap">
        <Setup office={office} busy={busy} onSetUp={async (action) => { setSettingUp(true); const ok = await run(action); setSettingUp(false); return ok }} />
        <Toast say={say} />
      </main>
    )
  }
  if (!ctx) return <main className="adm-wrap adm-main"><Loading /></main>

  const remind = dateKey(new Date()) > ctx.cfg.seasonEnd && ctx.cfg.namesDeletedFor !== ctx.cfg.seasonEnd
  return (
    <Ctx.Provider value={ctx}>
      <nav className="adm-nav" aria-label="Bereiche">
        <div className="adm-wrap">
          {TABS.map((t) => <a key={t.id} href={`#${t.id}`} aria-current={t.id === tab ? 'page' : undefined}><Icon name={t.icon} />{t.label}</a>)}
        </div>
      </nav>
      <main className="adm-wrap adm-main">
        {remind && tab !== 'mehr' && <p className="note need"><Icon name="alert" /><span>Der Ramadan ist vorbei. <a href="#mehr">Lösch jetzt die Namen der Helfer.</a></span></p>}
        {tab === 'tag' && <DayTab />}
        {tab === 'wichtig' && <NoticesTab />}
        {tab === 'feedback' && <FeedbackTab />}
        {tab === 'aufgaben' && <TasksTab />}
        {tab === 'mehr' && <SettingsTab />}
      </main>
      <Toast say={say} />
    </Ctx.Provider>
  )
}

/** Als Popover liegt die Meldung auch über einem offenen Dialog, sonst wären Fehler dort unsichtbar. */
function Toast({ say }: { say: Say | null }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current!
    // Ältere Browser kennen Popover nicht, dort steht die Meldung normal auf der Seite.
    if (!('showPopover' in el)) return
    if (el.matches(':popover-open')) el.hidePopover()
    if (say) el.showPopover()
  }, [say])
  return (
    <div ref={ref} popover="manual" className="toast adm-toast" role={say?.bad ? 'alert' : 'status'}>
      {say && <><Icon name={say.bad ? 'alert' : 'check'} /><span>{say.text}</span></>}
    </div>
  )
}

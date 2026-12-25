import { type FormEvent, useState } from 'react'
import { type TaskDraft, addPerson, overrideDay, removePerson, resetDay, setLeads } from '../lib/admin-api'
import { dayPlanText, seatsLeft, timeRange } from '../lib/export'
import { buildShift, free, peopleList, taken } from '../lib/schedule'
import { addDays, clock, dateKey, longDate } from '../lib/time'
import type { Shift, TimeRef } from '../lib/types'
import { Niches } from '../helper/Niches'
import { Icon } from '../ui/Icon'
import { Sheet } from '../ui/Sheet'
import { TaskForm } from './TaskForm'
import { firstDay, useAdmin, useShifts } from './ctx'
import { Bad, Confirm, CopyButton, Loading, NO_NAME, NameFields, isEmptyName, joinName, splitName } from './parts'

type Open =
  | { kind: 'add' | 'leads' | 'edit' | 'reset'; id: string }
  | { kind: 'remove'; id: string; key: string; name: string }
  | { kind: 'share' }

export function DayTab() {
  const { cfg, tasks, date, goDay, run, busy } = useAdmin()
  const { shifts, error } = useShifts(date, date)
  const [open, setOpen] = useState<Open | null>(null)
  const today = dateKey(new Date())
  const jump = firstDay(cfg, today)
  const close = () => setOpen(null)
  const act = async (fn: () => Promise<void>, text: string) => { if (await run(async () => { await fn(); return text })) close() }
  const current = open && 'id' in open ? shifts?.find((s) => s.id === open.id) : undefined

  const gaps = shifts?.filter((s) => !s.cancelled && free(s) > 0) ?? []
  const rest = shifts?.filter((s) => !gaps.includes(s)) ?? []
  const missing = gaps.reduce((n, s) => n + free(s), 0)
  const rows = (list: Shift[]) => <ul className="adm-rows">{list.map((s) => <Row key={s.id} s={s} onOpen={setOpen} />)}</ul>

  return (
    <>
      <div className="adm-daynav">
        <button className="btn quiet" onClick={() => goDay(addDays(date, -1))}><Icon name="back" /><span className="vh">Tag zurück</span></button>
        <div>
          <h1>{longDate(date)}</h1>
          {date === today && <p>Heute</p>}
        </div>
        <button className="btn quiet" onClick={() => goDay(addDays(date, 1))}><Icon name="next" /><span className="vh">Tag weiter</span></button>
      </div>
      <div className="adm-daypick">
        <label className="vh" htmlFor="adm-date">Datum wählen</label>
        <input id="adm-date" type="date" value={date} onChange={(e) => e.target.value && goDay(e.target.value)} />
        {date !== jump && <button className="btn quiet" onClick={() => goDay(jump)}>{jump === today ? 'Heute' : 'Erster Tag'}</button>}
        {!!shifts?.length && <button className="btn share" onClick={() => setOpen({ kind: 'share' })}><Icon name="share" />Tagesplan für WhatsApp</button>}
      </div>

      {error ? <Bad>{error}</Bad> : !shifts ? <Loading /> : !shifts.length ? (
        <div className="adm-empty">
          <h2>Kein Plan für diesen Tag</h2>
          <p>{date < cfg.seasonStart || date > cfg.seasonEnd ? `Der Ramadan geht vom ${longDate(cfg.seasonStart)} bis ${longDate(cfg.seasonEnd)}.` : 'Leg im Bereich „Aufgaben“ eine Aufgabe an oder erzeuge die Tage unter „Zeitraum“ neu.'}</p>
        </div>
      ) : <>
        {gaps.length > 0 && <section>
          <h2 className="adm-group">{missing === 1 ? 'Hier fehlt noch 1 Person' : `Hier fehlen noch ${missing} Leute`}</h2>
          {rows(gaps)}
        </section>}
        {rest.length > 0 && <section>
          <h2 className="adm-group">{gaps.length ? 'Fertig geplant' : 'Alles besetzt'}</h2>
          {rows(rest)}
        </section>}
      </>}

      {open?.kind === 'share' && shifts && <ShareSheet text={dayPlanText(shifts, date)} onClose={close} />}
      {open?.kind === 'add' && current && <AddSheet s={current} busy={busy} onClose={close} onAdd={(name) => act(() => addPerson(current.id, name), `${name} ist bei ${current.title} eingetragen.`)} />}
      {open?.kind === 'leads' && current && <LeadsSheet s={current} busy={busy} onClose={close} onSave={(c, d) => act(() => setLeads(current.id, c, d), 'Chef und Stellvertreter für diesen Tag gespeichert.')} />}
      {open?.kind === 'remove' && current && (
        <Confirm title={`${open.name} austragen?`} action="Austragen" busy={busy} onClose={close} onYes={() => act(() => removePerson(current.id, open.key), `${open.name} ist ausgetragen.`)}>
          <p>Der Platz bei {current.title} am {longDate(date)} wird wieder frei.</p>
        </Confirm>
      )}
      {open?.kind === 'reset' && current && (
        <Confirm title="Zurück auf Standard?" action="Zurücksetzen" busy={busy} onClose={close} onYes={() => {
          const task = tasks.find((t) => t.id === current.taskId)
          if (task) void act(() => resetDay(current, task, cfg), `${current.title} läuft an diesem Tag wieder wie sonst.`)
        }}>
          <p>{current.title} bekommt am {longDate(date)} wieder die Angaben aus dem Bereich „Aufgaben“. Eingetragene Helfer bleiben.</p>
        </Confirm>
      )}
      {open?.kind === 'edit' && current && <EditSheet s={current} busy={busy} onClose={close} onSave={(d, cancelled) => act(
        () => overrideDay(current.id, buildShift({ ...d, id: current.taskId, order: current.order }, date, cfg.prayer), cancelled),
        `${d.title} ist für diesen Tag geändert.`,
      )} />}
    </>
  )
}

function Row({ s, onOpen }: { s: Shift; onOpen: (o: Open) => void }) {
  const { tasks } = useAdmin()
  const people = peopleList(s)
  const n = free(s)
  return (
    <li className="adm-shift">
      <div className="adm-row-head">
        <div>
          <h3>{s.title}</h3>
          <p className="adm-meta">{timeRange(s)}{s.custom ? ', für diesen Tag geändert' : ''}</p>
          {s.note && <p className="adm-meta">{s.note}</p>}
        </div>
      </div>
      <p className="adm-row-seats">
        {!s.cancelled && <><Niches shift={s} uid="" now={new Date()} /><span className="vh">{taken(s)} von {s.seats} besetzt</span></>}
        {s.cancelled
          ? <span className="adm-tag"><Icon name="close" />Fällt aus</span>
          : n > 0 ? <span className="adm-tag need">{n === 1 ? '1 fehlt' : `${n} fehlen`}</span> : <span className="adm-tag"><Icon name="check" />Voll</span>}
      </p>
      {s.hasLeads && (
        <dl className="adm-leads">
          <div><dt>Chef</dt><dd>{s.chief ?? 'noch offen'}</dd></div>
          <div><dt>Stellvertreter</dt><dd>{s.deputy ?? 'noch offen'}</dd></div>
        </dl>
      )}
      {people.length > 0 && (
        <ul className="adm-people">
          {people.map((p) => (
            <li key={p.key}>
              <span>{p.name}</span>
              <button onClick={() => onOpen({ kind: 'remove', id: s.id, key: p.key, name: p.name })}><Icon name="close" /><span className="vh">{p.name} bei {s.title} austragen</span></button>
            </li>
          ))}
        </ul>
      )}
      <div className="adm-row-actions">
        {!s.cancelled && n > 0 && <button className="btn quiet" onClick={() => onOpen({ kind: 'add', id: s.id })}><Icon name="plus" />Person eintragen<span className="vh"> bei {s.title}</span></button>}
        {s.hasLeads && <button className="link" onClick={() => onOpen({ kind: 'leads', id: s.id })}>Chef festlegen</button>}
        <button className="link" onClick={() => onOpen({ kind: 'edit', id: s.id })}>Tag ändern<span className="vh"> bei {s.title}</span></button>
        {(s.custom || s.leadsCustom) && tasks.some((t) => t.id === s.taskId) && <button className="link" onClick={() => onOpen({ kind: 'reset', id: s.id })}>Zurück auf Standard</button>}
      </div>
    </li>
  )
}

function ShareSheet({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <Sheet title="Tagesplan für WhatsApp" onClose={onClose}>
      <label className="vh" htmlFor="adm-plan">Text</label>
      <textarea id="adm-plan" readOnly rows={12} value={text} onFocus={(e) => e.target.select()} />
      <div className="actions">
        <CopyButton text={text} label="Text kopieren" />
        <a className="btn quiet" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">In WhatsApp öffnen</a>
        <button className="btn quiet" onClick={onClose}>Schließen</button>
      </div>
    </Sheet>
  )
}

function AddSheet({ s, busy, onAdd, onClose }: { s: Shift; busy: boolean; onAdd: (name: string) => void; onClose: () => void }) {
  const [n, set] = useState(NO_NAME)
  const [wrong, setWrong] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const name = joinName(n)
    if (name) onAdd(name)
    else setWrong(true)
  }
  return (
    <Sheet keepOpen title={`Bei ${s.title} eintragen`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p>{free(s) ? seatsLeft(free(s)) : 'Alle Plätze sind belegt'}. Nur ein Admin kann diese Person wieder austragen.</p>
        <NameFields value={n} autoFocus onChange={(v) => { set(v); setWrong(false) }} />
        {wrong && <Bad>Trag den Vornamen und einen Buchstaben vom Nachnamen ein.</Bad>}
        <div className="actions">
          <button className="btn" disabled={busy} aria-busy={busy}>Eintragen</button>
          <button type="button" className="btn quiet" onClick={onClose}>Abbrechen</button>
        </div>
      </form>
    </Sheet>
  )
}

function LeadsSheet({ s, busy, onSave, onClose }: { s: Shift; busy: boolean; onSave: (chief: string | null, deputy: string | null) => void; onClose: () => void }) {
  const [chief, setChief] = useState(splitName(s.chief))
  const [deputy, setDeputy] = useState(splitName(s.deputy))
  const [wrong, setWrong] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const [c, d] = [chief, deputy].map((n) => (isEmptyName(n) ? null : joinName(n) ?? undefined))
    if (c === undefined || d === undefined) return setWrong(true)
    onSave(c, d)
  }
  return (
    <Sheet keepOpen title={`${s.title}: Chef festlegen`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p>Gilt nur für {longDate(s.date)}. Leere Felder heißen „noch offen“.</p>
        <NameFields prefix="Chef: " value={chief} onChange={(v) => { setChief(v); setWrong(false) }} />
        <NameFields prefix="Stellvertreter: " value={deputy} onChange={(v) => { setDeputy(v); setWrong(false) }} />
        {wrong && <Bad>Jeder Name braucht einen Vornamen und einen Buchstaben vom Nachnamen.</Bad>}
        <div className="actions">
          <button className="btn" disabled={busy} aria-busy={busy}>Speichern</button>
          <button type="button" className="btn quiet" onClick={onClose}>Abbrechen</button>
        </div>
      </form>
    </Sheet>
  )
}

const DAY = 86400000
/** Einen gespeicherten Zeitpunkt wieder als feste Uhrzeit bearbeitbar machen. */
function asRef(at: Date | null, date: string): TimeRef {
  if (!at) return { kind: 'none' }
  const before = Math.round((Date.parse(date) - Date.parse(dateKey(at))) / DAY)
  return { kind: 'clock', time: clock(at), ...(before ? { daysBefore: before } : {}) }
}

function EditSheet({ s, busy, onSave, onClose }: { s: Shift; busy: boolean; onSave: (d: TaskDraft, cancelled: boolean) => void; onClose: () => void }) {
  const { cfg } = useAdmin()
  const [cancelled, setCancelled] = useState(s.cancelled)
  const { title, note, seats, hasLeads, chief, deputy } = s
  const start: TaskDraft = {
    title, note, seats, hasLeads, chief, deputy,
    start: s.timeText ? { kind: 'text', text: s.timeText } : asRef(s.startAt, s.date),
    // Ohne Tagesversatz: Ein Ende nach Mitternacht erkennt buildShift selbst.
    end: s.endAt ? { kind: 'clock', time: clock(s.endAt) } : { kind: 'none' },
    opens: asRef(s.opensAt, s.date), closes: asRef(s.closesAt, s.date),
  }
  return (
    <Sheet keepOpen title={`${s.title} an diesem Tag ändern`} onClose={onClose}>
      <p>Gilt nur für {longDate(s.date)}.</p>
      <TaskForm forDay start={start} days={[s.date]} cfg={cfg.prayer} busy={busy} submit="Für diesen Tag speichern" onSave={(d) => onSave(d, cancelled)} onClose={onClose}>
        <label className="check"><input type="checkbox" checked={cancelled} onChange={(e) => setCancelled(e.target.checked)} /><span>Fällt an diesem Tag aus</span></label>
        {cancelled && taken(s) > 0 && <p className="note need"><Icon name="alert" /><span>{taken(s) === 1 ? '1 Person ist' : `${taken(s)} Leute sind`} eingetragen. Sag Bescheid.</span></p>}
      </TaskForm>
    </Sheet>
  )
}

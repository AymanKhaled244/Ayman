import { type FormEvent, useState } from 'react'
import type { TaskDraft } from '../lib/admin-api'
import { dayPlanText, seatsLeft, timeRange } from '../lib/export'
import { buildShift, free, shiftState, taken } from '../lib/schedule'
import { addDays, clock, dateKey, longDate } from '../lib/time'
import type { Shift, TimeRef } from '../lib/types'
import { Icon } from '../ui/Icon'
import { Sheet } from '../ui/Sheet'
import { Names, Seats, Status } from '../ui/TaskParts'
import { Gaps } from './Gaps'
import { TaskForm } from './TaskForm'
import { firstDay, useAdmin, useShifts } from './ctx'
import { Bad, Confirm, CopyButton, Field, Loading, cleanName } from './parts'

type Open =
  | { kind: 'add' | 'edit' | 'reset'; id: string }
  | { kind: 'remove'; id: string; key: string; name: string }
  | { kind: 'share' }

export function DayTab() {
  const { cfg, tasks, office, date, goDay, run, busy } = useAdmin()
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
  const rows = (list: Shift[]) => <ul className="cards">{list.map((s) => <Row key={s.id} s={s} onOpen={setOpen} />)}</ul>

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
          <p>{date < cfg.seasonStart || date > cfg.seasonEnd ? `Der Ramadan geht vom ${longDate(cfg.seasonStart)} bis ${longDate(cfg.seasonEnd)}.` : 'Leg im Bereich „Aufgaben“ eine Aufgabe an oder erzeuge die Tage unter „Mehr“ neu.'}</p>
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

      <details className="adm-next"><summary><h2>Wo fehlt noch jemand?</h2><Icon name="down" /></summary><Gaps /></details>

      {open?.kind === 'share' && shifts && <ShareSheet text={dayPlanText(shifts, date)} onClose={close} />}
      {open?.kind === 'add' && current && <AddSheet s={current} busy={busy} onClose={close} onAdd={(name) => act(() => office.addPerson(current.id, name), `${name} ist bei ${current.title} eingetragen.`)} />}
      {open?.kind === 'remove' && current && (
        <Confirm title={`${open.name} austragen?`} action="Austragen" busy={busy} onClose={close} onYes={() => act(() => office.removePerson(current.id, open.key), `${open.name} ist ausgetragen.`)}>
          <p>Der Platz bei {current.title} am {longDate(date)} wird wieder frei.</p>
        </Confirm>
      )}
      {open?.kind === 'reset' && current && (
        <Confirm title="Zurück auf Standard?" action="Zurücksetzen" busy={busy} onClose={close} onYes={() => {
          const task = tasks.find((t) => t.id === current.taskId)
          if (task) void act(() => office.resetDay(current, task, cfg), `${current.title} läuft an diesem Tag wieder wie sonst.`)
        }}>
          <p>{current.title} bekommt am {longDate(date)} wieder die Angaben aus dem Bereich „Aufgaben“. Eingetragene Helfer bleiben.</p>
        </Confirm>
      )}
      {open?.kind === 'edit' && current && <EditSheet s={current} busy={busy} onClose={close} onSave={(d, cancelled) => act(
        () => office.overrideDay(current.id, buildShift({ ...d, id: current.taskId, order: current.order }, date, cfg.prayer), cancelled),
        `${d.title} ist für diesen Tag geändert.`,
      )} />}
    </>
  )
}

function Row({ s, onOpen }: { s: Shift; onOpen: (o: Open) => void }) {
  const { tasks, people } = useAdmin()
  const n = free(s)
  const now = new Date()
  return (
    <li className={`card is-${shiftState(s, now)}`} data-task={s.title}>
      <div className="card-head">
        <div>
          <h3>{s.title}</h3>
          <p className="card-when">{timeRange(s)}{s.custom ? ', für diesen Tag geändert' : ''}</p>
        </div>
        <Status shift={s} now={now} />
      </div>
      {s.note && <p className="card-note">{s.note}</p>}
      {!s.cancelled && <Seats shift={s} now={now} word={people} />}
      <Names shift={s} extra={(key, name) => (
        <button className="adm-x" onClick={() => onOpen({ kind: 'remove', id: s.id, key, name })}><Icon name="close" /><span className="vh">{name} bei {s.title} austragen</span></button>
      )} />
      <div className="adm-row-actions">
        {!s.cancelled && n > 0 && <button className="btn quiet" onClick={() => onOpen({ kind: 'add', id: s.id })}><Icon name="plus" />Person eintragen<span className="vh"> bei {s.title}</span></button>}
        <button className="link" onClick={() => onOpen({ kind: 'edit', id: s.id })}>Tag ändern<span className="vh"> bei {s.title}</span></button>
        {s.custom && tasks.some((t) => t.id === s.taskId) && <button className="link" onClick={() => onOpen({ kind: 'reset', id: s.id })}>Zurück auf Standard</button>}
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
  const [text, setText] = useState('')
  const [wrong, setWrong] = useState(false)
  const name = cleanName(text)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (name) onAdd(name)
    else setWrong(true)
  }
  return (
    <Sheet keepOpen title={`Bei ${s.title} eintragen`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p>{free(s) ? seatsLeft(free(s)) : 'Alle Plätze sind belegt'}. Nur die Leitung kann diese Person wieder austragen.</p>
        <Field label="Name" hint={name ? `Im Plan steht: ${name}` : 'Vom Nachnamen bleibt nur der erste Buchstabe.'} wrong={wrong ? 'Schreib den Namen nur mit Buchstaben.' : undefined}>
          {(id, d) => <input id={id} aria-describedby={d} aria-invalid={wrong} maxLength={60} autoComplete="off" autoCapitalize="words" autoFocus value={text} onChange={(e) => { setText(e.target.value); setWrong(false) }} />}
        </Field>
        <div className="actions">
          <button className="btn" disabled={busy} aria-busy={busy}>Eintragen</button>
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
  const { title, note, seats } = s
  const start: TaskDraft = {
    title, note, seats,
    start: s.timeText ? { kind: 'text', text: s.timeText } : asRef(s.startAt, s.date),
    // Ohne Tagesversatz: Ein Ende nach Mitternacht erkennt buildShift selbst.
    end: s.endAt ? { kind: 'clock', time: clock(s.endAt) } : { kind: 'none' },
    opens: asRef(s.opensAt, s.date), closes: asRef(s.closesAt, s.date),
  }
  return (
    <Sheet keepOpen title={`${s.title} an diesem Tag ändern`} onClose={onClose}>
      <p>Gilt nur für {longDate(s.date)}.</p>
      <TaskForm start={start} days={[s.date]} cfg={cfg.prayer} busy={busy} submit="Für diesen Tag speichern" onSave={(d) => onSave(d, cancelled)} onClose={onClose}>
        <label className="check"><input type="checkbox" checked={cancelled} onChange={(e) => setCancelled(e.target.checked)} /><span>Fällt an diesem Tag aus</span></label>
        {cancelled && taken(s) > 0 && <p className="note need"><Icon name="alert" /><span>{taken(s) === 1 ? '1 Person ist' : `${taken(s)} Leute sind`} eingetragen. Sag Bescheid.</span></p>}
      </TaskForm>
    </Sheet>
  )
}

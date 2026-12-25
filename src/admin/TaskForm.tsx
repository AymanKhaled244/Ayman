import { type FormEvent, type ReactNode, useId, useState } from 'react'
import type { TaskDraft } from '../lib/admin-api'
import { PRAYERS, PRAYER_LABEL } from '../lib/prayer'
import { buildShift, resolveRef } from '../lib/schedule'
import { clock, dateKey, shortDate } from '../lib/time'
import type { Prayer, PrayerConfig, TimeRef } from '../lib/types'
import { Bad, Field, NO_NAME, NameFields, isEmptyName, joinName, splitName } from './parts'

/** "30 Min. vor Maghrib", "18:00 Uhr", "Fajr, 3 Tage vorher" */
export function refText(r: TimeRef): string {
  const early = 'daysBefore' in r && r.daysBefore ? `, ${r.daysBefore === 1 ? '1 Tag' : `${r.daysBefore} Tage`} vorher` : ''
  switch (r.kind) {
    case 'none': return 'Uhrzeit folgt'
    case 'text': return r.text
    case 'clock': return `${r.time} Uhr${early}`
    case 'prayer': return `${r.offset ? `${Math.abs(r.offset)} Min. ${r.offset < 0 ? 'vor' : 'nach'} ` : ''}${PRAYER_LABEL[r.prayer]}${early}`
    case 'beforeStart': return `${r.minutes} Min. vor Beginn`
  }
}

export function complete(r: TimeRef): boolean {
  if (r.kind === 'clock') return /^\d\d:\d\d$/.test(r.time) && Number.isFinite(r.daysBefore ?? 0)
  if (r.kind === 'prayer') return Number.isFinite(r.offset) && Number.isFinite(r.daysBefore ?? 0)
  if (r.kind === 'text') return !!r.text.trim()
  if (r.kind === 'beforeStart') return Number.isFinite(r.minutes)
  return true
}

/** Erster Fehler in Klartext, oder ''. Prüft alle Tage, weil Gebetszeiten wandern. */
export function draftProblem(d: TaskDraft, days: string[], cfg: PrayerConfig): string {
  if (!d.title.trim()) return 'Gib der Aufgabe einen Namen.'
  if (!Number.isInteger(d.seats) || d.seats < 0 || d.seats > 60) return 'Trag eine Zahl von 0 bis 60 bei den Plätzen ein.'
  if (!complete(d.start)) return d.start.kind === 'text' ? 'Schreib beim Beginn hinein, was die Helfer lesen sollen.' : 'Beim Beginn fehlt die Uhrzeit.'
  if (!complete(d.end)) return 'Beim Ende fehlt die Uhrzeit.'
  if (d.start.kind === 'none' && d.end.kind !== 'none') return 'Trag zuerst einen Beginn ein, dann das Ende.'
  if (!complete(d.opens)) return 'Es fehlt, wann das Eintragen öffnet.'
  if (!complete(d.closes)) return 'Es fehlt, wann das Eintragen schließt.'
  for (const day of days) {
    const s = buildShift({ ...d, id: 'x', order: 0 }, day, cfg)
    if (s.closesAt <= s.opensAt) return `Am ${shortDate(day)} würde das Eintragen um ${clock(s.closesAt)} Uhr schließen, aber erst um ${clock(s.opensAt)} Uhr öffnen.`
  }
  return ''
}

const num = (n: number) => (Number.isFinite(n) ? n : '')

type Kind = TimeRef['kind']
type Side = 'before' | 'at' | 'after'

function TimeRefEditor({ label, value, onChange, kinds, none = '', deadline, preview }: {
  label: string; value: TimeRef; onChange: (r: TimeRef) => void; kinds: Kind[]; none?: string; deadline?: boolean; preview: string
}) {
  const id = useId()
  const text: Record<Kind, string> = { none, text: 'In Worten', clock: 'Feste Uhrzeit', prayer: 'Nach Gebetszeit', beforeStart: 'Vor Beginn der Aufgabe' }
  const days = 'daysBefore' in value ? value.daysBefore ?? 0 : 0
  // Die Richtung steht extra, weil ein leeres Minutenfeld (NaN) kein Vorzeichen hat.
  const [side, setSide] = useState<Side>(value.kind === 'prayer' && value.offset ? (value.offset < 0 ? 'before' : 'after') : 'at')
  const pick = (kind: Kind) => {
    const early = days ? { daysBefore: days } : {}
    setSide('at')
    if (kind === 'none') onChange({ kind })
    else if (kind === 'text') onChange({ kind, text: 'Ganzer Tag' })
    else if (kind === 'clock') onChange({ kind, time: '', ...early })
    else if (kind === 'prayer') onChange({ kind, prayer: 'maghrib', offset: 0, ...early })
    else onChange({ kind, minutes: 60 })
  }
  const setDays = (n: number) => { if (value.kind === 'clock' || value.kind === 'prayer') onChange({ ...value, daysBefore: n }) }
  const move = (s: Side, minutes: number) => {
    setSide(s)
    if (value.kind === 'prayer') onChange({ ...value, offset: s === 'at' ? 0 : s === 'before' ? -minutes : minutes })
  }
  const minutes = value.kind === 'prayer' ? Math.abs(value.offset) : 0

  return (
    <fieldset className="adm-time">
      <legend>{label}</legend>
      <label className="vh" htmlFor={`${id}-k`}>{label}: Art der Zeitangabe</label>
      <select id={`${id}-k`} value={value.kind} onChange={(e) => pick(e.target.value as Kind)}>
        {kinds.map((k) => <option key={k} value={k}>{text[k]}</option>)}
      </select>
      {value.kind === 'text' && <>
        <label className="vh" htmlFor={`${id}-w`}>{label}: Text</label>
        <input id={`${id}-w`} maxLength={40} value={value.text} onChange={(e) => onChange({ kind: 'text', text: e.target.value })} />
      </>}
      {value.kind === 'clock' && <>
        <label className="vh" htmlFor={`${id}-t`}>{label}: Uhrzeit</label>
        <input id={`${id}-t`} type="time" value={value.time} onChange={(e) => onChange({ ...value, time: e.target.value })} />
      </>}
      {value.kind === 'prayer' && (
        <div className="adm-time-row">
          {side !== 'at' && <label className="adm-unit"><input type="number" inputMode="numeric" min={0} max={600} value={num(minutes)} onChange={(e) => move(side, e.target.valueAsNumber)} /><span>Min.</span></label>}
          <label className="vh" htmlFor={`${id}-s`}>{label}: vor oder nach dem Gebet</label>
          <select id={`${id}-s`} value={side} onChange={(e) => move(e.target.value as Side, minutes || 30)}>
            <option value="before">vor</option><option value="at">genau zu</option><option value="after">nach</option>
          </select>
          <label className="vh" htmlFor={`${id}-p`}>{label}: Gebet</label>
          <select id={`${id}-p`} value={value.prayer} onChange={(e) => onChange({ ...value, prayer: e.target.value as Prayer })}>
            {PRAYERS.map((p) => <option key={p} value={p}>{PRAYER_LABEL[p]}</option>)}
          </select>
        </div>
      )}
      {value.kind === 'beforeStart' && (
        <label className="adm-unit"><input type="number" inputMode="numeric" min={0} max={1440} value={num(value.minutes)} onChange={(e) => onChange({ ...value, minutes: e.target.valueAsNumber })} /><span>Minuten vor Beginn</span></label>
      )}
      {deadline && (value.kind === 'clock' || value.kind === 'prayer') && (
        <label className="adm-unit"><input type="number" inputMode="numeric" min={0} max={30} value={num(days)} onChange={(e) => setDays(e.target.valueAsNumber)} /><span>Tage vorher (0 = am selben Tag)</span></label>
      )}
      <p className="hint" aria-live="polite">{preview}</p>
    </fieldset>
  )
}

/** Für Vorlagen und für einzelne Tage. Bei einem Tag fallen Chef und Stellvertreter weg, die stehen in der Tagesansicht. */
export function TaskForm({ start, days, cfg, forDay, busy, submit, onSave, onClose, children }: {
  start: TaskDraft; days: string[]; cfg: PrayerConfig; forDay?: boolean; busy: boolean; submit: string
  onSave: (d: TaskDraft) => void; onClose: () => void; children?: ReactNode
}) {
  const [d, set] = useState(start)
  const [chief, setChief] = useState(start.chief ? splitName(start.chief) : NO_NAME)
  const [deputy, setDeputy] = useState(start.deputy ? splitName(start.deputy) : NO_NAME)
  const [error, setError] = useState('')
  const [windowOpen, setWindowOpen] = useState(false)
  const day = days[0]!
  const on = <K extends keyof TaskDraft>(k: K) => (v: TaskDraft[K]) => { set((x) => ({ ...x, [k]: v })); setError('') }

  const startAt = complete(d.start) ? resolveRef(d.start, day, cfg) : null
  const show = (r: TimeRef, empty: string) => {
    if (!complete(r)) return 'Da fehlt noch etwas.'
    const at = resolveRef(r, day, cfg, startAt)
    return at ? `Am ${shortDate(dateKey(at))} um ${clock(at)} Uhr` : empty
  }

  const save = (e: FormEvent) => {
    e.preventDefault()
    const leads = !forDay && d.hasLeads
    const names = [chief, deputy].map((n) => (isEmptyName(n) ? null : joinName(n) ?? undefined))
    if (leads && names.includes(undefined)) return setError('Chef und Stellvertreter brauchen Vorname und einen Buchstaben, oder du lässt beide Felder leer.')
    const next: TaskDraft = {
      ...d, ...(d.start.kind === 'text' ? { start: { kind: 'text', text: d.start.text.trim() }, end: { kind: 'none' } } : {}), title: d.title.trim(), note: d.note.trim(),
      chief: forDay ? start.chief : leads ? names[0] ?? null : null,
      deputy: forDay ? start.deputy : leads ? names[1] ?? null : null,
    }
    const p = draftProblem(next, days, cfg)
    if (p) { if (p.includes('Eintragen')) setWindowOpen(true); return setError(p) }
    onSave(next)
  }

  return (
    <form className="stack" onSubmit={save} noValidate>
      <Field label="Name der Aufgabe">{(id) => <input id={id} maxLength={60} value={d.title} onChange={(e) => on('title')(e.target.value)} />}</Field>
      <Field label="Beschreibung" hint="Kurzer Hinweis für die Helfer. Kann leer bleiben.">
        {(id, h) => <textarea id={id} aria-describedby={h} rows={2} maxLength={200} value={d.note} onChange={(e) => on('note')(e.target.value)} />}
      </Field>
      <Field label="Plätze" hint={d.hasLeads ? 'Ohne Chef und Stellvertreter' : undefined}>
        {(id, h) => <input id={id} aria-describedby={h} type="number" inputMode="numeric" min={0} max={60} value={num(d.seats)} onChange={(e) => on('seats')(e.target.valueAsNumber)} />}
      </Field>
      {!forDay && <label className="check"><input type="checkbox" checked={d.hasLeads} onChange={(e) => on('hasLeads')(e.target.checked)} /><span>Diese Aufgabe hat einen Chef und einen Stellvertreter</span></label>}
      {!forDay && d.hasLeads && <>
        <NameFields prefix="Chef: " value={chief} onChange={(v) => { setChief(v); setError('') }} />
        <NameFields prefix="Stellvertreter: " value={deputy} onChange={(v) => { setDeputy(v); setError('') }} />
        <p className="adm-meta">Gilt für alle kommenden Tage. Einzelne Tage änderst du im Bereich „Tag“.</p>
      </>}
      <TimeRefEditor label="Beginn" value={d.start} onChange={on('start')} kinds={['none', 'clock', 'prayer', 'text']} none="Uhrzeit folgt" preview={show(d.start, d.start.kind === 'text' ? `Helfer sehen „${d.start.text.trim()}“.` : 'Helfer sehen „Uhrzeit folgt“.')} />
      {d.start.kind !== 'text' && <TimeRefEditor label="Ende" value={d.end} onChange={on('end')} kinds={['none', 'clock', 'prayer']} none="Kein Ende angegeben" preview={show(d.end, 'Ohne Ende kann die Seite nicht vor Überschneidungen warnen.')} />}
      <details className="adm-window" open={windowOpen} onToggle={(e) => setWindowOpen(e.currentTarget.open)}>
        <summary>Eintragen: {refText(d.opens)} bis {refText(d.closes)}</summary>
        <div className="stack">
      <TimeRefEditor label="Eintragen öffnet" value={d.opens} onChange={on('opens')} kinds={['clock', 'prayer']} deadline preview={show(d.opens, '')} />
      <TimeRefEditor label="Eintragen schließt" value={d.closes} onChange={on('closes')} kinds={['clock', 'prayer', 'beforeStart']} deadline preview={show(d.closes, 'Ohne Beginn schließt das Eintragen zu Asr.')} />
        </div>
      </details>
      {children}
      {error && <Bad>{error}</Bad>}
      <div className="actions">
        <button className="btn" disabled={busy} aria-busy={busy}>{submit}</button>
        <button type="button" className="btn quiet" onClick={onClose}>Abbrechen</button>
      </div>
    </form>
  )
}

import { type FormEvent, useRef, useState } from 'react'
import { PASSWORD_MIN, changePassword, logout } from '../lib/admin-api'
import { type Backup, csv, parseBackup, serializeBackup } from '../lib/export'
import { clock, dateKey, longDate } from '../lib/time'
import { Icon } from '../ui/Icon'
import { Season, Trial } from './Season'
import { useAdmin } from './ctx'
import { Bad, Confirm, Field, download } from './parts'

/** Alles, was die Leitung selten braucht */
export function SettingsTab() {
  const { cfg } = useAdmin()
  return (
    <>
      <h1>Mehr</h1>
      <Season key={`${cfg.seasonStart}/${cfg.seasonEnd}`} />
      <Trial /><Data /><Names /><Password />
      <p><button className="btn quiet" onClick={() => void logout()}>Abmelden</button></p>
    </>
  )
}

function Password() {
  const { run, busy } = useAdmin()
  const [open, setOpen] = useState(false)
  const [old, setOld] = useState('')
  const [next, setNext] = useState('')
  const [error, setError] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (next.length < PASSWORD_MIN) return setError(`Das neue Passwort braucht mindestens ${PASSWORD_MIN} Zeichen.`)
    if (await run(async () => { await changePassword(old, next); return 'Das neue Passwort gilt ab sofort, für beide Seiten.' })) { setOpen(false); setOld(''); setNext('') }
  }
  return (
    <section>
      <h2>Passwort</h2>
      <p>Alle in der Leitung benutzen dasselbe Passwort. Verlässt jemand das Team, ändere es. Andere Geräte müssen sich danach neu anmelden.</p>
      {!open ? <p><button className="btn quiet" onClick={() => setOpen(true)}><Icon name="lock" />Passwort ändern</button></p> : (
        <form className="stack" onSubmit={submit}>
          <Field label="Altes Passwort">{(id) => <input id={id} type="password" autoComplete="current-password" required value={old} onChange={(e) => setOld(e.target.value)} />}</Field>
          <Field label="Neues Passwort" hint={`Mindestens ${PASSWORD_MIN} Zeichen, am besten vier zufällige Wörter.`}>{(id, d) => <input id={id} aria-describedby={d} type="password" autoComplete="new-password" required value={next} onChange={(e) => { setNext(e.target.value); setError('') }} />}</Field>
          {error && <Bad>{error}</Bad>}
          <div className="actions">
            <button className="btn" disabled={busy} aria-busy={busy}>Speichern</button>
            <button type="button" className="btn quiet" onClick={() => setOpen(false)}>Abbrechen</button>
          </div>
        </form>
      )}
    </section>
  )
}

function Data() {
  const { cfg, tasks, office, label, run, busy } = useAdmin()
  const file = useRef<HTMLInputElement>(null)
  const [found, setFound] = useState<(Backup & { savedAt: string }) | null>(null)
  const today = dateKey(new Date())
  const slug = label.toLowerCase().replace(/[^a-zäöüß0-9]+/g, '-')
  const saved = found && !Number.isNaN(Date.parse(found.savedAt)) ? new Date(found.savedAt) : null

  const read = async (f: File | undefined) => {
    if (f) await run(async () => setFound(parseBackup(await f.text())))
    if (file.current) file.current.value = ''
  }
  return (
    <section>
      <h2>Daten sichern</h2>
      <p>Die Tabelle öffnest du in Excel. Die Sicherung brauchst du, wenn etwas verloren geht. In beiden stehen Namen, also gib sie nicht weiter.</p>
      <div className="adm-buttons">
        <button className="btn quiet" disabled={busy} onClick={() => run(async () => { download(`helferplan-${slug}-${cfg.seasonStart.slice(0, 4)}.csv`, csv(await office.loadShifts(cfg.seasonStart, cfg.seasonEnd)), 'text/csv;charset=utf-8') })}><Icon name="download" />Tabelle (CSV)</button>
        <button className="btn quiet" disabled={busy} onClick={() => run(async () => { download(`helferplan-${slug}-sicherung-${today}.json`, serializeBackup({ config: cfg, tasks, shifts: await office.loadAllShifts() }), 'application/json') })}><Icon name="download" />Sicherung</button>
        <button className="btn quiet" disabled={busy} onClick={() => file.current?.click()}><Icon name="repeat" />Sicherung einspielen</button>
        <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Sicherung auswählen" onChange={(e) => void read(e.target.files?.[0])} />
      </div>
      {found && (
        <Confirm title="Sicherung einspielen?" action="Einspielen und überschreiben" busy={busy} onClose={() => setFound(null)} onYes={async () => {
          if (await run(async () => { await office.restoreBackup(found); return `${found.shifts.length} Tagespläne sind wiederhergestellt.` })) setFound(null)
        }}>
          <p>{saved ? `Stand: ${longDate(dateKey(saved))}, ${clock(saved)} Uhr. ` : ''}Alle {found.shifts.length} Tagespläne und {found.tasks.length} Aufgaben aus der Datei ersetzen den heutigen Stand. Spätere Einträge an diesen Tagen gehen verloren, gelöschte Namen kommen zurück.</p>
        </Confirm>
      )}
    </section>
  )
}

function Names() {
  const { cfg, office, run, busy } = useAdmin()
  const [ask, setAsk] = useState(false)
  const over = dateKey(new Date()) > cfg.seasonEnd
  const done = cfg.namesDeletedFor === cfg.seasonEnd
  return (
    <section>
      <h2>Namen löschen</h2>
      {over && done
        ? <p className="note"><Icon name="check" /><span>Die Namen vom letzten Ramadan sind gelöscht.</span></p>
        : <p>{over ? 'Der Ramadan ist vorbei. Lösch jetzt die Namen, ihr braucht sie nicht mehr.' : 'Nach dem Ramadan löschst du hier alle Namen. Die Seite erinnert dich daran.'}</p>}
      <p><button className="btn bad" disabled={busy} onClick={() => setAsk(true)}><Icon name="trash" />Namen löschen</button></p>
      {ask && (
        <Confirm title="Namen löschen?" action="Endgültig löschen" busy={busy} onClose={() => setAsk(false)} onYes={async () => {
          if (await run(async () => {
            const r = await office.deleteNames(cfg)
            return `Gelöscht: Namen aus ${r.days} Tagesplänen und von ${r.devices} Geräten.`
          })) setAsk(false)
        }}>
          <p>Du löschst die Namen aus allen vergangenen Tagen und von allen Geräten. Das kannst du nicht rückgängig machen.</p>
          {!over && <p className="note need"><Icon name="alert" /><span>Der Ramadan ist noch nicht vorbei. Alle Helfer müssten ihren Namen neu eingeben. Einträge für kommende Tage bleiben.</span></p>}
        </Confirm>
      )}
    </section>
  )
}

import { type FormEvent, useRef, useState } from 'react'
import {
  CODE_MIN, addAdmin, deleteNames, loadAllShifts, loadShifts, logout, readCode, removeAdmin, restoreBackup, saveCode, suggestCode, textOf, watchTeam,
} from '../lib/admin-api'
import { type Backup, csv, parseBackup, serializeBackup } from '../lib/export'
import { normalizeCode } from '../lib/helper-api'
import { clock, dateKey, longDate } from '../lib/time'
import { Icon } from '../ui/Icon'
import { useWatch } from '../ui/hooks'
import { useAdmin } from './ctx'
import { Bad, Confirm, CopyButton, Field, Loading, download } from './parts'

export function ClubTab() {
  return <><h1>Verein</h1><Code /><Team /><Data /><Names /><p><button className="btn quiet" onClick={() => void logout()}>Abmelden</button></p></>
}

function Code() {
  const { run, busy } = useAdmin()
  const [code, setCode] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [next, setNext] = useState<string | null>(null)
  const [ask, setAsk] = useState(false)
  useWatch(async () => { readCode().then(setCode, (e) => setError(textOf(e))); return () => {} }, [])
  const clean = normalizeCode(next ?? '')
  const short = next !== null && clean.length < CODE_MIN

  return (
    <section>
      <h2>Vereinscode</h2>
      {error ? <Bad>{error}</Bad> : code === null ? <Loading rows={1} /> : next === null ? <>
        <p className="adm-code">{code}</p>
        <div className="adm-row-actions">
          <CopyButton quiet text={code} label="Code kopieren" />
          <button className="link" onClick={() => setNext(suggestCode())}>Code ändern</button>
        </div>
      </> : (
        <form className="adm-form" onSubmit={(e) => { e.preventDefault(); if (!short) setAsk(true) }}>
          <Field label="Neuer Vereinscode" hint="Mindestens 12 Zeichen. Nimm am besten den Vorschlag, der ist schwer zu erraten. Groß und klein ist egal." wrong={short ? 'Der Code braucht mindestens 12 Zeichen.' : undefined}>
            {(id, d) => <input id={id} aria-describedby={d} aria-invalid={short} maxLength={60} autoComplete="off" autoCapitalize="none" spellCheck={false} value={next} onChange={(e) => setNext(e.target.value)} />}
          </Field>
          <div className="actions">
            <button className="btn" disabled={busy || short}>Weiter</button>
            <button type="button" className="btn quiet" onClick={() => setNext(null)}>Abbrechen</button>
          </div>
        </form>
      )}
      {ask && (
        <Confirm title="Code wirklich ändern?" action="Code ändern" busy={busy} onClose={() => setAsk(false)} onYes={async () => {
          if (await run(async () => { await saveCode(clean); return `Der neue Code ist ${clean}.` })) { setCode(clean); setNext(null); setAsk(false) }
        }}>
          <p>Alle Helfer müssen den neuen Code <b>{clean}</b> einmal eingeben. Einträge bleiben. Schick den Code danach in eure Gruppe.</p>
        </Confirm>
      )}
    </section>
  )
}

function Team() {
  const { email, run, busy } = useAdmin()
  const [team, setTeam] = useState<string[] | null>(null)
  const [error, setError] = useState('')
  const [next, setNext] = useState('')
  const [del, setDel] = useState('')
  useWatch(() => watchTeam(setTeam, setError), [])
  const add = async (e: FormEvent) => {
    e.preventDefault()
    const who = next.trim().toLowerCase()
    if (await run(async () => { await addAdmin(who); return `${who} ist freigegeben.` })) setNext('')
  }
  return (
    <section>
      <h2>Team</h2>
      <p>Trag die E-Mail ein. Die Person öffnet dann <b>{location.host}/admin</b>, tippt auf „Konto anlegen“ und bestätigt ihre E-Mail.</p>
      <p className="note"><Icon name="lock" /><span>Sag ihr dazu: Nur die E-Mail bestätigen, die sie gerade selbst angefordert hat. Meldet die Seite, dass es das Konto schon gibt, soll sie das Passwort zurücksetzen.</span></p>
      {error ? <Bad>{error}</Bad> : !team ? <Loading rows={2} /> : (
        <ul className="adm-rows tight">
          {team.map((t) => (
            <li key={t} className="adm-member">
              <span>{t}</span>
              {t === email ? <span className="adm-meta">Du</span> : <button className="link bad" onClick={() => setDel(t)}>Entfernen<span className="vh"> von {t}</span></button>}
            </li>
          ))}
        </ul>
      )}
      <form className="adm-inline" onSubmit={add}>
        <Field label="E-Mail-Adresse">{(id) => <input id={id} type="email" required autoComplete="off" value={next} onChange={(e) => setNext(e.target.value)} />}</Field>
        <button className="btn" disabled={busy}>Freigeben</button>
      </form>
      {del && (
        <Confirm title="Admin entfernen?" action="Entfernen" busy={busy} onClose={() => setDel('')} onYes={async () => {
          if (await run(async () => { await removeAdmin(del); return `${del} hat keinen Zugang mehr.` })) setDel('')
        }}>
          <p>{del} kann danach nichts mehr planen oder ändern.</p>
        </Confirm>
      )}
    </section>
  )
}

function Data() {
  const { cfg, tasks, run, busy } = useAdmin()
  const file = useRef<HTMLInputElement>(null)
  const [found, setFound] = useState<(Backup & { savedAt: string }) | null>(null)
  const today = dateKey(new Date())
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
        <button className="btn quiet" disabled={busy} onClick={() => run(async () => { download(`helferplan-${cfg.seasonStart.slice(0, 4)}.csv`, csv(await loadShifts(cfg.seasonStart, cfg.seasonEnd)), 'text/csv;charset=utf-8') })}><Icon name="download" />Tabelle (CSV)</button>
        <button className="btn quiet" disabled={busy} onClick={() => run(async () => { download(`helferplan-sicherung-${today}.json`, serializeBackup({ config: cfg, tasks, shifts: await loadAllShifts() }), 'application/json') })}><Icon name="download" />Sicherung</button>
        <button className="btn quiet" disabled={busy} onClick={() => file.current?.click()}><Icon name="repeat" />Sicherung einspielen</button>
        <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Sicherung auswählen" onChange={(e) => void read(e.target.files?.[0])} />
      </div>
      {found && (
        <Confirm title="Sicherung einspielen?" action="Einspielen und überschreiben" busy={busy} onClose={() => setFound(null)} onYes={async () => {
          if (await run(async () => { await restoreBackup(found); return `${found.shifts.length} Tagespläne sind wiederhergestellt.` })) setFound(null)
        }}>
          <p>{saved ? `Stand: ${longDate(dateKey(saved))}, ${clock(saved)} Uhr. ` : ''}Alle {found.shifts.length} Tagespläne und {found.tasks.length} Aufgaben aus der Datei ersetzen den heutigen Stand. Spätere Einträge an diesen Tagen gehen verloren, gelöschte Namen kommen zurück.</p>
        </Confirm>
      )}
    </section>
  )
}

function Names() {
  const { cfg, tasks, run, busy } = useAdmin()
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
            const r = await deleteNames(cfg, tasks)
            return `Gelöscht: Namen aus ${r.days} Tagesplänen und von ${r.devices} Geräten.`
          })) setAsk(false)
        }}>
          <p>Du löschst die Namen aus allen vergangenen Tagen und von allen Geräten. Das kannst du nicht rückgängig machen.</p>
          {!over && <p className="note need"><Icon name="alert" /><span>Der Ramadan ist noch nicht vorbei. Alle Helfer müssten Code und Namen neu eingeben. Einträge für kommende Tage bleiben.</span></p>}
        </Confirm>
      )}
    </section>
  )
}

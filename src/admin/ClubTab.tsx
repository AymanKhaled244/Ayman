import { useRef, useState } from 'react'
import {
  CODE_MIN, type Invite, type TeamMember, createInvite, deleteNames, loadAllShifts, loadShifts, logout, readCode, removeAdmin, removeInvite, restoreBackup, saveCode, suggestCode, textOf,
  watchInvites, watchTeam,
} from '../lib/admin-api'
import { type Backup, csv, parseBackup, serializeBackup } from '../lib/export'
import { normalizeCode } from '../lib/helper-api'
import { clock, dateKey, longDate } from '../lib/time'
import { Icon } from '../ui/Icon'
import { useWatch } from '../ui/hooks'
import { inviteLink } from './Gate'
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
  const { uid, run, busy } = useAdmin()
  const [team, setTeam] = useState<TeamMember[] | null>(null)
  const [invites, setInvites] = useState<Invite[]>([])
  const [error, setError] = useState('')
  const [del, setDel] = useState<TeamMember | null>(null)
  useWatch(() => watchTeam(setTeam, setError), [])
  useWatch(() => watchInvites(setInvites, setError), [])
  return (
    <section>
      <h2>Team</h2>
      {error ? <Bad>{error}</Bad> : !team ? <Loading rows={2} /> : (
        <ul className="adm-rows tight">
          {team.map((t) => (
            <li key={t.uid} className="adm-member">
              <span>{t.email}</span>
              {t.uid === uid ? <span className="adm-meta">Du</span> : <button className="link bad" onClick={() => setDel(t)}>Entfernen<span className="vh"> von {t.email}</span></button>}
            </li>
          ))}
        </ul>
      )}
      {invites.map((i) => (
        <div key={i.code} className="adm-invite">
          <p><b>Einladungslink</b>, gilt einmal und bis {longDate(dateKey(i.until))}</p>
          <p className="adm-link">{inviteLink(i.code)}</p>
          <div className="adm-row-actions">
            <CopyButton quiet text={inviteLink(i.code)} label="Link kopieren" />
            <button className="link bad" disabled={busy} onClick={() => run(async () => { await removeInvite(i.code); return 'Die Einladung gilt nicht mehr.' })}>Zurückziehen</button>
          </div>
        </div>
      ))}
      <p><button className="btn quiet" disabled={busy} onClick={() => run(async () => { await createInvite(); return 'Der Einladungslink ist fertig.' })}><Icon name="person" />Admin einladen</button></p>
      <p className="adm-meta">Schick den Link nur an die eine Person, nie in eine Gruppe. Wer ihn zuerst öffnet, kann Admin werden.</p>
      {del && (
        <Confirm title="Admin entfernen?" action="Entfernen" busy={busy} onClose={() => setDel(null)} onYes={async () => {
          if (await run(async () => { await removeAdmin(del.uid); return `${del.email} hat keinen Zugang mehr.` })) setDel(null)
        }}>
          <p>{del.email} kann danach nichts mehr planen oder ändern.</p>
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

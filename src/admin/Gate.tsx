import { type FormEvent, type ReactNode, useState } from 'react'
import { type Access, createAccount, login, logout, redeem, resetPassword, textOf } from '../lib/admin-api'
import { Icon } from '../ui/Icon'
import { Bad, Field } from './parts'

type Mode = 'login' | 'create' | 'reset'
type Act = (fn: () => Promise<string | void>) => Promise<void>

/** Der Einladungslink trägt den Code hinter dem #, so landet er in keinem Server-Protokoll. */
export const inviteLink = (code: string) => `${location.origin}/admin#einladung=${code}`
const fromLink = () => /^#einladung=([a-z0-9-]+)$/.exec(location.hash)?.[1] ?? ''

/** Alles vor dem Admin-Bereich: Anmelden, Konto anlegen, Einladung einlösen. */
export function Gate({ access }: { access: Exclude<Access, { kind: 'admin' }> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [invite, setInvite] = useState(fromLink)
  const act: Act = async (fn) => {
    setBusy(true); setError(''); setInfo('')
    try { setInfo((await fn()) ?? '') } catch (e) { setError(textOf(e)) } finally { setBusy(false) }
  }
  const enter = async () => {
    await redeem(invite)
    history.replaceState(null, '', '/admin')
  }
  const messages = <>
    {error && <Bad>{error}</Bad>}
    {info && <p className="note" role="status"><Icon name="mail" /><span>{info}</span></p>}
  </>
  const inviteField = (
    <Field label="Einladungscode" hint="Steht im Link, den dir das Orga-Team schickt.">
      {(id, d) => <input id={id} aria-describedby={d} required maxLength={60} autoComplete="off" autoCapitalize="none" spellCheck={false} value={invite} onChange={(e) => setInvite(e.target.value)} />}
    </Field>
  )

  if (access.kind === 'out') return (
    <LoginForm act={act} busy={busy} messages={messages} invited={!!fromLink()} inviteField={inviteField} enter={enter} clear={() => { setError(''); setInfo('') }} />
  )

  return (
    <section className="adm-gate">
      <h1>Dir fehlt noch die Freigabe</h1>
      <p>Du bist als <b>{access.email}</b> angemeldet. Mit einer Einladung kommst du ins Orga-Team.</p>
      <form onSubmit={(e) => { e.preventDefault(); void act(enter) }}>
        {inviteField}
        {messages}
        <button className="btn wide" disabled={busy} aria-busy={busy}>Einladung einlösen</button>
      </form>
      <button className="link" onClick={() => act(logout)}>Mit anderer E-Mail anmelden</button>
    </section>
  )
}

function LoginForm({ act, busy, messages, invited, inviteField, enter, clear }: {
  act: Act; busy: boolean; messages: ReactNode; invited: boolean; inviteField: ReactNode; enter: () => Promise<void>; clear: () => void
}) {
  const [mode, setMode] = useState<Mode>(invited ? 'create' : 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const go = (m: Mode) => { setMode(m); setPassword(''); clear() }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void act(async () => {
      if (mode === 'login') return login(email, password)
      if (mode === 'create') { await createAccount(email, password); return enter() }
      await resetPassword(email)
      return 'Falls es ein Konto zu dieser E-Mail gibt, bekommst du gleich einen Link. Vergib dort ein neues Passwort und melde dich dann damit an.'
    })
  }
  const text = {
    login: { title: 'Anmelden fürs Orga-Team', button: 'Anmelden' },
    create: { title: 'Admin-Konto anlegen', button: 'Konto anlegen' },
    reset: { title: 'Passwort zurücksetzen', button: 'Link schicken' },
  }[mode]
  return (
    <section className="adm-gate">
      <h1>{text.title}</h1>
      <form onSubmit={submit}>
        {mode === 'create' && inviteField}
        <Field label="E-Mail">
          {(id) => <input id={id} type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        {mode !== 'reset' && (
          <Field label="Passwort" hint={mode === 'create' ? 'Mindestens 10 Zeichen' : undefined}>
            {(id, d) => <input id={id} aria-describedby={d} type="password" required minLength={mode === 'create' ? 10 : undefined} autoComplete={mode === 'create' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
        )}
        {messages}
        <button className="btn wide" disabled={busy} aria-busy={busy}>{text.button}</button>
      </form>
      <div className="adm-gate-links">
        {mode === 'login' ? <>
          <button className="link" onClick={() => go('create')}>Konto anlegen</button>
          <button className="link" onClick={() => go('reset')}>Passwort vergessen</button>
        </> : <button className="link" onClick={() => go('login')}>Zurück zum Anmelden</button>}
        <a className="link" href="/">Zum Helferplan</a>
      </div>
    </section>
  )
}

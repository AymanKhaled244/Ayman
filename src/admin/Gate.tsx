import { type FormEvent, type ReactNode, useState } from 'react'
import { type Access, createAccount, isTaken, login, logout, recheckAccess, resendVerification, resetPassword, textOf } from '../lib/admin-api'
import { Icon } from '../ui/Icon'
import { Bad, Field } from './parts'

type Mode = 'login' | 'create' | 'reset'
type Act = (fn: () => Promise<string | void>) => Promise<void>

/** Alles vor dem Admin-Bereich: Anmelden, Konto anlegen, E-Mail bestätigen, fehlendes Recht. */
export function Gate({ access, onAccess }: { access: Exclude<Access, { kind: 'admin' }>; onAccess: (a: Access) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const act: Act = async (fn) => {
    setBusy(true); setError(''); setInfo('')
    try { setInfo((await fn()) ?? '') } catch (e) { setError(textOf(e)) } finally { setBusy(false) }
  }
  const messages = <>
    {error && <Bad>{error}</Bad>}
    {info && <p className="note" role="status"><Icon name="mail" /><span>{info}</span></p>}
  </>

  if (access.kind === 'out') return <LoginForm act={act} busy={busy} messages={messages} clear={() => { setError(''); setInfo('') }} />

  const again = () => act(async () => {
    const a = await recheckAccess()
    onAccess(a)
    if (a.kind === 'unverified') return 'Deine E-Mail ist noch nicht bestätigt. Öffne den Link in der E-Mail, dann tipp hier noch mal.'
    if (a.kind === 'noRights') return 'Du hast noch keine Admin-Rechte. Frag im Orga-Team nach.'
  })

  return (
    <section className="adm-gate">
      {access.kind === 'unverified' ? <>
        <h1>Bestätige deine E-Mail</h1>
        <p>Wir haben einen Link an <b>{access.email}</b> geschickt. Tipp ihn an und komm dann hierher zurück. Schau auch im Spam-Ordner nach.</p>
        <p className="note"><Icon name="lock" /><span>Bestätige nur E-Mails, die du gerade selbst angefordert hast. Kommt so eine E-Mail unerwartet, lösch sie.</span></p>
        {messages}
        <button className="btn wide" disabled={busy} aria-busy={busy} onClick={again}>Ich habe bestätigt</button>
        <button className="btn quiet wide" disabled={busy} onClick={() => act(async () => { await resendVerification(); return 'Die E-Mail ist noch mal unterwegs.' })}>E-Mail noch mal schicken</button>
      </> : <>
        <h1>Dir fehlt noch die Freigabe</h1>
        <p>Du bist als <b>{access.email}</b> angemeldet. Ein Admin kann dich unter „Verein“ im Bereich „Team“ hinzufügen.</p>
        {messages}
        <button className="btn wide" disabled={busy} aria-busy={busy} onClick={again}>Noch mal prüfen</button>
      </>}
      <button className="link" onClick={() => act(logout)}>Mit anderer E-Mail anmelden</button>
    </section>
  )
}

function LoginForm({ act, busy, messages, clear }: { act: Act; busy: boolean; messages: ReactNode; clear: () => void }) {
  const [mode, setMode] = useState<Mode>('login')
  const [taken, setTaken] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const go = (m: Mode) => { setMode(m); setPassword(''); setTaken(false); clear() }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void act(async () => {
      if (mode === 'login') return login(email, password)
      if (mode === 'create') {
        try {
          return await createAccount(email, password)
        } catch (x) {
          if (!isTaken(x)) throw x
          setMode('reset'); setPassword(''); setTaken(true)
          return
        }
      }
      await resetPassword(email)
      setTaken(false)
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
      {mode === 'create' && <p>Nimm die E-Mail-Adresse, die ein Admin für dich freigegeben hat.</p>}
      {taken && <p className="note need" role="alert"><Icon name="alert" /><span>Für diese E-Mail gibt es schon ein Konto. Setz hier ein neues Passwort, dann gehört es sicher dir. Bestätige keine älteren E-Mails, die du nicht selbst angefordert hast.</span></p>}
      <form onSubmit={submit}>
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

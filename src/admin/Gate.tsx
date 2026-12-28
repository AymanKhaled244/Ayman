import { type FormEvent, useState } from 'react'
import { login, textOf } from '../lib/admin-api'
import { Bad, Field } from './parts'

/** Google prüft das Passwort und bremst nach mehreren Fehlversuchen. Hier steht es nirgends. */
export function Gate() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!password) return setError('Gib das Passwort ein.')
    setBusy(true); setError('')
    try { await login(password) } catch (x) { setError(textOf(x)); setPassword('') } finally { setBusy(false) }
  }
  return (
    <section className="adm-gate">
      <h1>Leitung</h1>
      <form onSubmit={submit} noValidate>
        {/* Passwort-Manager brauchen einen Namen dazu */}
        <input type="text" name="username" autoComplete="username" value="Leitung" readOnly hidden />
        <Field label="Passwort">
          {(id) => <input id={id} type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => { setPassword(e.target.value); setError('') }} />}
        </Field>
        {error && <Bad>{error}</Bad>}
        <button className="btn big" disabled={busy} aria-busy={busy}>{busy ? 'Moment …' : 'Anmelden'}</button>
      </form>
      <a className="link" href="/">Zurück zu den Aufgaben</a>
    </section>
  )
}

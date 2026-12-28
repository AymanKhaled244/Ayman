import { type FormEvent, useState } from 'react'
import { site } from '../lib/firebase'
import { HelperError, NAME_RE, PROBLEM_TEXT, displayName, saveName } from '../lib/helper-api'
import { Icon } from '../ui/Icon'
import { Sheet } from '../ui/Sheet'

/** Kielbogen, wie die Kuppel im Logo */
const ARCH = 'M14 226V128C14 76 72 58 114 38 142 25 160 15 170 2 180 15 198 25 226 38 268 58 326 76 326 128V900H14z'

function useName(start: string, onSaved: (name: string) => void) {
  const [text, setText] = useState(start)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const name = displayName(text)
  const ok = NAME_RE.test(name)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ok) return setError(text.trim() ? 'Schreib deinen Namen nur mit Buchstaben.' : 'Schreib zuerst deinen Namen.')
    setBusy(true)
    try {
      await saveName(name)
      onSaved(name)
    } catch (x) {
      setError(PROBLEM_TEXT[x instanceof HelperError ? x.problem : 'unknown'])
      setBusy(false)
    }
  }
  const field = (
    <div className="field">
      <label htmlFor="name">Dein Name</label>
      <input id="name" value={text} onChange={(e) => { setText(e.target.value); setError('') }} maxLength={60} autoComplete="name" autoCapitalize="words" aria-invalid={!!error} aria-describedby="name-hint" />
      <span className="hint" id="name-hint" aria-live="polite">{ok ? <>Im Plan steht: <strong>{name}</strong></> : 'Vom Nachnamen zeigen wir nur den ersten Buchstaben.'}</span>
    </div>
  )
  const problem = <p role="alert">{error && <span className="note bad"><Icon name="alert" /><span>{error}</span></span>}</p>
  return { field, problem, submit, busy }
}

/** Einmalig: nur der Name. Danach erkennt die Seite das Gerät wieder. */
export function Gate({ onEntered }: { onEntered: () => void }) {
  const { field, problem, submit, busy } = useName('', onEntered)
  return (
    <div className="gate">
      <header className="gate-head">
        <svg className="gate-arch" viewBox="0 0 340 226" aria-hidden="true"><path d={ARCH} /></svg>
        <img src="/logo.png" alt="Logo: Al Mustaqbal Moschee, Verein der Zukunft e.V." width="136" height="136" />
        <h1>Ramadan-Helferplan</h1>
        <p>{site().name}</p>
      </header>
      <main className="gate-body">
        <form onSubmit={submit} noValidate>
          {field}
          {problem}
          <button className="btn big" disabled={busy} aria-busy={busy}>{busy ? 'Moment …' : 'Zu den Aufgaben'}</button>
          <p className="hint">Mit dem Tipp auf „Zu den Aufgaben“ bist du einverstanden, dass dein Name im Plan steht. Jeder mit der Adresse dieser Seite kann ihn dort lesen. Mehr im <a href="/datenschutz">Datenschutz</a>.</p>
        </form>
      </main>
    </div>
  )
}

export function NameSheet({ name, onClose }: { name: string; onClose: (message?: string) => void }) {
  const { field, problem, submit, busy } = useName(name.replace(/\.$/, ''), (n) => onClose(n === name ? undefined : `Du heißt jetzt ${n}. Das gilt für neue Einträge.`))
  return (
    <Sheet keepOpen title="Name ändern" onClose={() => onClose()}>
      <form className="stack" onSubmit={submit} noValidate>
        {field}
        {problem}
        <div className="actions">
          <button className="btn" disabled={busy} aria-busy={busy}>Speichern</button>
          <button type="button" className="btn quiet" onClick={() => onClose()}>Abbrechen</button>
        </div>
      </form>
    </Sheet>
  )
}

import { type FormEvent, useState } from 'react'
import { HelperError, NAME_RE, PROBLEM_TEXT, displayName, enter } from '../lib/helper-api'
import { Icon } from '../ui/Icon'
import { GATE } from './DayArch'

export function NameFields({ first, last, setFirst, setLast, wrong }: {
  first: string; last: string; setFirst: (v: string) => void; setLast: (v: string) => void; wrong: boolean
}) {
  return (
    <>
      <div className="name-fields">
        <div className="field">
          <label htmlFor="first">Vorname</label>
          <input id="first" value={first} onChange={(e) => setFirst(e.target.value)} maxLength={30} autoComplete="given-name" aria-invalid={wrong} required />
        </div>
        <div className="field">
          <label htmlFor="last">Nachname</label>
          <input id="last" value={last} onChange={(e) => setLast(e.target.value)} maxLength={40} autoComplete="off" autoCapitalize="words" aria-invalid={wrong} required />
        </div>
      </div>
      <p className="field"><span className="hint">Vom Nachnamen speichern wir nur den ersten Buchstaben.</span></p>
      {wrong && <p className="field"><span className="wrong">Schreib deinen Vornamen nur mit Buchstaben, dazu einen Buchstaben vom Nachnamen.</span></p>}
    </>
  )
}

/** Einmalig: Code und Name. Danach erkennt die Seite das Gerät wieder. */
export function Gate({ codeChanged, onEntered }: { codeChanged: boolean; onEntered: () => void }) {
  const [code, setCode] = useState('')
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState('')
  const [badName, setBadName] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const name = displayName(first, last)
    if (!code.trim()) return setError('Gib zuerst den Vereinscode ein.')
    setBadName(!NAME_RE.test(name))
    setError('')
    if (!NAME_RE.test(name)) return
    if (!consent) return setError('Setz bitte den Haken, damit wir deinen Namen zeigen dürfen.')
    setBusy(true)
    try {
      await enter(code, name)
      onEntered()
    } catch (x) {
      setError(PROBLEM_TEXT[x instanceof HelperError ? x.problem : 'unknown'])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="gate">
      <header className="gate-head">
        <svg className="gate-arch" viewBox="0 0 340 226" aria-hidden="true"><path d={`${GATE}V900H14z`} /></svg>
        <img src="/logo.png" alt="Logo: Al Mustaqbal Moschee, Verein der Zukunft e.V." width="136" height="136" />
        <h1>Ramadan-Helferplan</h1>
        <p>Verein der Zukunft</p>
      </header>
      <main className="gate-body">
        <form onSubmit={submit} noValidate>
          {codeChanged && <p className="note"><Icon name="lock" /><span>Der Vereinscode ist neu. Gib ihn einmal ein, dann geht es weiter.</span></p>}
          <div className="field">
            <label htmlFor="code">Vereinscode</label>
            <input id="code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={60} required aria-describedby="code-hint" />
            <span className="hint" id="code-hint">Den Code bekommst du vom Orga-Team.</span>
          </div>
          <NameFields {...{ first, last, setFirst, setLast }} wrong={badName} />
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>Alle mit dem Vereinscode dürfen meinen Namen im Plan sehen. Mehr dazu im <a href="/datenschutz">Datenschutz</a>.</span>
          </label>
          <p role="alert">{error && <span className="note bad"><Icon name="alert" /><span>{error}</span></span>}</p>
          <button className="btn wide" disabled={busy} aria-busy={busy}>{busy ? 'Moment …' : 'Weiter zum Plan'}</button>
        </form>
      </main>
    </div>
  )
}

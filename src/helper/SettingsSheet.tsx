import { type FormEvent, useState } from 'react'
import { HelperError, NAME_RE, PROBLEM_TEXT, displayName, rename } from '../lib/helper-api'
import { Icon } from '../ui/Icon'
import { Sheet } from '../ui/Sheet'
import { NameFields } from './Gate'

export function SettingsSheet({ name, onClose }: { name: string; onClose: (message?: string) => void }) {
  const [first, setFirst] = useState(name.replace(/ \p{L}\.$/u, ''))
  const [last, setLast] = useState(name.at(-2) ?? '')
  const [wrong, setWrong] = useState(false)
  const [error, setError] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault()
    const n = displayName(first, last)
    setWrong(!NAME_RE.test(n))
    if (!NAME_RE.test(n)) return
    if (n === name) return onClose()
    try {
      await rename(n)
      onClose('Name gespeichert. Er gilt für neue Einträge.')
    } catch (x) {
      setError(PROBLEM_TEXT[x instanceof HelperError ? x.problem : 'unknown'])
    }
  }
  return (
    <Sheet keepOpen title="Einstellungen" onClose={() => onClose()}>
      <form className="stack" onSubmit={save} noValidate>
        <NameFields {...{ first, last, setFirst, setLast }} wrong={wrong} />
        <p role="alert">{error && <span className="note bad"><Icon name="alert" /><span>{error}</span></span>}</p>
        <div className="actions">
          <button className="btn">Speichern</button>
          <button type="button" className="btn quiet" onClick={() => onClose()}>Schließen</button>
        </div>
      </form>
    </Sheet>
  )
}

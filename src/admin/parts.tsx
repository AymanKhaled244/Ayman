import { type ReactNode, useId, useState } from 'react'
import { NAME_RE, displayName } from '../lib/helper-api'
import { Icon } from '../ui/Icon'
import { Sheet } from '../ui/Sheet'

export const Bad = ({ children }: { children: ReactNode }) => <p className="note bad" role="alert"><Icon name="alert" /><span>{children}</span></p>

export function Loading({ rows = 4 }: { rows?: number }) {
  return (
    <div className="adm-skeleton" role="status">
      <span className="vh">Wird geladen</span>
      {Array.from({ length: rows }, (_, i) => <div key={i} />)}
    </div>
  )
}

export function Field({ label, hint, wrong, children }: { label: string; hint?: ReactNode; wrong?: string; children: (id: string, describedBy?: string) => ReactNode }) {
  const id = useId()
  const text = wrong || hint
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id, text ? `${id}-t` : undefined)}
      {text && <p id={`${id}-t`} className={wrong ? 'wrong' : 'hint'}>{text}</p>}
    </div>
  )
}

export interface NameParts { first: string; last: string }
export const NO_NAME: NameParts = { first: '', last: '' }
export const isEmptyName = (n: NameParts) => !n.first.trim() && !n.last.trim()

/** "Amina K." zurück in zwei Felder. Alte Namen ohne Buchstaben landen ganz im ersten. */
export function splitName(name: string | null): NameParts {
  const m = name?.match(/^(.*) (\p{L})\.$/u)
  return m ? { first: m[1]!, last: m[2]! } : { first: name ?? '', last: '' }
}

/** Fertiger Name oder null, wenn etwas fehlt. */
export function joinName(n: NameParts): string | null {
  const s = displayName(n.first, n.last)
  return NAME_RE.test(s) ? s : null
}

export function NameFields({ value, onChange, autoFocus, prefix = '' }: { value: NameParts; onChange: (n: NameParts) => void; autoFocus?: boolean; prefix?: string }) {
  return (
    <div className="adm-name">
      <Field label={`${prefix}Vorname`}>
        {(id) => <input id={id} value={value.first} maxLength={30} autoComplete="off" autoFocus={autoFocus} onChange={(e) => onChange({ ...value, first: e.target.value })} />}
      </Field>
      <Field label="Nachname, 1. Buchstabe">
        {(id) => <input id={id} value={value.last} maxLength={2} autoComplete="off" autoCapitalize="characters" onChange={(e) => onChange({ ...value, last: [...e.target.value.trim()][0] ?? '' })} />}
      </Field>
    </div>
  )
}

export function Confirm({ title, children, action, busy, onYes, onClose }: {
  title: string; children: ReactNode; action: string; busy: boolean; onYes: () => void; onClose: () => void
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      {children}
      <div className="actions">
        <button className="btn bad" disabled={busy} aria-busy={busy} onClick={onYes}>{action}</button>
        <button className="btn quiet" onClick={onClose}>Abbrechen</button>
      </div>
    </Sheet>
  )
}

export function CopyButton({ text, label, quiet }: { text: string; label: string; quiet?: boolean }) {
  const [state, set] = useState<'idle' | 'done' | 'failed'>('idle')
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); set('done') } catch { set('failed') }
    setTimeout(() => set('idle'), 4000)
  }
  return (
    <button className={quiet ? 'btn quiet' : 'btn'} onClick={copy}>
      <Icon name={state === 'done' ? 'check' : 'copy'} />
      <span aria-live="polite">{state === 'done' ? 'Kopiert' : state === 'failed' ? 'Ging nicht. Markier den Text' : label}</span>
    </button>
  )
}

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

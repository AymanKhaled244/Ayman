import type { ReactNode } from 'react'
import type { Message } from '../lib/types'
import { Icon } from './Icon'
import './important.css'

/** Ohne Mitteilung erscheint nichts. */
export function Important({ messages, action, children }: { messages: Message[]; action?: (m: Message) => ReactNode; children?: ReactNode }) {
  if (!messages.length) return null
  return (
    <section className="important" aria-labelledby="wichtig">
      <h2 id="wichtig"><Icon name="alert" />Wichtig</h2>
      <ul>{messages.map((m) => <li key={m.id}><p>{m.text}</p>{action?.(m)}</li>)}</ul>
      {children}
    </section>
  )
}

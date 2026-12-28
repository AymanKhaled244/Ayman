import type { ReactNode } from 'react'
import { dateKey, shortDate } from '../lib/time'
import type { Note } from '../lib/types'
import './pinboard.css'

/** Zettel an der Pinnwand, neueste zuerst. Der Text geht als reiner Text in die Seite, HTML darin bleibt wirkungslos. */
export function Pinboard({ notes, action }: { notes?: Note[]; action?: (n: Note) => ReactNode }) {
  if (!notes) return <p className="pin-empty" role="status">Die Zettel laden.</p>
  if (!notes.length) return <p className="pin-empty">Hier hängt noch kein Zettel.</p>
  return (
    <ul className="pins" aria-label="Zettel, neueste zuerst">
      {notes.map((n) => (
        <li key={n.id}>
          <p>{n.text}</p>
          <div><time>{n.at && shortDate(dateKey(n.at))}</time>{action?.(n)}</div>
        </li>
      ))}
    </ul>
  )
}

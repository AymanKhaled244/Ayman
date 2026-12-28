import { useState } from 'react'
import type { Note } from '../lib/types'
import { Icon } from '../ui/Icon'
import { Pinboard } from '../ui/Pinboard'
import { useAdmin, useTexts } from './ctx'
import { Bad, Confirm } from './parts'

export function FeedbackTab() {
  const { office, run, busy } = useAdmin()
  const { texts, error } = useTexts('feedback')
  const [del, setDel] = useState<Note | null>(null)
  return (
    <>
      <h1>Feedback</h1>
      <p>Alle Zettel sind anonym. Auch die Leitung sieht nicht, wer sie geschrieben hat.</p>
      {error ? <Bad>{error}</Bad> : <Pinboard notes={texts ?? undefined} action={(n) => (
        <button className="pin-del" onClick={() => setDel(n)}><Icon name="trash" /><span className="vh">Löschen: {n.text}</span></button>
      )} />}
      {del && (
        <Confirm title="Zettel löschen?" action="Löschen" busy={busy} onClose={() => setDel(null)} onYes={async () => {
          if (await run(async () => { await office.removeText('feedback', del.id); return 'Der Zettel ist weg.' })) setDel(null)
        }}><p className="adm-text">{del.text}</p></Confirm>
      )}
    </>
  )
}

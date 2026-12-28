import { type FormEvent, useState } from 'react'
import type { Message } from '../lib/types'
import { Icon } from '../ui/Icon'
import { Sheet } from '../ui/Sheet'
import { useAdmin, useTexts } from './ctx'
import { Bad, Confirm, Field, Loading } from './parts'

const MAX = 500

export function NoticesTab() {
  const { office, run, busy } = useAdmin()
  const { texts, error } = useTexts('messages')
  const [edit, setEdit] = useState<Message | 'new' | null>(null)
  const [del, setDel] = useState<Message | null>(null)
  return (
    <>
      <div className="adm-title"><h1>Wichtig</h1><button className="btn" onClick={() => setEdit('new')}><Icon name="plus" />Neue Mitteilung</button></div>
      <p>Mitteilungen stehen ganz oben auf der Seite, noch vor den Aufgaben.</p>
      {error ? <Bad>{error}</Bad> : !texts ? <Loading rows={2} /> : !texts.length ? <p className="note"><Icon name="check" /><span>Gerade gibt es keine Mitteilung. Der Bereich ist auf der Seite ausgeblendet.</span></p> : (
        <ul className="cards">
          {texts.map((m) => (
            <li className="card" key={m.id}>
              <p className="adm-text">{m.text}</p>
              <div className="adm-row-actions">
                <button className="btn quiet" onClick={() => setEdit(m)}><Icon name="edit" />Bearbeiten</button>
                <button className="btn bad" onClick={() => setDel(m)}><Icon name="trash" />Löschen</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {edit && <Write start={edit === 'new' ? '' : edit.text} busy={busy} onClose={() => setEdit(null)} onSave={async (text) => {
        if (await run(async () => { await office.saveMessage(text, edit === 'new' ? undefined : edit.id); return 'Die Mitteilung steht auf der Seite.' })) setEdit(null)
      }} />}
      {del && (
        <Confirm title="Mitteilung löschen?" action="Löschen" busy={busy} onClose={() => setDel(null)} onYes={async () => {
          if (await run(async () => { await office.removeText('messages', del.id); return 'Die Mitteilung ist weg.' })) setDel(null)
        }}><p className="adm-text">{del.text}</p></Confirm>
      )}
    </>
  )
}

function Write({ start, busy, onSave, onClose }: { start: string; busy: boolean; onSave: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState(start)
  const [error, setError] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim()) onSave(text.trim())
    else setError('Schreib zuerst einen Text.')
  }
  return (
    <Sheet keepOpen title={start ? 'Mitteilung bearbeiten' : 'Neue Mitteilung'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <Field label="Text" hint={`Kurz und klar. Noch ${MAX - text.length} Zeichen.`}>
          {(id, d) => <textarea id={id} aria-describedby={d} rows={5} maxLength={MAX} autoFocus value={text} onChange={(e) => { setText(e.target.value); setError('') }} />}
        </Field>
        {error && <Bad>{error}</Bad>}
        <div className="actions">
          <button className="btn" disabled={busy} aria-busy={busy}>Speichern</button>
          <button type="button" className="btn quiet" onClick={onClose}>Abbrechen</button>
        </div>
      </form>
    </Sheet>
  )
}

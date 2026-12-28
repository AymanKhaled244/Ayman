import { type FormEvent, useState } from 'react'
import { HelperError, NOTE_EVERY_MIN, NOTE_MAX, PROBLEM_TEXT, type Problem, postNote, watchNotes } from '../lib/helper-api'
import type { Note } from '../lib/types'
import { Icon } from '../ui/Icon'
import { Pinboard } from '../ui/Pinboard'
import { useWatch } from '../ui/hooks'

/** Bleibt stehen, wenn jemand den Reiter wechselt. Nach dem Neuladen meldet sich notfalls der Server. */
let pausedUntil = 0

export function Board({ now, online }: { now: Date; online: boolean }) {
  const [notes, setNotes] = useState<Note[]>()
  const [failed, setFailed] = useState<Problem | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useWatch(() => watchNotes((n) => { setNotes(n); setFailed(null) }, setFailed), [])
  const left = NOTE_MAX - text.length

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = text.trim().replace(/\s+/g, ' ')
    if (!clean) return setError('Schreib zuerst etwas auf den Zettel.')
    setBusy(true)
    setError('')
    try {
      await postNote(clean)
      pausedUntil = Date.now() + NOTE_EVERY_MIN * 60000
      setText('')
    } catch (x) {
      setError(PROBLEM_TEXT[x instanceof HelperError ? x.problem : 'unknown'])
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {Math.max(+now, Date.now()) < pausedUntil
        ? <p className="note" role="status"><Icon name="check" /><span>Danke, dein Zettel hängt. In {NOTE_EVERY_MIN} Minuten kannst du noch einen schreiben.</span></p>
        : (
          <form className="write" onSubmit={submit} noValidate>
            <div className="field">
              <label htmlFor="note">Was läuft gut, was fehlt?</label>
              <textarea id="note" rows={2} maxLength={NOTE_MAX} value={text} onChange={(e) => { setText(e.target.value); setError('') }} aria-describedby="note-hint" />
              <span className="hint write-hint" id="note-hint"><span>Anonym, ohne deinen Namen.</span><span>Noch {left} Zeichen</span></span>
            </div>
            <p role="alert">{error && <span className="note bad"><Icon name="alert" /><span>{error}</span></span>}</p>
            <button className="btn big" disabled={busy || !online} aria-busy={busy}>{busy ? 'Moment …' : 'Zettel anheften'}</button>
          </form>
        )}
      {failed ? <p className="note bad" role="alert"><Icon name="alert" /><span>{PROBLEM_TEXT[failed]}</span></p> : <Pinboard notes={notes} />}
    </>
  )
}

import { useState } from 'react'
import { type TaskDraft, deleteTask, futureEntries, saveOrder, saveTask, syncText } from '../lib/admin-api'
import { DEFAULT_CLOSES, DEFAULT_OPENS } from '../lib/schedule'
import { eachDay } from '../lib/time'
import type { Task } from '../lib/types'
import { Icon } from '../ui/Icon'
import { Sheet } from '../ui/Sheet'
import { TaskForm, refText } from './TaskForm'
import { firstDay, useAdmin } from './ctx'
import { Confirm } from './parts'

const BLANK: TaskDraft = {
  title: '', note: '', seats: 2, hasLeads: false, chief: null, deputy: null,
  start: { kind: 'none' }, end: { kind: 'none' }, opens: DEFAULT_OPENS, closes: DEFAULT_CLOSES,
}

export function TasksTab() {
  const { cfg, tasks, run, busy } = useAdmin()
  const [edit, setEdit] = useState<Task | 'new' | null>(null)
  const [del, setDel] = useState<{ task: Task; entries: number } | null>(null)
  const [order, setOrder] = useState<string[] | null>(null)
  const from = firstDay(cfg)
  const days = from <= cfg.seasonEnd ? eachDay(from, cfg.seasonEnd) : [from]
  const list = order
    ? [...order.flatMap((id) => tasks.find((t) => t.id === id) ?? []), ...tasks.filter((t) => !order.includes(t.id))]
    : tasks

  // Gilt für alle dieselbe Zeit zum Eintragen, steht sie nur einmal oben.
  const signUp = (t: Task) => `${refText(t.opens)} bis ${refText(t.closes)}`
  const same = list.length > 0 && list.every((t) => signUp(t) === signUp(list[0]!))

  const move = (i: number, by: number) => {
    const ids = list.map((t) => t.id)
    ;[ids[i], ids[i + by]] = [ids[i + by]!, ids[i]!]
    setOrder(ids)
  }
  const save = async (d: TaskDraft) => {
    const id = edit === 'new' ? undefined : edit?.id
    if (await run(async () => `${d.title} ist gespeichert. ${syncText(await saveTask(cfg, tasks, d, id))}`)) setEdit(null)
  }

  return (
    <>
      <div className="adm-title"><h1>Aufgaben</h1><button className="btn" onClick={() => setEdit('new')}><Icon name="plus" />Neue Aufgabe</button></div>
      <p>Änderungen gelten ab heute für alle kommenden Tage. Wer eingetragen ist, bleibt eingetragen.{same && ` Eintragen geht bei allen Aufgaben von ${signUp(list[0]!)}.`}</p>
      {!tasks.length && <div className="adm-empty"><h2>Noch keine Aufgaben</h2><p>Leg die erste an, dann entsteht für jeden Tag ein Plan.</p></div>}
      <ul className="adm-rows">
        {list.map((t, i) => (
          <li key={t.id} className="adm-task">
            <div>
              <h2>{t.title}</h2>
              <p>{refText(t.start)}{t.end.kind !== 'none' && ` bis ${refText(t.end)}`}</p>
              <p className="adm-meta">{t.seats === 1 ? '1 Platz' : `${t.seats} Plätze`}{t.hasLeads ? ', dazu Chef und Stellvertreter' : ''}{t.note ? `. ${t.note}` : ''}</p>
              {!same && <p className="adm-meta">Eintragen: {signUp(t)}</p>}
            </div>
            <div className="adm-move">
              <button disabled={!i || busy} onClick={() => move(i, -1)}><Icon name="up" /><span className="vh">{t.title} nach oben</span></button>
              <button disabled={i === list.length - 1 || busy} onClick={() => move(i, 1)}><Icon name="down" /><span className="vh">{t.title} nach unten</span></button>
            </div>
            <div className="adm-row-actions">
              <button className="btn quiet" onClick={() => setEdit(t)}><Icon name="edit" />Bearbeiten<span className="vh"> von {t.title}</span></button>
              <button className="link bad" disabled={busy} onClick={() => run(async () => setDel({ task: t, entries: await futureEntries(t.id) }))}>Löschen<span className="vh"> von {t.title}</span></button>
            </div>
          </li>
        ))}
      </ul>
      {order && (
        <div className="adm-savebar">
          <button className="btn" disabled={busy} aria-busy={busy} onClick={async () => { if (await run(async () => { await saveOrder(cfg, list); return 'Neue Reihenfolge gespeichert.' })) setOrder(null) }}>Reihenfolge speichern</button>
          <button className="btn quiet" disabled={busy} onClick={() => setOrder(null)}>Verwerfen</button>
        </div>
      )}

      {edit && (
        <Sheet keepOpen title={edit === 'new' ? 'Neue Aufgabe' : `${edit.title} bearbeiten`} onClose={() => setEdit(null)}>
          <TaskForm start={edit === 'new' ? BLANK : edit} days={days} cfg={cfg.prayer} busy={busy} submit={busy ? 'Wird gespeichert' : 'Speichern'} onSave={save} onClose={() => setEdit(null)} />
        </Sheet>
      )}
      {del && (
        <Confirm title={`${del.task.title} löschen?`} action="Aufgabe löschen" busy={busy} onClose={() => setDel(null)} onYes={async () => {
          if (await run(async () => { await deleteTask(del.task.id); return `${del.task.title} ist gelöscht.` })) setDel(null)
        }}>
          <p>{del.entries ? `Ab heute gehen dabei ${del.entries === 1 ? '1 Eintrag' : `${del.entries} Einträge`} verloren. Sag den Leuten Bescheid.` : 'Ab heute ist hier niemand eingetragen.'} Vergangene Tage bleiben in der Übersicht.</p>
        </Confirm>
      )}
    </>
  )
}

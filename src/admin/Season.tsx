import { type FormEvent, useState } from 'react'
import { syncText } from '../lib/admin-api'
import { CALENDAR_URL } from '../lib/mawaqit'
import { DEFAULT_PRAYER, PRAYERS, PRAYER_LABEL, prayerTimes } from '../lib/prayer'
import { clock, dateKey, eachDay, longDate, shortDate } from '../lib/time'
import type { Prayer } from '../lib/types'
import { Icon } from '../ui/Icon'
import { seasonProblem } from './Setup'
import { firstDay, useAdmin } from './ctx'
import { Bad, Confirm, Field } from './parts'

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

export function Season() {
  const { cfg, tasks, office, run, busy } = useAdmin()
  const [from, setFrom] = useState(cfg.seasonStart)
  const [to, setTo] = useState(cfg.seasonEnd)
  const [adjust, setAdjust] = useState(cfg.prayer.adjust)
  const wrong = seasonProblem(from, to)
  const day = wrong ? cfg.seasonStart : firstDay({ ...cfg, seasonStart: from })
  const times = prayerTimes(day, { ...cfg.prayer, adjust })
  const dirty = from !== cfg.seasonStart || to !== cfg.seasonEnd || PRAYERS.some((p) => adjust[p] !== cfg.prayer.adjust[p])
  const step = (p: Prayer, by: number) => setAdjust((a) => ({ ...a, [p]: Math.max(-60, Math.min(60, (a[p] ?? 0) + by)) }))

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (wrong) return
    void run(async () => `Gespeichert. ${syncText(await office.saveConfig({ ...cfg, seasonStart: from, seasonEnd: to, prayer: { ...cfg.prayer, adjust } }, tasks))}`)
  }

  return (
    <form className="adm-form" onSubmit={save}>
      <section>
        <h2>Zeitraum</h2>
        <p>Beim Speichern entsteht für jeden Tag ein Plan. Vorhandene Einträge bleiben, auch wenn du das Datum verschiebst.</p>
        <div className="adm-two">
          <Field label="Erster Fastentag">{(id) => <input id={id} type="date" required value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
          <Field label="Letzter Fastentag">{(id) => <input id={id} type="date" required value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
        </div>
        {wrong ? <Bad>{wrong}</Bad> : <p className="adm-meta">{eachDay(from, to).length} Tage</p>}
        {!wrong && to < dateKey(new Date()) && <p className="adm-meta">Dieser Zeitraum ist vorbei. Für vergangene Tage legt die Seite nichts mehr an.</p>}
      </section>

      <section>
        <h2>Gebetszeiten</h2>
        <p>Die Zeiten kommen aus dem <a href={CALENDAR_URL} target="_blank" rel="noopener noreferrer">Mawaqit-Kalender der Moschee</a>, Stand Dezember 2026. Ändert er sich, korrigierst du sie hier in Minuten.</p>
        <table className="adm-prayers">
          <thead><tr><th scope="col">Gebet</th><th scope="col">Am {shortDate(day)}</th><th scope="col">Korrektur in Min.</th></tr></thead>
          <tbody>
            {PRAYERS.map((p) => (
              <tr key={p}>
                <th scope="row">{PRAYER_LABEL[p]}</th>
                <td><time>{clock(times[p])}</time></td>
                <td>
                  <div className="adm-step">
                    <button type="button" onClick={() => step(p, -1)}><span aria-hidden="true">−</span><span className="vh">{PRAYER_LABEL[p]} 1 Minute früher</span></button>
                    <output aria-label={`Korrektur ${PRAYER_LABEL[p]}`}>{signed(adjust[p] ?? 0)}</output>
                    <button type="button" onClick={() => step(p, 1)}><span aria-hidden="true">+</span><span className="vh">{PRAYER_LABEL[p]} 1 Minute später</span></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" className="link" onClick={() => setAdjust(DEFAULT_PRAYER.adjust)}>Zurück auf die Zeiten von Mawaqit</button>
      </section>

      <div className="actions">
        <button className="btn" disabled={busy || !!wrong || !dirty} aria-busy={busy}>{busy ? 'Pläne werden angelegt' : dirty ? 'Speichern und Tage erzeugen' : 'Alles gespeichert'}</button>
        <button type="button" className="btn quiet" disabled={busy || dirty} onClick={() => run(async () => syncText(await office.syncDays(cfg, tasks)))}>Tage noch mal erzeugen</button>
      </div>
    </form>
  )
}

export function Trial() {
  const { cfg, tasks, office, run, busy } = useAdmin()
  const [ask, setAsk] = useState(false)
  return (
    <section>
      <h2>Testbetrieb</h2>
      {cfg.test ? <>
        <p className="note need"><Icon name="alert" /><span>Der Testbetrieb {cfg.test.to < dateKey(new Date()) ? 'ist abgelaufen' : 'läuft'}: {longDate(cfg.test.from)} bis {longDate(cfg.test.to)}.</span></p>
        <button className="btn bad" disabled={busy} onClick={() => setAsk(true)}>Testbetrieb beenden</button>
      </> : <>
        <p>Probier den Plan vor dem Ramadan aus. Heute und die nächsten 7 Tage bekommen alle Aufgaben, und Eintragen geht den ganzen Tag.</p>
        <button className="btn quiet" disabled={busy} aria-busy={busy} onClick={() => run(async () => { await office.startTest(cfg, tasks); return 'Der Testbetrieb läuft. Öffne jetzt die Helferansicht.' })}>Testbetrieb starten</button>
      </>}
      {ask && cfg.test && (
        <Confirm title="Testbetrieb beenden?" action="Beenden und löschen" busy={busy} onClose={() => setAsk(false)} onYes={async () => {
          if (await run(async () => { await office.endTest(cfg); return 'Der Testbetrieb ist beendet, die Test-Einträge sind gelöscht.' })) setAsk(false)
        }}>
          <p>Du löschst alle Einträge vom {longDate(cfg.test.from)} bis {longDate(cfg.test.to)}. Der Plan für den Ramadan bleibt.</p>
        </Confirm>
      )}
    </section>
  )
}

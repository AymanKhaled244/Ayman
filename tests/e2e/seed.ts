import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { type Browser, type Page, expect } from '@playwright/test'
import { Timestamp, deleteField, doc, getDoc, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { CALENDAR } from '../../src/lib/mawaqit'
import { DEFAULT_PRAYER } from '../../src/lib/prayer'
import { addDays, berlin, dateKey } from '../../src/lib/time'

export const PROJECT = 'demo-helferplan'
/** Zwei Webseiten aus demselben Code, siehe seiten.mjs */
export const HAUPT = 'areas/haupt'
export const ZWEI = 'areas/x7k2m9q4w8e1r5t3'
export const SITE2 = 'http://127.0.0.1:5005'
export const today = () => dateKey(new Date())
const min = (m: number) => Timestamp.fromMillis(Date.now() + m * 60000)

let env: Awaited<ReturnType<typeof initializeTestEnvironment>> | undefined
const server = async () => (env ??= await initializeTestEnvironment({ projectId: PROJECT, firestore: { host: '127.0.0.1', port: 8080 } }))

/** Direkt in die Datenbank schreiben, an den Rules vorbei. Nur im Emulator möglich. */
export async function raw<T>(f: (db: any) => Promise<T>): Promise<T> {
  let out!: T
  await (await server()).withSecurityRulesDisabled(async (c) => { out = await f(c.firestore()) })
  return out
}

export async function wipe() {
  // Speichert der Test davor im Hintergrund noch, ist die Datenbank kurz gesperrt.
  await expect(async () => (await server()).clearFirestore()).toPass({ timeout: 10000 })
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE', headers: { authorization: 'Bearer owner' } })
}

export const people = (...names: string[]) => Object.fromEntries(names.map((n, i) => [`a_${i}`, { name: n, at: min(-90 + i) }]))

export function shift(taskId: string, extra: Record<string, unknown> = {}, day = 0) {
  const date = addDays(today(), day)
  const shiftTime = (m: number) => Timestamp.fromMillis(Date.now() + day * 86400000 + m * 60000)
  return {
    id: `${date}_${taskId}`,
    data: {
      date, dayAt: Timestamp.fromDate(berlin(date, '12:00')), taskId, title: taskId, note: '', seats: 2, order: 1, timeText: null,
      startAt: null, endAt: null, opensAt: shiftTime(-120), closesAt: shiftTime(180), cancelled: false, custom: false, people: {}, ...extra,
    },
  }
}

export function areas(b: ReturnType<typeof writeBatch>, db: any) {
  b.set(doc(db, HAUPT), { order: 0, label: 'Hauptseite', name: 'Verein der Zukunft', url: 'http://127.0.0.1:5000' })
  b.set(doc(db, ZWEI), { order: 1, label: 'Zweite', name: 'Zweite Seite', url: SITE2, people: 'Helferinnen', look: 'beere' })
}

export async function seed(shifts: ReturnType<typeof shift>[]) {
  await wipe()
  await raw(async (db) => {
    const b = writeBatch(db)
    areas(b, db)
    b.set(doc(db, HAUPT, 'config/app'), { seasonStart: today(), seasonEnd: addDays(today(), 29), prayer: DEFAULT_PRAYER, calendar: CALENDAR })
    for (const s of shifts) b.set(doc(db, HAUPT, 'shifts', s.id), s.data)
    await b.commit()
  })
}

export const patch = (id: string, data: Record<string, unknown>) => raw((db) => updateDoc(doc(db, HAUPT, 'shifts', id), data))
export const readShift = (id: string) => raw(async (db) => (await getDoc(doc(db, HAUPT, 'shifts', id))).data()!)
export { deleteField, min, setDoc, doc }

/** Neues Gerät: eigener Browser-Kontext, nur der Name. */
export async function helper(browser: Browser, name: string, options = {}, url = '/'): Promise<Page> {
  const page = await (await browser.newContext(options)).newPage()
  await page.goto(url)
  await enter(page, name)
  await expect(page.getByRole('navigation', { name: 'Ansicht' })).toBeVisible()
  return page
}
export async function enter(page: Page, name: string) {
  await page.getByLabel('Dein Name').fill(name)
  await page.getByRole('button', { name: 'Zu den Aufgaben' }).click()
}
export const task = (page: Page, title: string) => page.locator(`[data-task="${title}"]`)

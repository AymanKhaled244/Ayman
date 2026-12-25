import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { type Browser, type Page, expect } from '@playwright/test'
import { Timestamp, deleteField, doc, getDoc, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { DEFAULT_PRAYER } from '../../src/lib/prayer'
import { addDays, berlin, dateKey } from '../../src/lib/time'

export const PROJECT = 'demo-helferplan'
export const CODE = 'dattel-laterne-482'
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
      date, dayAt: Timestamp.fromDate(berlin(date, '12:00')), taskId, title: taskId, note: '', seats: 2, order: 1, hasLeads: false, chief: null, deputy: null,
      startAt: null, endAt: null, opensAt: shiftTime(-120), closesAt: shiftTime(180), cancelled: false, custom: false, leadsCustom: false, people: {}, ...extra,
    },
  }
}

export async function seed(shifts: ReturnType<typeof shift>[]) {
  await wipe()
  await raw(async (db) => {
    const b = writeBatch(db)
    b.set(doc(db, 'secrets/access'), { code: CODE })
    b.set(doc(db, 'config/app'), { seasonStart: today(), seasonEnd: addDays(today(), 29), prayer: DEFAULT_PRAYER })
    for (const s of shifts) b.set(doc(db, 'shifts', s.id), s.data)
    await b.commit()
  })
}

export const patch = (id: string, data: Record<string, unknown>) => raw((db) => updateDoc(doc(db, 'shifts', id), data))
export const readShift = (id: string) => raw(async (db) => (await getDoc(doc(db, 'shifts', id))).data()!)
export { deleteField, min, setDoc, doc }

/** Neues Gerät: eigener Browser-Kontext, Code und Namen eingeben. */
export async function helper(browser: Browser, first: string, last: string, options = {}): Promise<Page> {
  const page = await (await browser.newContext(options)).newPage()
  await page.goto('/')
  await enter(page, first, last)
  await expect(page.getByRole('navigation', { name: 'Ansicht' })).toBeVisible()
  return page
}
export async function enter(page: Page, first: string, last: string, code = CODE) {
  await page.getByLabel('Vereinscode', { exact: true }).fill(code)
  await page.getByLabel('Vorname').fill(first)
  await page.getByLabel('Nachname').fill(last)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Weiter zum Plan' }).click()
}
export const task = (page: Page, title: string) => page.locator(`[data-task="${title}"]`)

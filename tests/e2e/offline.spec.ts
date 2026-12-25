import { expect, test } from '@playwright/test'
import { enter, people, seed, shift } from './seed'

test.use({ serviceWorkers: 'allow' })

test('Startet ohne Netz mit dem letzten Stand', async ({ page }) => {
  await seed([shift('Essen', { seats: 6, people: people('Bilal S.') })])
  await page.goto('/')
  await enter(page, 'Amina', 'K')
  await expect(page.getByText('Bilal S.')).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect(page.getByText('Bilal S.')).toBeVisible()
  await page.context().setOffline(true)
  await page.reload()
  await expect(page.getByText('Du bist offline.')).toBeVisible()
  await expect(page.getByText('Bilal S.')).toBeVisible()
})

test('Sicherheits-Header und noindex sind gesetzt', async ({ request }) => {
  const h = (await request.get('/')).headers()
  expect(h['content-security-policy']).toContain("default-src 'none'")
  expect(h['content-security-policy']).not.toContain('unsafe')
  expect(h['x-robots-tag']).toContain('noindex')
  expect(h['x-content-type-options']).toBe('nosniff')
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /')
})

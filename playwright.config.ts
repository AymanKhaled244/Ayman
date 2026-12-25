import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

const chromium = '/opt/pw-browsers/chromium'

export default defineConfig({
  testDir: 'tests/e2e',
  // Alle Tests teilen sich einen Emulator, deshalb laufen sie nacheinander.
  workers: 1,
  fullyParallel: false,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5000',
    locale: 'de-DE',
    // Absichtlich nicht Berlin: Die App muss trotzdem Berliner Zeit zeigen.
    timezoneId: 'America/New_York',
    serviceWorkers: 'block',
    launchOptions: existsSync(chromium) ? { executablePath: chromium } : {},
  },
  projects: [
    { name: 'handy', use: { viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
})

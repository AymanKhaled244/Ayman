#!/usr/bin/env node
/**
 * Ende-zu-Ende-Test der Testseite in Chromium (Playwright) mit „falschem Mikrofon“:
 * eine WAV-Datei wird als Mikrofon eingespielt, die Seite nimmt auf, erkennt im Browser
 * (WebAssembly) und wertet aus. Ausgabe: Ergebnis als JSON, optional ein Bildschirmfoto.
 *
 *   node e2e.mjs <url> <wav> <sure> <vers> [turbo|small] [screenshot.png]
 *   z. B. node serve.mjs 7862 <modell-ordner> &
 *         node e2e.mjs "http://127.0.0.1:7862/?modellquelle=lokal" clip.wav 1 2 small
 *
 * Für den privaten Space: HF_SIGN=<jwt> hängt ?__sign=… an (Cookie für den Space).
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require('/opt/node-tools/node_modules/playwright');
}

const [urlArg, wav, surah, verse, model = 'turbo', shot] = process.argv.slice(2);
if (!urlArg || !wav || !surah || !verse) {
  console.error('Aufruf: node e2e.mjs <url> <wav> <sure> <vers> [turbo|small] [screenshot.png]');
  process.exit(1);
}
const seconds = Number(
  execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav], { encoding: 'utf8' }),
);
const url = new URL(urlArg);
url.searchParams.set('sure', surah);
url.searchParams.set('vers', verse);
url.searchParams.set('modell', model);
if (process.env.HF_SIGN) url.searchParams.set('__sign', process.env.HF_SIGN);

const proxy = process.env.HTTPS_PROXY && !/^(127\.0\.0\.1|localhost)$/.test(url.hostname)
  ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' }
  : undefined;
const browser = await playwright.chromium.launch({
  proxy,
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${wav}%noloop`,
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const context = await browser.newContext({
  viewport: { width: 393, height: 852 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  permissions: ['microphone'],
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
});
const page = await context.newPage();
page.on('pageerror', (e) => console.error('[seite]', e.message));
page.on('console', (m) => m.type() === 'error' && console.error('[konsole]', m.text()));
const t0 = Date.now();
await page.goto(url.href, { waitUntil: 'load' });
const isolated = await page.evaluate(() => self.crossOriginIsolated);
const loadBtn = page.locator('#model-load');
await page.waitForFunction(() => {
  const s = document.querySelector('#model-status')?.textContent ?? '';
  return s.startsWith('Bereit') || !document.querySelector('#model-load').hidden;
}, null, { timeout: 120_000 });
if (await loadBtn.isVisible()) await loadBtn.click();
await page.waitForFunction(() => (document.querySelector('#model-status')?.textContent ?? '').startsWith('Bereit') || (document.querySelector('#model-status')?.textContent ?? '').includes('nicht'), null, { timeout: 15 * 60_000 });
const modelStatus = await page.locator('#model-status').textContent();
const modelReady = (Date.now() - t0) / 1000;
await page.click('[data-action="start"]');
await page.waitForTimeout(seconds * 1000 + 700);
await page.click('[data-action="stop"]');
await page.waitForFunction(() => window.__lastJob, null, { timeout: 15 * 60_000 });
const job = await page.evaluate(() => {
  const j = window.__lastJob;
  return { ...j, result: j.result ? { correctCount: j.result.correctCount, recitedCount: j.result.recitedCount, statuses: j.result.words.map((w) => `${w.verse}:${w.wordIndex}=${w.status}${w.heard ? '(' + w.heard + ')' : ''}`).filter((s) => !s.includes('pending')) } : undefined };
});
const title = await page.locator('.r-title, .gate h2').first().textContent().catch(() => null);
console.log(JSON.stringify({ isolated, modelStatus, modelReadySeconds: modelReady, title, job }, null, 2));
if (shot) {
  await page.locator('.r-title').first().evaluate((el) => el.closest('.dock').scrollIntoView({ block: 'end' })).catch(() => {});
  // Ergebnis-Karte und markierte Verse gemeinsam zeigen
  await page.evaluate(() => {
    const v = document.querySelector('.verses-card');
    window.scrollTo(0, v.getBoundingClientRect().top + window.scrollY - 12);
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot });
}
await browser.close();

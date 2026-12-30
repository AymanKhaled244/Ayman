#!/usr/bin/env node
/**
 * Ende-zu-Ende-Test der Testseite in Chromium (Playwright) mit „falschem Mikrofon“:
 * eine WAV-Datei wird als Mikrofon eingespielt, die Seite nimmt auf, erkennt im Browser
 * (WebAssembly) und wertet aus. Ausgabe: Ergebnis als JSON, optional ein Bildschirmfoto.
 *
 *   node e2e.mjs <url> <wav> <sure> <vers> [screenshot.png]
 *   z. B. node serve.mjs 7862 <modell-ordner> &
 *         node e2e.mjs "http://127.0.0.1:7862/?modellquelle=lokal" clip.wav 1 2
 *
 * IFRAME=1: wie Safari auf huggingface.co – Seite steckt in einem fremden iframe und
 * JEDE nachgeladene Datei des Space wird blockiert (dort 401).
 * Für den privaten Space: HF_SIGN=<jwt> hängt ?__sign=… an (Cookie für den Space).
 */
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require('/opt/node-tools/node_modules/playwright');
}

const [urlArg, wav, surah, verse, shot] = process.argv.slice(2);
if (!urlArg || !wav || !surah || !verse) {
  console.error('Aufruf: node e2e.mjs <url> <wav> <sure> <vers> [screenshot.png]');
  process.exit(1);
}
const seconds = Number(
  execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav], { encoding: 'utf8' }),
);
const url = new URL(urlArg);
url.searchParams.set('sure', surah);
url.searchParams.set('vers', verse);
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
let view = page;
if (process.env.IFRAME === '1') {
  await context.route((u) => u.host === url.host, (r) =>
    r.request().resourceType() === 'document' || new URL(r.request().url()).pathname.startsWith('/models/') ? r.continue() : (console.error('[blockiert]', new URL(r.request().url()).pathname), r.fulfill({ status: 401 })));
  const html = `<body style="margin:0"><iframe name="space" allow="microphone" style="border:0;width:100vw;height:100vh" src="${url.href.replace(/&/g, '&amp;')}"></iframe>`;
  if (url.hostname === '127.0.0.1') {
    // Lokal braucht die fremde Seite einen echten Server (Chromium schützt lokale Adressen).
    const srv = http.createServer((_q, r) => r.writeHead(200, { 'Content-Type': 'text/html' }).end(html));
    await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
    srv.unref();
    await page.goto(`http://localhost:${srv.address().port}/`, { waitUntil: 'load' });
  } else {
    await context.route('https://einbettung.test/', (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await page.goto('https://einbettung.test/', { waitUntil: 'load' });
  }
  view = page.frame('space');
} else await page.goto(url.href, { waitUntil: 'load' });
if (await view.locator('#first-ok').isVisible()) await view.click('#first-ok');
const loadBtn = view.locator('#model-load');
await view.waitForFunction(() => {
  const s = document.querySelector('#model-status')?.textContent ?? '';
  return s.startsWith('Bereit') || !document.querySelector('#model-load').hidden;
}, null, { timeout: 120_000 });
if (await loadBtn.isVisible()) await loadBtn.click();
await view.waitForFunction(() => (document.querySelector('#model-status')?.textContent ?? '').startsWith('Bereit') || (document.querySelector('#model-status')?.textContent ?? '').includes('nicht'), null, { timeout: 15 * 60_000 });
const modelStatus = await view.locator('#model-status').textContent();
const modelReady = (Date.now() - t0) / 1000;
await view.click('[data-action="start"]');
// Was schon während der Aufnahme markiert ist, jede halbe Sekunde (nur Änderungen)
const live = [];
for (const start = Date.now(); Date.now() - start < seconds * 1000 + 700; await page.waitForTimeout(500)) {
  const marks = await view.evaluate(() =>
    [...document.querySelectorAll('.verse')].flatMap((v) => [...v.querySelectorAll('.w')].flatMap((w, i) => (w.classList[1] ? [`${v.querySelector('.vnum').textContent}:${i}=${w.classList[1]}`] : []))).join(' '),
  );
  if (marks !== (live.at(-1)?.marks ?? '')) live.push({ second: Math.round((Date.now() - start) / 100) / 10, marks });
}
await view.click('[data-action="stop"]');
await view.waitForFunction(() => window.__lastJob, null, { timeout: 15 * 60_000 });
const job = await view.evaluate(() => {
  const j = window.__lastJob;
  return { ...j, samples: undefined, result: j.result ? { correctCount: j.result.correctCount, recitedCount: j.result.recitedCount, statuses: j.result.words.map((w) => `${w.verse}:${w.wordIndex}=${w.status}${w.heard ? '(' + w.heard + ')' : ''}`).filter((s) => !s.includes('pending')) } : undefined };
});
const title = await view.locator('.r-title, .gate h2').first().textContent().catch(() => null);
console.log(JSON.stringify({ modelStatus, modelReadySeconds: modelReady, title, live, job }, null, 2));
if (shot) {
  await view.locator('.r-title').first().evaluate((el) => el.closest('.dock').scrollIntoView({ block: 'end' })).catch(() => {});
  // Ergebnis-Karte und markierte Verse gemeinsam zeigen
  await view.evaluate(() => {
    const v = document.querySelector('.verses-card');
    window.scrollTo(0, v.getBoundingClientRect().top + window.scrollY - 12);
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot });
}
await browser.close();

/**
 * App-Symbol und Startbild: das „ب“, mit dem der Koran beginnt, sein Punkt in Rot wie in den ältesten Handschriften.
 * Umriss aus Amiri Bold (SIL OFL 1.1), derselben Schrift wie die Suren-Namen. Braucht Playwright: node tools/icon/build.mjs
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.join(import.meta.dirname, '../..');
const GREEN = '#24483A', BEIGE = '#E6DAC0', RED = '#A83024', NIGHT = '#131B16', LIGHT = '#E4D5B2', LIGHT_RED = '#D9614F';
// Schriftkoordinaten, y nach oben: 63 bis 862 breit, -271 bis 386 hoch.
const BA =
  'M92 74Q43 135 76 229Q83 248 96 268Q109 289 128 311Q142 326 152 316Q163 306 149 292Q113 254 119 221Q138 106 419 106Q538 106 636 128Q735 149 813 193Q804 231 769 261Q760 270 765 285L794 373Q803 401 825 367Q876 288 857 173Q847 117 814 96Q732 44 632 14Q533 -15 415 -21Q179 -33 92 74Z';
const DOT = 'M466 -133Q472 -125 483 -128Q503 -135 522 -146Q540 -157 556 -171Q564 -179 559 -189L511 -265Q504 -275 493 -267Q483 -259 421 -222Q410 -215 417 -205Z';

/** width = Breite des Buchstabens im 1000er-Feld */
function svg({ width, letter, dot = RED, bg, radius = 0 }) {
  const k = width / 800;
  // Der Punkt etwas größer als in der Schrift, damit er auch im kleinen Symbol rot leuchtet.
  const mark =
    letter &&
    `<g transform="translate(500 ${500 + 45 * k}) scale(${k} ${-k}) translate(-462 0)"><path fill="${letter}" d="${BA}"/>` +
      `<path fill="${dot}" transform="translate(488 -205) scale(1.45) translate(-488 198)" d="${DOT}"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000">${bg ? `<rect width="1000" height="1000" rx="${radius}" fill="${bg}"/>` : ''}${mark || ''}</svg>`;
}

const FILES = [
  ['assets/icon.png', 1024, { width: 640, letter: GREEN, bg: BEIGE }],
  ['assets/favicon.png', 48, { width: 780, letter: GREEN, bg: BEIGE }],
  // Android zeigt vom Vordergrund sicher nur die mittleren 61 %.
  ['assets/android-icon-foreground.png', 512, { width: 440, letter: GREEN }],
  ['assets/android-icon-background.png', 512, { bg: BEIGE }],
  ['assets/android-icon-monochrome.png', 432, { width: 440, letter: '#FFFFFF', dot: '#FFFFFF' }],
  ['assets/splash-icon.png', 1024, { width: 720, letter: GREEN }],
  ['assets/splash-icon-dark.png', 1024, { width: 720, letter: LIGHT, dot: LIGHT_RED }],
];
const browser = await chromium.launch();
for (const [file, size, options] of FILES) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>*{margin:0}svg{display:block}</style>${svg(options)}`);
  await page.screenshot({ path: path.join(root, file), omitBackground: !options.bg });
  await page.close();
}
await browser.close();
fs.writeFileSync(path.join(root, 'tools/test-space/public/icon.svg'), svg({ width: 760, letter: GREEN, bg: BEIGE, radius: 180 }) + '\n');
console.log('Startbild-Farben in app.json:', BEIGE, NIGHT);

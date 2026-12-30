/**
 * App-Symbol und Startbild: das „ب“, mit dem der Koran beginnt, sein Punkt in Rot wie in den ältesten Handschriften.
 * Umriss aus Reem Kufi Bold (SIL OFL 1.1). Braucht Playwright: node tools/icon/build.mjs
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.join(import.meta.dirname, '../..');
const INK = '#17130F', SAFFRON = '#F5BC24', RED = '#CC2D1A', NIGHT = '#15120E';
// Schriftkoordinaten: 800 breit, 340 hoch, y nach oben.
const BA = 'M25 0 109 140H685V0ZM605 0V140H685V309L825 340V23Q825 11 815 6Q805 1 795 .5Q785 0 785 0Z';

/** width = Breite des Buchstabens im 1000er-Feld */
function svg({ width, letter, dot = RED, bg, radius = 0 }) {
  const k = width / 800, r = 112;
  const top = 500 - ((340 + 60 + 2 * r) * k) / 2;
  const mark =
    letter &&
    `<g transform="translate(${500 - 425 * k} ${top + 340 * k}) scale(${k})"><path transform="scale(1 -1)" fill="${letter}" d="${BA}"/>` +
      `<path fill="${dot}" d="M425 60l${r} ${r}l-${r} ${r}l-${r}-${r}z"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000">${bg ? `<rect width="1000" height="1000" rx="${radius}" fill="${bg}"/>` : ''}${mark || ''}</svg>`;
}

const FILES = [
  ['assets/icon.png', 1024, { width: 640, letter: INK, bg: SAFFRON }],
  ['assets/favicon.png', 48, { width: 760, letter: INK, bg: SAFFRON }],
  // Android zeigt vom Vordergrund sicher nur die mittleren 61 %.
  ['assets/android-icon-foreground.png', 512, { width: 470, letter: INK }],
  ['assets/android-icon-background.png', 512, { bg: SAFFRON }],
  ['assets/android-icon-monochrome.png', 432, { width: 470, letter: '#FFFFFF', dot: '#FFFFFF' }],
  ['assets/splash-icon.png', 1024, { width: 720, letter: INK }],
  ['assets/splash-icon-dark.png', 1024, { width: 720, letter: SAFFRON }],
];
const browser = await chromium.launch();
for (const [file, size, options] of FILES) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>*{margin:0}svg{display:block}</style>${svg(options)}`);
  await page.screenshot({ path: path.join(root, file), omitBackground: !options.bg });
  await page.close();
}
await browser.close();
fs.writeFileSync(path.join(root, 'tools/test-space/public/icon.svg'), svg({ width: 740, letter: INK, bg: SAFFRON, radius: 180 }) + '\n');
console.log('Startbild-Farben in app.json:', SAFFRON, NIGHT);

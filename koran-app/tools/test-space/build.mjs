#!/usr/bin/env node
/**
 * Baut den Ordner dist/ für den Hugging-Face-Space aus dem AKTUELLEN App-Quelltext.
 *
 *   cd koran-app/tools/test-space && npm install && npm run build
 *
 * - dist/index.html: die ganze Seite in einer Datei – public/, App-Code (logic.ts → window.KoranLogic),
 *   Worker und ONNX Runtime (WebAssembly)
 * - dist/app/logic.cjs: derselbe App-Code für Node-Werkzeuge (tools/model), wird nicht hochgeladen
 * - Space-Beschreibung und Tanzil-Lizenz
 *
 * Danach: `npm run deploy` (lädt dist/ in den Space hoch, siehe README.md).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

import * as esbuild from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '../..');
const srcDir = path.join(appRoot, 'src');
const dist = path.join(here, 'dist');
const pub = (file) => path.join(here, 'public', file);

/** "@/x/y" → src/x/y (wie tsconfig "paths" in der App). */
const aliasPlugin = {
  name: 'app-alias',
  setup(build) {
    build.onResolve({ filter: /^@\// }, (args) =>
      build.resolve('./' + args.path.slice(2), { resolveDir: srcDir, kind: args.kind }),
    );
  },
};

async function bundle(entry, options) {
  const result = await esbuild.build({
    entryPoints: [entry],
    write: false,
    bundle: true,
    define: { __DEV__: 'false', 'process.env.NODE_ENV': '"production"' },
    plugins: [aliasPlugin],
    legalComments: 'inline',
    charset: 'utf8',
    logLevel: 'warning',
    ...options,
  });
  return result.outputFiles[0].text;
}
const browser = { platform: 'browser', minify: true, target: ['safari16.4', 'chrome100'] };

let commit = 'unbekannt';
try {
  commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: appRoot, encoding: 'utf8' }).trim();
  const dirty = execFileSync('git', ['status', '--porcelain', '--', 'src', 'tools/test-space'], { cwd: appRoot, encoding: 'utf8' }).trim();
  if (dirty) commit += '+lokal';
} catch {
  /* kein git – egal */
}
const ortDir = path.dirname(createRequire(import.meta.url).resolve('onnxruntime-web/wasm'));
const onnxruntime = JSON.parse(fs.readFileSync(path.join(ortDir, '../package.json'), 'utf8')).version;
const buildInfo = { appCommit: commit, builtAt: new Date().toISOString(), onnxruntime };

const logic = await bundle(path.join(here, 'logic.ts'), { ...browser, format: 'iife', globalName: 'KoranLogic' });
const letterWorker = await bundle(pub('letter-worker.js'), { ...browser, format: 'esm' });
const nodeLogic = await bundle(path.join(here, 'logic.ts'), { platform: 'node', format: 'cjs', target: 'node22' });
const ortWasm = gzipSync(fs.readFileSync(path.join(ortDir, 'ort-wasm-simd-threaded.wasm')), { level: 9 });

// Kurzer Selbsttest: Das Bündel lädt und der App-Code läuft.
const L = new Function(`${logic};return KoranLogic;`)();
if (L.getRefWords(1, 1, 1).length !== 4 || !(L.TOO_QUIET_RMS > 0) || L.planChunks(new Int16Array(16000)).length !== 1) {
  throw new Error('Selbsttest des Bündels fehlgeschlagen');
}

// Alles in index.html einbetten: Im privaten Space lehnt Hugging Face nachgeladene
// Dateien in Safari mit 401 ab (eingebettete Seite, kein Cookie/Referer).
let html = fs.readFileSync(pub('index.html'), 'utf8');
const swap = (from, to) => {
  if (html.split(from).length !== 2) throw new Error(`index.html: "${from}" nicht genau einmal gefunden`);
  html = html.replace(from, () => to);
};
const inlineJs = (js) => {
  const safe = js.replace(/<\/(script)/gi, '<\\/$1');
  if (safe.includes('<!--')) throw new Error('"<!--" im eingebetteten Skript');
  return safe;
};
swap('href="icon.svg"', `href="data:image/svg+xml;base64,${fs.readFileSync(pub('icon.svg')).toString('base64')}"`);
// Schriften aus den Paketen der App (SIL Open Font License): So fragt die Seite keinen Google-Server.
const FONTS = [
  ['Amiri Quran', 'amiri-quran', 400, 'Regular'], ['Noto Kufi Arabic', 'noto-kufi-arabic', 600, 'SemiBold'],
  ['Bricolage Grotesque', 'bricolage-grotesque', 600, 'SemiBold'], ['Bricolage Grotesque', 'bricolage-grotesque', 700, 'Bold'],
  ['Figtree', 'figtree', 400, 'Regular'], ['Figtree', 'figtree', 500, 'Medium'], ['Figtree', 'figtree', 600, 'SemiBold'], ['Figtree', 'figtree', 700, 'Bold'],
];
const fontFaces = FONTS.map(([family, folder, weight, name]) => {
  const file = path.join(appRoot, 'node_modules/@expo-google-fonts', folder, `${weight}${name}`, `${family.replace(/ /g, '')}_${weight}${name}.ttf`);
  return `@font-face{font-family:'${family}';font-weight:${weight};font-display:swap;src:url(data:font/ttf;base64,${fs.readFileSync(file).toString('base64')}) format('truetype')}`;
}).join('\n');
swap('<link rel="stylesheet" href="style.css">', `<style>\n${fontFaces}\n${fs.readFileSync(pub('style.css'), 'utf8')}\n</style>`);
swap(
  '</body>',
  [
    `<script type="text/plain" id="worker-letter">${inlineJs(letterWorker)}</script>`,
    `<script type="text/plain" id="wasm-ort-gz">${ortWasm.toString('base64')}</script>`,
    `<script>${inlineJs(logic)};window.KORAN_BUILD=${JSON.stringify(buildInfo)};</script>`,
    `<script>${inlineJs(fs.readFileSync(pub('places.js'), 'utf8'))}</script>`,
    `<script>${inlineJs(fs.readFileSync(pub('recordings.js'), 'utf8'))}</script>`,
    `<script>${inlineJs(fs.readFileSync(pub('app.js'), 'utf8'))}</script>`,
    '</body>',
  ].join('\n'),
);

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'app'), { recursive: true });
fs.writeFileSync(path.join(dist, 'index.html'), html);
fs.writeFileSync(path.join(dist, 'app/logic.cjs'), nodeLogic);
fs.copyFileSync(path.join(here, 'space-card.md'), path.join(dist, 'README.md'));
fs.copyFileSync(path.join(srcDir, 'quran/data/TANZIL-LICENSE.txt'), path.join(dist, 'TANZIL-LICENSE.txt'));
console.log(`dist/ fertig (App-Stand ${commit}, index.html ${(html.length / 1e6).toFixed(1)} MB, Selbsttest ok)`);

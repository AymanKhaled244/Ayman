#!/usr/bin/env node
/**
 * Baut den Ordner dist/ für den Hugging-Face-Space aus dem AKTUELLEN App-Quelltext.
 *
 *   cd koran-app/tools/test-space && npm install && npm run build
 *
 * - bündelt logic.ts (Abgleich, Koran-Text, Stückeln, Filter – alles aus src/) mit esbuild
 *   nach dist/logic.js (window.KoranLogic); Pfad-Alias "@/…" → src/…
 * - kopiert Seite (public/), whisper.cpp-WebAssembly (wasm/out/), Space-Beschreibung und
 *   Tanzil-Lizenz dazu. Ergebnis ist eine rein statische Seite.
 *
 * Danach: `npm run deploy` (lädt dist/ in den Space hoch, siehe README.md).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as esbuild from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '../..');
const srcDir = path.join(appRoot, 'src');
const dist = path.join(here, 'dist');

/** "@/x/y" → src/x/y (wie tsconfig "paths" in der App). */
const aliasPlugin = {
  name: 'app-alias',
  setup(build) {
    build.onResolve({ filter: /^@\// }, (args) =>
      build.resolve('./' + args.path.slice(2), { resolveDir: srcDir, kind: args.kind }),
    );
  },
};

/**
 * Native Module der App gibt es in Node nicht. Sie werden durch einen harmlosen
 * Platzhalter ersetzt; benutzt werden aus diesen Dateien nur reine Konstanten.
 */
const NATIVE = /^(whisper\.rn|react-native|react|expo-[a-z-]+|@react-native-async-storage\/.*)(\/.*)?$/;
const stubPlugin = {
  name: 'native-stubs',
  setup(build) {
    build.onResolve({ filter: NATIVE }, (args) => ({ path: args.path, namespace: 'native-stub' }));
    build.onLoad({ filter: /.*/, namespace: 'native-stub' }, () => ({
      contents:
        'const p = new Proxy(function () {}, { get: (_t, k) => (k === "__esModule" ? false : p), apply: () => p });\nmodule.exports = p;',
      loader: 'js',
    }));
  },
};

let commit = 'unbekannt';
try {
  commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: appRoot, encoding: 'utf8' }).trim();
  const dirty = execFileSync('git', ['status', '--porcelain', '--', 'src'], { cwd: appRoot, encoding: 'utf8' }).trim();
  if (dirty) commit += '+lokal';
} catch {
  /* kein git – egal */
}
const wasmOut = path.join(here, 'wasm', 'out');
const whisperVersion = fs.readFileSync(path.join(wasmOut, 'VERSION.txt'), 'utf8').trim().replace(/^whisper\.cpp\s*/, '');
const buildInfo = { appCommit: commit, builtAt: new Date().toISOString(), whisper: whisperVersion };

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

// App-Logik für den Browser: window.KoranLogic
await esbuild.build({
  entryPoints: [path.join(here, 'logic.ts')],
  outfile: path.join(dist, 'logic.js'),
  bundle: true,
  platform: 'browser',
  format: 'iife',
  globalName: 'KoranLogic',
  target: ['safari15', 'chrome100'],
  define: { __DEV__: 'false', 'process.env.NODE_ENV': '"production"' },
  plugins: [aliasPlugin, stubPlugin],
  legalComments: 'inline',
  charset: 'utf8',
  minify: true,
  footer: { js: `window.KORAN_BUILD=${JSON.stringify(buildInfo)};` },
  logLevel: 'warning',
});

// Dasselbe für Node (Werkzeuge wie tools/model/error-test/eval.cjs) – wird nicht hochgeladen.
await esbuild.build({
  entryPoints: [path.join(here, 'logic.ts')],
  outfile: path.join(dist, 'app', 'logic.cjs'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  define: { __DEV__: 'false', 'process.env.NODE_ENV': '"production"' },
  plugins: [aliasPlugin, stubPlugin],
  legalComments: 'inline',
  charset: 'utf8',
  logLevel: 'warning',
});

fs.cpSync(path.join(here, 'public'), dist, { recursive: true });
// whisper.cpp-WebAssembly + Worker-Logik in EINER Datei (die pthread-Worker laden die
// Datei, in der sie gestartet wurden – siehe Kopf von public/worker.js).
fs.rmSync(path.join(dist, 'worker.js'));
fs.mkdirSync(path.join(dist, 'whisper'));
const workerJs = fs.readFileSync(path.join(here, 'public', 'worker.js'), 'utf8');
for (const v of ['mt', 'st']) {
  const name = `koran-whisper-${v}`;
  fs.copyFileSync(path.join(wasmOut, `${name}.wasm`), path.join(dist, 'whisper', `${name}.wasm`));
  const emJs = fs.readFileSync(path.join(wasmOut, `${name}.js`), 'utf8');
  fs.writeFileSync(path.join(dist, 'whisper', `${name}.js`), `${emJs}\n;\n${workerJs}`);
}
fs.copyFileSync(path.join(here, 'space-card.md'), path.join(dist, 'README.md'));
fs.copyFileSync(path.join(srcDir, 'quran/data/TANZIL-LICENSE.txt'), path.join(dist, 'TANZIL-LICENSE.txt'));

// Kurzer Selbsttest: Bündel lädt und der Abgleich läuft.
const code = fs.readFileSync(path.join(dist, 'logic.js'), 'utf8');
const L = new Function('window', `${code};return KoranLogic;`)({});
const ref = L.getRefWords(1, 1, 1);
const r = L.evaluateRecitation(ref, 'بسم الله الرحمن الرحيم');
if (r.correctCount !== ref.length || L.TOO_QUIET_RMS <= 0 || L.planChunks(new Int16Array(16000)).length !== 1) {
  throw new Error('Selbsttest des Bündels fehlgeschlagen');
}
const kb = Math.round(code.length / 1024);
console.log(`dist/ fertig (App-Stand ${commit}, whisper.cpp ${whisperVersion}, logic.js ${kb} KB, Selbsttest ok)`);

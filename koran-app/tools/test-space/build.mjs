#!/usr/bin/env node
/**
 * Baut den Ordner dist/ für den Hugging-Face-Space aus dem AKTUELLEN App-Quelltext.
 *
 *   cd koran-app/tools/test-space && npm install && npm run build
 *
 * - bündelt logic.ts (Abgleich, Koran-Text, Stückeln, Filter – alles aus src/) mit esbuild
 *   nach dist/app/logic.cjs; Pfad-Alias "@/…" → src/…
 * - kopiert Server, Seite, Dockerfile, Space-Beschreibung und Tanzil-Lizenz dazu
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

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'app'), { recursive: true });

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

function copy(from, to) {
  const target = path.join(dist, to);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(path.join(here, from), target, { recursive: true });
}

copy('Dockerfile', 'Dockerfile');
copy('space-card.md', 'README.md');
copy('server', 'server');
copy('public', 'public');
fs.copyFileSync(path.join(srcDir, 'quran/data/TANZIL-LICENSE.txt'), path.join(dist, 'TANZIL-LICENSE.txt'));

let commit = 'unbekannt';
try {
  commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: appRoot, encoding: 'utf8' }).trim();
  const dirty = execFileSync('git', ['status', '--porcelain', '--', 'src'], { cwd: appRoot, encoding: 'utf8' }).trim();
  if (dirty) commit += '+lokal';
} catch {
  /* kein git – egal */
}
fs.writeFileSync(
  path.join(dist, 'app', 'build-info.json'),
  JSON.stringify({ appCommit: commit, builtAt: new Date().toISOString() }, null, 2) + '\n',
);

// Kurzer Selbsttest: Bündel lädt und der Abgleich läuft.
const { createRequire } = await import('node:module');
const L = createRequire(import.meta.url)(path.join(dist, 'app', 'logic.cjs'));
const ref = L.getRefWords(1, 1, 1);
const r = L.evaluateRecitation(ref, 'بسم الله الرحمن الرحيم');
if (r.correctCount !== ref.length || L.TOO_QUIET_RMS <= 0 || L.planChunks(new Int16Array(16000)).length !== 1) {
  throw new Error('Selbsttest des Bündels fehlgeschlagen');
}
const kb = Math.round(fs.statSync(path.join(dist, 'app', 'logic.cjs')).size / 1024);
console.log(`dist/ fertig (App-Stand ${commit}, logic.cjs ${kb} KB, Selbsttest ok)`);

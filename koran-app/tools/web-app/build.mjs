#!/usr/bin/env node
/**
 * Baut die App als Web-Fassung nach tools/web-app/dist: dieselbe App (expo export), dazu der Rechenkern für den Browser.
 *
 *   npm run build   (einmal vorher: cd ../test-space && npm install, von dort kommen ONNX Runtime und esbuild)
 *   npm run deploy  lädt dist/ in den Hugging-Face-Space hoch
 *
 * Auf dem iPhone: Link in Safari öffnen, Teilen → „Zum Home-Bildschirm“. Dann startet sie im Vollbild wie eine App.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, '../..');
const space = path.join(app, 'tools/test-space');
const dist = path.join(here, 'dist');
const fromSpace = createRequire(path.join(space, 'package.json'));
const esbuild = fromSpace('esbuild');

fs.rmSync(dist, { recursive: true, force: true });
execFileSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', dist], { cwd: app, stdio: ['ignore', 'ignore', 'inherit'] });

// Rechenkern
const engine = path.join(dist, 'engine');
fs.mkdirSync(engine);
await esbuild.build({
  entryPoints: [path.join(space, 'public/letter-worker.js')],
  outfile: path.join(engine, 'letter-worker.js'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['safari16.4', 'chrome100'],
  minify: true,
  charset: 'utf8',
  define: { __DEV__: 'false', 'process.env.NODE_ENV': '"production"' },
  logLevel: 'warning',
  plugins: [
    {
      name: 'app-alias',
      setup(build) {
        build.onResolve({ filter: /^@\// }, (args) => build.resolve('./' + args.path.slice(2), { resolveDir: path.join(app, 'src'), kind: args.kind }));
      },
    },
  ],
});
// Hugging Face leitet alles, was es für eine Binärdatei hält, auf einen anderen Server um, und Safari lädt Schriften von dort nicht.
// Deshalb steckt das WebAssembly gepackt in einer Textdatei und Schriften und Töne stecken im JavaScript.
const wasm = fs.readFileSync(path.join(path.dirname(fromSpace.resolve('onnxruntime-web/wasm')), 'ort-wasm-simd-threaded.wasm'));
fs.writeFileSync(path.join(engine, 'ort.txt'), gzipSync(wasm, { level: 9 }).toString('base64'));
fs.copyFileSync(path.join(here, 'tap.js'), path.join(engine, 'tap.js'));
const MIME = { ttf: 'font/ttf', wav: 'audio/wav', png: 'image/png' };
const scripts = path.join(dist, '_expo/static/js/web');
let embedded = 0;
for (const file of fs.readdirSync(scripts).filter((f) => f.endsWith('.js'))) {
  const at = path.join(scripts, file);
  const js = fs.readFileSync(at, 'utf8').replace(/"(\/assets\/[^"]+\.(ttf|wav|png))"/g, (_, url, type) => {
    // expo-symbols bringt neun Strichstärken mit, die App zeichnet immer mit der normalen.
    if (/MaterialSymbols_(?!400Regular)/.test(url)) return '""';
    embedded++;
    return `"data:${MIME[type]};base64,${fs.readFileSync(path.join(dist, url)).toString('base64')}"`;
  });
  // Arabisch als Text statt als \\uXXXX: fast halb so groß.
  fs.writeFileSync(at, esbuild.transformSync(js, { charset: 'utf8', minifyWhitespace: true, legalComments: 'inline' }).code);
}
for (const file of fs.readdirSync(scripts)) {
  // Ab 10 MB würde auch JavaScript umgeleitet.
  if (fs.statSync(path.join(scripts, file)).size > 9e6) throw new Error(`${file} ist zu groß`);
}
if (embedded < 5) throw new Error(`nur ${embedded} Dateien eingebettet`);
fs.rmSync(path.join(dist, 'assets'), { recursive: true });

// Als App auf den Home-Bildschirm
fs.copyFileSync(path.join(app, 'assets/icon.png'), path.join(dist, 'icon.png'));
fs.writeFileSync(
  path.join(dist, 'manifest.json'),
  JSON.stringify({
    name: 'Koran-App',
    short_name: 'Koran-App',
    lang: 'de',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#E6DAC0',
    theme_color: '#E6DAC0',
    icons: [{ src: '/icon.png', sizes: '1024x1024', type: 'image/png' }],
  }),
);
const git = (...args) => execFileSync('git', args, { cwd: app, encoding: 'utf8' }).trim();
const version = git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain', '--', '.') ? '+lokal' : '');
// Kommt beim Start eine Programmdatei nicht an (Funkloch), bliebe die Seite weiß: dann bis zu dreimal neu laden, danach Bescheid sagen.
const RETRY = `addEventListener('error',(e)=>{const s=e.target;if(!s||s.tagName!=='SCRIPT'||window.__neu)return;window.__neu=1;const n=+(sessionStorage.neu||0);if(n<3){sessionStorage.neu=n+1;setTimeout(()=>location.reload(),400*(n+1))}else{sessionStorage.neu=0;addEventListener('DOMContentLoaded',()=>{document.body.innerHTML='<p style="font:17px system-ui;text-align:center;margin:40vh 24px 0">Die App konnte nicht laden. Ist das Internet an?<br><br><button style="font:600 17px system-ui;padding:14px 28px;border:0;border-radius:14px;background:#24473a;color:#fff">Nochmal laden</button></p>';document.querySelector('button').onclick=()=>location.reload()})}},true);addEventListener('load',()=>{if(!window.__neu)sessionStorage.neu=0})`;
const index = path.join(dist, 'index.html');
let html = fs.readFileSync(index, 'utf8');
html = html
  .replace(/<html[^>]*>/, '<html lang="de">')
  .replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1">')
  .replace(
    '</head>',
    `<meta name="app-version" content="${version}"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><meta name="theme-color" content="#E6DAC0">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default"><meta name="apple-mobile-web-app-title" content="Koran-App">
<link rel="manifest" href="/manifest.json"><link rel="apple-touch-icon" href="/icon.png">
<style>html,body{background:#E6DAC0;overscroll-behavior:none;-webkit-touch-callout:none}body{-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}input{-webkit-user-select:text;user-select:text}</style>
<script>${RETRY}</script>
<script>if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))</script></head>`,
  );
if (!html.includes('viewport-fit=cover')) throw new Error('index.html sieht anders aus als erwartet');
// Der Browser führt nur aus, was hier gebaut wurde, und spricht nur mit diesen Adressen. Schmuggelt jemand etwas in die Seite, läuft es nicht.
// Die Liste der Adressen prüft auch tools/security/check.mjs. Der Rechenkern (Worker) lädt das Sprachmodell selbst von Hugging Face.
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
const CSP = {
  'default-src': "'none'",
  'script-src': `'self' 'wasm-unsafe-eval' ${inline.join(' ')}`,
  'worker-src': "'self' blob:",
  'style-src': "'self' 'unsafe-inline'",
  'font-src': "'self' data:",
  'img-src': "'self' data: blob:",
  'connect-src': "'self' data: blob: https://huggingface.co https://*.hf.co https://api.mp3quran.net https://api.qurancdn.com",
  'media-src': "'self' data: blob: https://cdn.mp3quran.net https://audio.qurancdn.com https://download.quranicaudio.com",
  'manifest-src': "'self'",
  'base-uri': "'none'",
  'form-action': "'none'",
};
html = html.replace(/<head>/, `<head><meta http-equiv="Content-Security-Policy" content="${Object.entries(CSP).map((x) => x.join(' ')).join('; ')}">`);
fs.writeFileSync(index, html);
// Einmal geöffnet, startet die App auch ohne Internet, und jede Adresse lässt sich neu laden.
fs.writeFileSync(
  path.join(dist, 'sw.js'),
  `const CACHE = 'app-${version}-${Date.now()}';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/engine/tap.js']))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('app-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch('/', { cache: 'no-cache' }).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); } return r; }).catch(() => caches.match('/')));
  } else if (/^\\/(_expo|engine)\\/|^\\/icon/.test(url.pathname)) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; })));
  }
});
`,
);
fs.copyFileSync(path.join(here, 'space-card.md'), path.join(dist, 'README.md'));
fs.copyFileSync(path.join(app, 'src/quran/data/TANZIL-LICENSE.txt'), path.join(dist, 'TANZIL-LICENSE.txt'));
console.log(`dist/ fertig, Stand ${version}`);

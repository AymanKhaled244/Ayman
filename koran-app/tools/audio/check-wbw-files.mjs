#!/usr/bin/env node
/**
 * Prüft auf dem CDN, wie die Wort-Audio-Dateien (audio.qurancdn.com/wbw/SSS_VVV_NNN.mp3)
 * wirklich nummeriert sind.
 *
 * Hintergrund: Die API von quran.com liefert für Verse mit Pausenzeichen (ۚ ۖ ۛ ۞ …) Adressen,
 * in denen jedes Zeichen eine eigene Nummer hat – auf dem CDN liegen aber (Stichproben)
 * fortlaufende Dateien 001…N, N = Wortzahl bei quran.com. Dieses Werkzeug prüft für jeden Vers
 * mit Pausenzeichen (und jeden Vers aus der Ausnahmeliste), dass Datei N existiert und N+1 nicht.
 *
 *   NODE_USE_ENV_PROXY=1 node tools/audio/check-wbw-files.mjs [--cache datei.json] [--all]
 *     --all   alle 6236 Verse prüfen (sonst nur die mit Pausenzeichen/Ausnahmen)
 *
 * Gibt Abweichungen aus; Exit-Code 1, wenn es welche gibt. Schreibt nichts ins Repo.
 */
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const quran = JSON.parse(await readFile(join(ROOT, 'src', 'quran', 'data', 'quran-uthmani.json'), 'utf8'));
const exceptions = JSON.parse(await readFile(join(ROOT, 'src', 'audio', 'data', 'wordMapExceptions.json'), 'utf8')).verses;

const args = process.argv.slice(2);
const cacheFile = args.includes('--cache') ? args[args.indexOf('--cache') + 1] : null;
const all = args.includes('--all');
const CONCURRENCY = 6;

const LETTER =
  /[A-Za-z0-9\u0621-\u063A\u0641-\u064A\u0660-\u0669\u066E\u066F\u0671-\u06D3\u06D5\u06EE-\u06FC\u06FF\u0750-\u077F\u08A0-\u08C9]/;

const cache = cacheFile && existsSync(cacheFile) ? JSON.parse(await readFile(cacheFile, 'utf8')) : {};

const pad = (n) => String(n).padStart(3, '0');
const url = (s, v, n) => `https://audio.qurancdn.com/wbw/${pad(s)}_${pad(v)}_${pad(n)}.mp3`;

async function exists(u) {
  if (u in cache) return cache[u];
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(u, { method: 'HEAD' });
      if (res.status === 200 || res.status === 404 || res.status === 403) {
        cache[u] = res.status === 200;
        return cache[u];
      }
      throw new Error(`HTTP ${res.status}`);
    } catch (error) {
      if (attempt >= 3) throw new Error(`${u}: ${error.message}`);
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
}

const jobs = [];
for (let s = 1; s <= 114; s++) {
  quran[s - 1].forEach((text, i) => {
    const v = i + 1;
    const tokens = text.split(' ');
    const words = tokens.filter((t) => LETTER.test(t)).length;
    const marks = tokens.length - words;
    const ex = exceptions[`${s}:${v}`];
    if (!all && marks === 0 && !ex) return;
    jobs.push({ s, v, n: ex ? ex.source : words, marks });
  });
}

const problems = [];
let done = 0;
async function worker() {
  while (jobs.length) {
    const job = jobs.shift();
    const [last, after] = await Promise.all([exists(url(job.s, job.v, job.n)), exists(url(job.s, job.v, job.n + 1))]);
    if (!last || after) problems.push({ verse: `${job.s}:${job.v}`, words: job.n, marks: job.marks, lastExists: last, nextExists: after });
    done++;
    if (done % 100 === 0) process.stdout.write(`\r${done} Verse geprüft`);
  }
}
const total = jobs.length;
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
process.stdout.write(`\r${done}/${total} Verse geprüft\n`);
if (cacheFile) await writeFile(cacheFile, JSON.stringify(cache));

console.log(`Abweichungen von „Datei N existiert, N+1 nicht“: ${problems.length}`);
for (const p of problems) console.log(JSON.stringify(p));
process.exit(problems.length ? 1 : 0);

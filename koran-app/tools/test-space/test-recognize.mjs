#!/usr/bin/env node
/**
 * Schickt eine Audiodatei an die Testseite und gibt das Ergebnis aus (für Entwickler).
 *
 *   node test-recognize.mjs <datei> <sure> <vers> [turbo|small] [basis-url]
 *   z. B. node test-recognize.mjs aufnahme.m4a 1 1 turbo http://127.0.0.1:7860
 *
 * Für den privaten Space: HF_TOKEN setzen (wird als "Authorization: Bearer" mitgeschickt).
 */
import fs from 'node:fs';

const [file, surah, verse, model = 'turbo', base = 'http://127.0.0.1:7860'] = process.argv.slice(2);
if (!file || !surah || !verse) {
  console.error('Aufruf: node test-recognize.mjs <datei> <sure> <vers> [turbo|small] [basis-url]');
  process.exit(1);
}
const headers = process.env.HF_TOKEN ? { Authorization: `Bearer ${process.env.HF_TOKEN}` } : {};
const type = /\.(m4a|mp4)$/i.test(file) ? 'audio/mp4' : /\.webm$/i.test(file) ? 'audio/webm' : 'audio/wav';
const t0 = Date.now();
const res = await fetch(`${base}/api/recognize?model=${model}&surah=${surah}&verse=${verse}`, {
  method: 'POST',
  headers: { ...headers, 'Content-Type': type },
  body: fs.readFileSync(file),
});
if (!res.ok) {
  console.error('Fehler', res.status, await res.text());
  process.exit(1);
}
const { id } = await res.json();
let job;
for (;;) {
  await new Promise((r) => setTimeout(r, 1000));
  job = await (await fetch(`${base}/api/job?id=${id}`, { headers })).json();
  if (job.state === 'done' || job.state === 'error') break;
}
const roundTrip = (Date.now() - t0) / 1000;
console.log(JSON.stringify({ ...job, roundTrip }, null, 2));

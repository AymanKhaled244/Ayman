#!/usr/bin/env node
/* global Buffer */
/**
 * Buchstaben-Wahrscheinlichkeiten für viele Clips, mit derselben Kette wie App und Testseite.
 *
 *   node infer.mjs <ordner> <model_int8.onnx> [teil] [von]
 *
 * Liest <ordner>/manifest.json und <ordner>/chunks/<id>_<nn>.wav (oder clips/<id>.wav),
 * schreibt <ordner>/lp/<name>.f32 ([Rahmen][63]). Fertiges wird übersprungen.
 */
import fs from 'node:fs';
import path from 'node:path';

import { L, loadLetters, readWav } from './letters.mjs';

const [dir, model, part = '0', of = '1'] = process.argv.slice(2);
const letters = await loadLetters(model);
const usable = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).filter((m) => (m.label ?? 'correct') === 'correct').map((m) => m.id));
const source = path.join(dir, fs.existsSync(path.join(dir, 'chunks')) ? 'chunks' : 'clips');
const files = fs.readdirSync(source).filter((f) => f.endsWith('.wav') && (usable.has(f.slice(0, -4)) || usable.has(f.replace(/_\d+\.wav$/, '')))).sort();
fs.mkdirSync(path.join(dir, 'lp'), { recursive: true });
for (const [i, f] of files.entries()) {
  const out = path.join(dir, 'lp', f.replace(/wav$/, 'f32'));
  if (i % Number(of) !== Number(part) || fs.existsSync(out)) continue;
  const { logProbs } = await letters(L.cutSilence(readWav(path.join(source, f))));
  fs.writeFileSync(`${out}.tmp`, Buffer.from(logProbs.buffer));
  fs.renameSync(`${out}.tmp`, out);
}

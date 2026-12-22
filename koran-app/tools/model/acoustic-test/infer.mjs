#!/usr/bin/env node
/* global Buffer */
/**
 * Buchstaben-Wahrscheinlichkeiten mit derselben Kette wie die Testseite: cutSilence → melFeatures →
 * ONNX Runtime (WebAssembly). Mit dem Rechenkern des Servers kämen leicht andere Werte heraus.
 *
 *   node infer.mjs <ordner> <model_int8.onnx> [teil] [von]
 *
 * Liest <ordner>/manifest.json und <ordner>/chunks/<id>_<nn>.wav (oder clips/<id>.wav),
 * schreibt <ordner>/lp/<name>.f32 ([Rahmen][63]). Fertiges wird übersprungen.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(new URL('../../test-space/package.json', import.meta.url));
const ort = require('onnxruntime-web/wasm');
const L = require('./dist/app/logic.cjs');

const [dir, model, part = '0', of = '1'] = process.argv.slice(2);
ort.env.wasm.numThreads = 1;
const session = await ort.InferenceSession.create(new Uint8Array(fs.readFileSync(model)));
const usable = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).filter((m) => (m.label ?? 'correct') === 'correct').map((m) => m.id));
const source = path.join(dir, fs.existsSync(path.join(dir, 'chunks')) ? 'chunks' : 'clips');
const files = fs.readdirSync(source).filter((f) => f.endsWith('.wav') && (usable.has(f.slice(0, -4)) || usable.has(f.replace(/_\d+\.wav$/, '')))).sort();
fs.mkdirSync(path.join(dir, 'lp'), { recursive: true });
for (const [i, f] of files.entries()) {
  const out = path.join(dir, 'lp', f.replace(/wav$/, 'f32'));
  if (i % Number(of) !== Number(part) || fs.existsSync(out)) continue;
  const b = fs.readFileSync(path.join(source, f));
  const at = b.indexOf('data') + 8;
  const pcm = new Int16Array(b.buffer.slice(b.byteOffset + at, b.byteOffset + at + ((b.length - at) & ~1)));
  const mel = L.melFeatures(L.cutSilence(pcm));
  const r = await session.run({
    features: new ort.Tensor('float32', mel.data, [1, 80, mel.frames]),
    lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(mel.length)), [1]),
  });
  const [lp, len] = session.outputNames.map((n) => r[n]);
  const data = Float32Array.from(lp.data.subarray(0, Number(len.data[0]) * L.CTC_VOCAB_SIZE));
  fs.writeFileSync(`${out}.tmp`, Buffer.from(data.buffer));
  fs.renameSync(`${out}.tmp`, out);
}

/* global Buffer, process, console */
// Macht aus einer Aufnahme einen automatischen Test (ohne Ton, nur Buchstaben-Wahrscheinlichkeiten):
//   node record-fixture.mjs <aufnahme.wav, 16 kHz mono 16 bit> <model_int8.onnx> <sure> <vers> <ziel.json>
// Vorher ../../test-space/build.mjs ausführen. Die Aufnahme selbst kommt NIE ins Repo (es ist öffentlich).
// Zeigt auch das Ergebnis und den erkannten Text; <ziel.json> = "-" schreibt nichts.
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../test-space/package.json', import.meta.url));
const ort = require('onnxruntime-web/wasm');
const L = require('./dist/app/logic.cjs');
const [, , wavFile, modelFile, surah, verse, target] = process.argv;

const wav = fs.readFileSync(wavFile);
const data = wav.indexOf('data') + 8;
const pcm = new Int16Array(wav.buffer.slice(wav.byteOffset + data, wav.byteOffset + data + ((wav.length - data) & ~1)));
ort.env.wasm.numThreads = 1;
const session = await ort.InferenceSession.create(new Uint8Array(fs.readFileSync(modelFile)));

const base64 = (bytes) => Buffer.from(bytes).toString('base64');
async function hear(samples) {
  const mel = L.melFeatures(L.cutSilence(samples));
  if (mel.length < 20) return new Uint8Array(0);
  const out = await session.run({
    features: new ort.Tensor('float32', mel.data, [1, 80, mel.frames]),
    lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(mel.length)), [1]),
  });
  const [logProbs, lengths] = session.outputNames.map((n) => out[n]);
  return L.encodeFrames(Float32Array.from(logProbs.data.subarray(0, Number(lengths.data[0]) * L.CTC_VOCAB_SIZE)));
}
// Mit den gerundeten Werten weiterrechnen, damit der Test exakt dieselben Ausschnitte anfordert.
const frames = (bytes) => { const p = L.decodeFrames(bytes); return L.foldPosteriors(p, p.length / L.CTC_VOCAB_SIZE); };
function text(bytes) {
  const p = L.decodeFrames(bytes);
  let out = '';
  for (let t = 0, previous = -1; t < p.length / L.CTC_VOCAB_SIZE; t++) {
    let best = 0;
    for (let v = 1; v < L.CTC_VOCAB_SIZE; v++) if (p[t * L.CTC_VOCAB_SIZE + v] > p[t * L.CTC_VOCAB_SIZE + best]) best = v;
    if (best !== previous && best !== L.CTC_BLANK) out += L.CTC_CHARS[best];
    previous = best;
  }
  return out.trim();
}

const parts = [];
const cuts = [];
for (const [start, end] of L.planChunks(pcm)) {
  const heard = await hear(pcm.slice(start, end));
  const cut = L.cutSilence(pcm.slice(start, end));
  parts.push({ samples: cut.length, heard });
  cuts.push(cut);
  console.log(`${(start / 16000).toFixed(1)}–${(end / 16000).toFixed(1)} s`, text(heard));
}
const whole = new Int16Array(cuts.reduce((n, c) => n + c.length, 0));
cuts.reduce((at, c) => (whole.set(c, at), at + c.length), 0);

const verses = [];
for (const w of L.getRefWords(Number(surah), 1, Infinity)) (verses[w.verse - 1] ??= []).push(w.display);
const heardParts = parts.map((p) => ({ audio: frames(p.heard), samples: p.samples }));
const onsets = heardParts.reduce((n, p) => n + p.audio.onsets.reduce((a, b) => a + b, 0), 0);
const toVerse = L.pickVerseWindowByLetters(verses, Number(verse), onsets);
const looks = {};
const result = await L.alignStrict(L.getRefWords(Number(surah), Number(verse), toVerse), heardParts, async (from, to) => {
  const heard = await hear(whole.slice(from, to));
  looks[`${from}-${to}`] = base64(heard);
  return frames(heard);
});
const summary = L.summarizeResult(result);
console.log(`${summary.correct} von ${summary.recited} richtig, ${Object.keys(looks).length} Ausschnitte nochmal angehört`);
for (const m of summary.mistakes) console.log(`Vers ${m.verse}`, m.kind, m.kind === 'verse' ? '' : m.expected, m.heard ? `gehört ${m.heard}` : '');
for (const u of summary.unsure) console.log(`Vers ${u.verse} nicht sicher erkannt`, u.expected);
if (target !== '-') {
  fs.writeFileSync(target, JSON.stringify({ surah: Number(surah), from: Number(verse), to: toVerse, parts: parts.map((p) => ({ samples: p.samples, heard: base64(p.heard) })), looks }) + '\n');
}

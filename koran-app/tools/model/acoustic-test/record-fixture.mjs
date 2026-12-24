/* global Buffer */
// Macht aus einer Aufnahme einen automatischen Test (ohne Ton, nur Buchstaben-Wahrscheinlichkeiten):
//   node record-fixture.mjs <aufnahme.wav, 16 kHz mono 16 bit> <model_int8.onnx> <sure> <vers> <ziel.json>
// Vorher ../../test-space/build.mjs ausführen. Die Aufnahme selbst kommt NIE ins Repo (es ist öffentlich).
// Zeigt auch das Ergebnis; <ziel.json> = "-" schreibt nichts.
import fs from 'node:fs';

import { L, loadLetters, readWav } from './letters.mjs';

const [wavFile, modelFile, surah, verse, target] = process.argv.slice(2);
const pcm = readWav(wavFile);
const model = await loadLetters(modelFile);

// Mit den gerundeten Werten weiterrechnen, damit der Test exakt dieselben Ausschnitte anfordert.
// Reihenfolge der Anfragen: je Stück erst das ganze Stück, dann seine unklaren Stellen; Lücken; am Ende die Ausschnitte.
const parts = [];
const gaps = {};
const looks = {};
const pcms = [];
const chains = []; // Ketten aus einzelnen Wörtern (soundLook.ts), der Reihe nach
const levels = []; // Lautstärke je Rahmen und Stück (255 = lauteste Stelle), damit der Test dieselben Pausen findet
let pieces = 0;
let looking = false;
let wanted = ''; // Bereich des Ausschnitts, bevor `cutSilence` am Rand etwas wegnimmt
const letters = async (samples) => {
  const { logProbs, frames } = await model(samples);
  const bytes = frames ? L.encodeFrames(logProbs) : new Uint8Array(0);
  const heard = Buffer.from(bytes).toString('base64');
  if (looking && !wanted) chains.push({ samples: samples.length, heard });
  else if (looking) looks[wanted] = heard;
  else if (parts.length < pieces) {
    parts.push({ samples: samples.length, heard });
    pcms.push({ samples, frames });
  } else {
    const part = pcms.findIndex((p) => p.samples.buffer === samples.buffer);
    const from = pcms.slice(0, part).reduce((n, p) => n + p.samples.length, 0) + (samples.byteOffset - pcms[part].samples.byteOffset) / 2;
    gaps[`${from}-${from + samples.length}`] = heard;
  }
  return { frames, logProbs: L.decodeFrames(bytes) };
};
const outcome = await L.recognizeRecitation({
  samples: pcm,
  surah: Number(surah),
  startVerse: Number(verse),
  letters,
  onProgress: (p) => {
    if (p.step === 'listen') pieces = parts.length + 1;
    else {
      looking = true;
      wanted = p.from === undefined ? '' : `${p.from}-${p.to}`;
    }
  },
});
if (outcome.kind !== 'result') throw new Error(JSON.stringify(outcome));
const { result, toVerse } = outcome;
// Lautstärke wie in soundLook.ts gemessen: über alle Stücke zusammen.
const all = new Int16Array(pcms.reduce((n, p) => n + p.samples.length, 0));
const frameAt = pcms.flatMap(({ samples, frames }, i) => {
  const start = pcms.slice(0, i).reduce((n, p) => n + p.samples.length, 0);
  all.set(samples, start);
  return Array.from({ length: frames }, (_, t) => start + Math.min(samples.length, t * L.SAMPLES_PER_FRAME));
});
const loudness = L.frameLevels(all, frameAt.length, (t) => frameAt[t] ?? all.length);
for (let i = 0, at = 0; i < pcms.length; at += pcms[i++].frames) {
  levels.push(Buffer.from(loudness.subarray(at, at + pcms[i].frames).map((x) => Math.round(x * 255))).toString('base64'));
}
const summary = L.summarizeResult(result);
console.log(`${summary.correct} von ${summary.recited} richtig, ${Object.keys(looks).length} Ausschnitte und ${chains.length} Wort-Ketten nochmal angehört`);
for (const m of summary.mistakes) console.log(`Vers ${m.verse}`, m.kind, m.kind === 'verse' ? '' : m.expected, m.heard ? `gehört ${m.heard}` : '');
for (const u of summary.unsure) console.log(`Vers ${u.verse} nicht sicher erkannt`, u.expected);
if (target !== '-') {
  fs.writeFileSync(target, JSON.stringify({ surah: Number(surah), from: Number(verse), to: toVerse, parts, gaps, looks, chains, levels }) + '\n');
}

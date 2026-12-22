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
// Reihenfolge der Anfragen: je Stück erst das ganze Stück, dann seine Lücken; am Ende die Ausschnitte.
const parts = [];
const gaps = {};
const looks = {};
let pieces = 0;
let looking = false;
let wanted = ''; // Bereich des Ausschnitts, bevor `cutSilence` am Rand etwas wegnimmt
let before = 0; // Samples der Stücke vor dem aktuellen
let part = null; // Ton des aktuellen Stücks
const letters = async (samples) => {
  const { logProbs, frames } = await model(samples);
  const bytes = frames ? L.encodeFrames(logProbs) : new Uint8Array(0);
  const heard = Buffer.from(bytes).toString('base64');
  if (looking) looks[wanted] = heard;
  else if (parts.length < pieces) {
    if (part) before += part.length;
    part = samples;
    parts.push({ samples: samples.length, heard });
  } else {
    const from = before + (samples.byteOffset - part.byteOffset) / 2;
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
      wanted = `${p.from}-${p.to}`;
    }
  },
});
if (outcome.kind !== 'result') throw new Error(JSON.stringify(outcome));
const { result, toVerse } = outcome;
const summary = L.summarizeResult(result);
console.log(`${summary.correct} von ${summary.recited} richtig, ${Object.keys(looks).length} Ausschnitte nochmal angehört`);
for (const m of summary.mistakes) console.log(`Vers ${m.verse}`, m.kind, m.kind === 'verse' ? '' : m.expected, m.heard ? `gehört ${m.heard}` : '');
for (const u of summary.unsure) console.log(`Vers ${u.verse} nicht sicher erkannt`, u.expected);
if (target !== '-') {
  fs.writeFileSync(target, JSON.stringify({ surah: Number(surah), from: Number(verse), to: toVerse, parts, gaps, looks }) + '\n');
}

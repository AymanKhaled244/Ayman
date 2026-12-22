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
let stored = '';
const letters = async (samples) => {
  const { logProbs, frames } = await model(samples);
  const bytes = frames ? L.encodeFrames(logProbs) : new Uint8Array(0);
  stored = Buffer.from(bytes).toString('base64');
  return { frames, logProbs: L.decodeFrames(bytes) };
};

const parts = [];
for (const [start, end] of L.planChunks(pcm)) {
  const part = await L.hear(letters, pcm.subarray(start, end));
  parts.push({ ...part, heard: stored });
}
const whole = new Int16Array(parts.flatMap((p) => Array.from(p.pcm)));

const onsets = parts.reduce((n, p) => n + p.audio.onsets.reduce((a, b) => a + b, 0), 0);
const toVerse = L.pickVerseWindowByLetters(L.getVerses(Number(surah)).map((v) => [v]), Number(verse), onsets);
const looks = {};
const result = await L.alignStrict(L.getRefWords(Number(surah), Number(verse), toVerse), parts, async (from, to) => {
  const { audio } = await L.hear(letters, whole.subarray(from, to));
  looks[`${from}-${to}`] = stored;
  return audio;
});
const summary = L.summarizeResult(result);
console.log(`${summary.correct} von ${summary.recited} richtig, ${Object.keys(looks).length} Ausschnitte nochmal angehört`);
for (const m of summary.mistakes) console.log(`Vers ${m.verse}`, m.kind, m.kind === 'verse' ? '' : m.expected, m.heard ? `gehört ${m.heard}` : '');
for (const u of summary.unsure) console.log(`Vers ${u.verse} nicht sicher erkannt`, u.expected);
if (target !== '-') {
  fs.writeFileSync(target, JSON.stringify({ surah: Number(surah), from: Number(verse), to: toVerse, parts: parts.map((p) => ({ samples: p.samples, heard: p.heard })), looks }) + '\n');
}

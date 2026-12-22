/** Buchstaben-Modell in Node, gerechnet wie auf der Testseite (ONNX Runtime als WebAssembly, 1 Thread). */
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../test-space/package.json', import.meta.url));
const ort = require('onnxruntime-web/wasm');
/** App-Code, gebündelt von ../../test-space/build.mjs */
export const L = require('./dist/app/logic.cjs');

/** WAV, 16 kHz mono 16 bit → Samples */
export function readWav(file) {
  const wav = fs.readFileSync(file);
  const at = wav.indexOf('data') + 8;
  return new Int16Array(wav.buffer.slice(wav.byteOffset + at, wav.byteOffset + at + ((wav.length - at) & ~1)));
}

/** Liefert `letters(pcm)` wie modules/quran-ear: Ton ohne Stille → [frames * 63] log-Wahrscheinlichkeiten. */
export async function loadLetters(modelFile) {
  ort.env.wasm.numThreads = 1;
  const session = await ort.InferenceSession.create(new Uint8Array(fs.readFileSync(modelFile)));
  return async (pcm) => {
    const mel = L.melFeatures(pcm);
    if (mel.length < 20) return { frames: 0, logProbs: new Float32Array(0) };
    const out = await session.run({
      features: new ort.Tensor('float32', mel.data, [1, 80, mel.frames]),
      lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(mel.length)), [1]),
    });
    const [logProbs, lengths] = session.outputNames.map((n) => out[n]);
    const frames = Number(lengths.data[0]);
    return { frames, logProbs: Float32Array.from(logProbs.data.subarray(0, frames * L.CTC_VOCAB_SIZE)) };
  };
}

/* Web Worker: Buchstaben-Modell (FastConformer-CTC) und zwei Aussprache-Modelle mit ONNX Runtime (WebAssembly).
 * Mehrere Kerne gehen nur, wenn die Seite „cross-origin isolated“ ist (custom_headers in space-card.md).
 * build.mjs bündelt die Datei und bettet sie samt WebAssembly in index.html ein.
 * Liefert je 40 ms Ton die Log-Wahrscheinlichkeit jedes Buchstabens. Die Aufnahme verlässt das Gerät nicht. */
import * as ort from 'onnxruntime-web/wasm';

import { createEars } from '@/recitation/acoustic/earModels';
import { MEL_BANDS, melFeatures } from '@/recitation/acoustic/features';

import { modelBytes } from './model-bytes.js';

const post = (msg, transfer) => self.postMessage(msg, transfer || []);
/** letters, tilawa, tajweed → InferenceSession */
let sessions = null;

/** So lange dürfen die Hilfs-Worker zum Starten brauchen. Ohne Grenze hinge die Seite, wenn einer nie antwortet. */
const THREADS_TIMEOUT_MS = 15000;

async function load({ models, wasmBinary, threads, bytes }) {
  ort.env.wasm.numThreads = threads;
  ort.env.wasm.wasmBinary = wasmBinary;
  if (threads > 1) ort.env.wasm.initTimeout = THREADS_TIMEOUT_MS;
  if (!bytes) {
    bytes = {};
    let before = 0;
    for (const model of models) {
      const start = before;
      const report = (m) => post({ ...m, loaded: start + m.loaded });
      bytes[model.name] = await modelBytes(model, models.map((m) => m.url), report);
      before += model.size;
    }
  }
  post({ type: 'progress', phase: 'init' });
  try {
    const opened = {};
    // Einzeln und danach freigeben: Alle Dateien und alle Modelle zugleich wären zu viel Speicher.
    for (const { name } of models) opened[name] = await ort.InferenceSession.create(bytes[name], { executionProviders: ['wasm'] });
    sessions = opened;
  } catch (e) {
    if (threads === 1) throw e;
    // Die Seite startet mit einem Kern neu und bekommt das Modell zurück, damit nichts doppelt geladen wird.
    post({ type: 'threads-failed', bytes }, Object.values(bytes).map((b) => b.buffer));
    return;
  }
  post({ type: 'ready', threads: ort.env.wasm.numThreads });
}

/** Wie `letters` in modules/quran-ear: Die Stille ist schon gekürzt. */
async function letters({ id, pcm }) {
  const mel = melFeatures(pcm);
  // Zu kurz für ein Wort (nur Stille oder ein Knacken).
  if (mel.length < 20) {
    post({ type: 'result', id, frames: 0, logProbs: new Float32Array(0) });
    return;
  }
  const session = sessions.letters;
  const out = await session.run({
    features: new ort.Tensor('float32', mel.data, [1, MEL_BANDS, mel.frames]),
    lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(mel.length)), [1]),
  });
  const [logProbs, lengths] = session.outputNames.map((n) => out[n]);
  const frames = Number(lengths.data[0]);
  const data = Float32Array.from(logProbs.data.subarray(0, frames * logProbs.dims[2]));
  post({ type: 'result', id, frames, logProbs: data }, [data.buffer]);
}

const unpack = (t) => ({ frames: t.dims[1], classes: t.dims[2], logProbs: t.data });
const ears = createEars({
  tilawa: async ({ data, frames }) => unpack((await sessions.tilawa.run({ fbank_all: new ort.Tensor('float32', data, [frames, MEL_BANDS]) })).log_probs),
  tajweed: async ({ data, frames }) => {
    const feeds = { mel: new ort.Tensor('float32', data, [1, MEL_BANDS, frames]), riwaya: new ort.Tensor('int64', BigInt64Array.of(0n), [1]) };
    return unpack((await sessions.tajweed.run(feeds, ['logprobs'])).logprobs);
  },
});

/** Ein Aussprache-Modell hört die ganze Aufnahme (Stille schon gekürzt). */
async function ear({ id, name, pcm }) {
  const heard = await ears[name](pcm);
  const logProbs = Float32Array.from(heard.logProbs);
  post({ type: 'result', id, ...heard, logProbs }, [logProbs.buffer]);
}

// ONNX Runtime startet seine Hilfs-Worker mit DIESER Datei. Dort gehört onmessage der Runtime.
if (!self.name.startsWith('em-pthread')) self.onmessage = async ({ data: msg }) => {
  try {
    if (msg.type === 'load') await load(msg);
    else if (msg.type === 'letters') await letters(msg);
    else if (msg.type === 'ear') await ear(msg);
  } catch (e) {
    post({ type: 'error', id: msg.id, message: e && e.message ? e.message : String(e) });
  }
};

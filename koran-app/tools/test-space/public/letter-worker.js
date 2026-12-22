/* Web Worker: Buchstaben-Modell (FastConformer-CTC) mit ONNX Runtime (WebAssembly, 1 Thread).
 * build.mjs bündelt die Datei und bettet sie samt WebAssembly in index.html ein.
 * Liefert je 40 ms Ton die Log-Wahrscheinlichkeit jedes Buchstabens. Die Aufnahme verlässt das Gerät nicht. */
import * as ort from 'onnxruntime-web/wasm';

import { MEL_BANDS, melFeatures } from '@/recitation/acoustic/features';
import { cutSilence } from '@/recitation/acoustic/silence';

import { modelBlob } from './model-blob.js';

const post = (msg, transfer) => self.postMessage(msg, transfer || []);
let session = null;

async function load({ model, wasmBinary }) {
  const t0 = Date.now();
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = wasmBinary;
  const { blob, cached } = await modelBlob(model, post);
  post({ type: 'progress', phase: 'init' });
  session = await ort.InferenceSession.create(new Uint8Array(await blob.arrayBuffer()), { executionProviders: ['wasm'] });
  post({ type: 'ready', model: model.id, seconds: (Date.now() - t0) / 1000, cached, info: `onnxruntime-web ${ort.env.versions.web}` });
}

async function letters({ id, pcm }) {
  const t0 = Date.now();
  const mel = melFeatures(cutSilence(pcm));
  // Zu kurz für ein Wort (nur Stille oder ein Knacken).
  if (mel.length < 20) {
    post({ type: 'result', id, frames: 0, logProbs: new Float32Array(0), seconds: 0 });
    return;
  }
  const out = await session.run({
    features: new ort.Tensor('float32', mel.data, [1, MEL_BANDS, mel.frames]),
    lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(mel.length)), [1]),
  });
  const [logProbs, lengths] = session.outputNames.map((n) => out[n]);
  const frames = Number(lengths.data[0]);
  const data = Float32Array.from(logProbs.data.subarray(0, frames * logProbs.dims[2]));
  post({ type: 'result', id, frames, logProbs: data, seconds: (Date.now() - t0) / 1000 }, [data.buffer]);
}

self.onmessage = async ({ data: msg }) => {
  try {
    if (msg.type === 'load') await load(msg);
    else if (msg.type === 'letters') await letters(msg);
  } catch (e) {
    post({ type: 'error', id: msg.id, message: e && e.message ? e.message : String(e) });
  }
};

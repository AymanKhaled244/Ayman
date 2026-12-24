/**
 * Platzsparendes Format für Test-Aufnahmen: je 40-ms-Rahmen nur die wahrscheinlichen Zeichen.
 * Enthält keinen Ton, daraus lässt sich keine Stimme herstellen. Nur für Tests und
 * tools/model/acoustic-test/record-fixture.mjs.
 *
 * Aufbau je Rahmen: Anzahl, dann je Eintrag Zeichen-Index und −log(p) in Schritten von 0,055.
 */
import { CTC_VOCAB_SIZE } from './vocab';

const STEP = 0.055;
/** Unwahrscheinlicheres (p unter etwa einem Millionstel) wird weggelassen und beim Lesen auf `OMITTED` gesetzt. */
const FLOOR = 14;
const OMITTED = 20;

export function encodeFrames(logProbs: Float32Array): Uint8Array {
  const out: number[] = [];
  for (let row = 0; row < logProbs.length; row += CTC_VOCAB_SIZE) {
    const count = out.push(0) - 1;
    for (let v = 0; v < CTC_VOCAB_SIZE; v++) {
      const cost = -logProbs[row + v];
      if (cost >= FLOOR) continue;
      out.push(v, Math.max(0, Math.round(cost / STEP)));
      out[count]++;
    }
  }
  return Uint8Array.from(out);
}

export function decodeFrames(bytes: Uint8Array): Float32Array {
  const rows: Float32Array[] = [];
  for (let at = 0; at < bytes.length; ) {
    const row = new Float32Array(CTC_VOCAB_SIZE).fill(-OMITTED);
    const count = bytes[at++];
    for (let k = 0; k < count; k++, at += 2) row[bytes[at]] = -bytes[at + 1] * STEP;
    rows.push(row);
  }
  const out = new Float32Array(rows.length * CTC_VOCAB_SIZE);
  rows.forEach((row, t) => out.set(row, t * CTC_VOCAB_SIZE));
  return out;
}

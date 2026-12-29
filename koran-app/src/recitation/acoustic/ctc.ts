/** CTC-Rechnung für beliebige Laut-Modelle: Wie gut passt eine Lautfolge zum Ton, und wo steht welcher Laut? */
export interface Heard {
  frames: number;
  classes: number;
  /** log-Wahrscheinlichkeiten [frames * classes] */
  logProbs: Float32Array;
}

/** Was ein Aussprache-Modell gehört hat; Rahmen t beginnt bei startMs + t * frameMs. */
export interface EarHeard extends Heard {
  frameMs: number;
  startMs: number;
}

/** Ein einzelner Aussetzer soll nicht alles entscheiden. */
const FLOOR = -11.5;
const NEVER = -1e30;
/** Vor dem ersten und nach dem letzten Laut darf anderes zu hören sein, kostet aber etwas. */
const OUTSIDE = -0.7;

const add = (a: number, b: number): number => {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return lo - hi < -40 ? hi : hi + Math.log1p(Math.exp(lo - hi));
};

/** log P(Laute | Rahmen from..to), Summe über alle Zeitverläufe. `blank` = Leerlauf-Klasse. */
export function sequenceLog({ classes, logProbs }: Heard, from: number, to: number, sounds: readonly number[], blank: number): number {
  const states = 2 * sounds.length + 1;
  if (to - from < sounds.length || to <= from) return NEVER;
  let cur = new Float64Array(states).fill(NEVER);
  let next = new Float64Array(states);
  const emit = (t: number, s: number): number => Math.max(FLOOR, logProbs[t * classes + (s % 2 === 1 ? sounds[s >> 1] : blank)]);
  cur[0] = emit(from, 0);
  if (states > 1) cur[1] = emit(from, 1);
  for (let t = from + 1; t < to; t++) {
    for (let s = 0; s < states; s++) {
      let v = cur[s];
      if (s > 0) v = add(v, cur[s - 1]);
      if (s > 2 && s % 2 === 1 && sounds[s >> 1] !== sounds[(s >> 1) - 1]) v = add(v, cur[s - 2]);
      next[s] = v + emit(t, s);
    }
    [cur, next] = [next, cur];
  }
  return states > 1 ? add(cur[states - 1], cur[states - 2]) : cur[states - 1];
}

/** Bester Zeitverlauf der Laute in [from, to): Rahmen je Laut, sonst `null`. */
export function placeSounds({ classes, logProbs }: Heard, from: number, to: number, sounds: readonly number[], blank: number): { from: number; to: number }[] | null {
  const n = sounds.length;
  const frames = to - from;
  if (n === 0 || frames < n) return null;
  const states = 2 * n + 1;
  let cur = new Float64Array(states).fill(NEVER);
  let next = new Float64Array(states);
  const back = new Uint8Array(frames * states);
  for (let t = 0; t < frames; t++) {
    const row = (from + t) * classes;
    let loudest = NEVER;
    for (let c = 0; c < classes; c++) loudest = Math.max(loudest, logProbs[row + c]);
    const outside = Math.max(FLOOR, loudest) + OUTSIDE;
    for (let s = 0; s < states; s++) {
      const emit = s === 0 || s === states - 1 ? outside : Math.max(FLOOR, logProbs[row + (s % 2 === 1 ? sounds[s >> 1] : blank)]);
      if (t === 0) {
        next[s] = s < 2 ? emit : NEVER;
        continue;
      }
      let best = cur[s];
      let step = 0;
      if (s > 0 && cur[s - 1] > best) {
        best = cur[s - 1];
        step = 1;
      }
      if (s > 2 && s % 2 === 1 && sounds[s >> 1] !== sounds[(s >> 1) - 1] && cur[s - 2] > best) {
        best = cur[s - 2];
        step = 2;
      }
      next[s] = best + emit;
      back[t * states + s] = step;
    }
    [cur, next] = [next, cur];
  }
  let s = cur[states - 1] > cur[states - 2] ? states - 1 : states - 2;
  if (cur[s] < NEVER / 2) return null;
  const out = sounds.map(() => ({ from: -1, to: -1 }));
  for (let t = frames - 1; t >= 0; t--) {
    if (s % 2 === 1) {
      const place = out[s >> 1];
      if (place.to < 0) place.to = from + t + 1;
      place.from = from + t;
    }
    s -= back[t * states + s];
  }
  return out.every((p) => p.from >= 0) ? out : null;
}

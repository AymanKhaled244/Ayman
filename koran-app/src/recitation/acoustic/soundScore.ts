/**
 * Vergleicht direkt am Ton, ob ein Wort wie im Koran klingt oder mit einem anderen Laut (al-haqqu statt al-haqqa,
 * kul statt qul). Nicht die Mitschrift zählt, sondern um wie viel besser die ganze Zeichenfolge mit dem anderen
 * Laut zum Ton passt (CTC-Summe über alle Zeitverläufe). So zählt auch ein Laut, den das Modell nur halb hört.
 */
import { CTC_BLANK, CTC_CHARS, CTC_VOCAB_SIZE } from './vocab';

const OUTPUT_OF = new Map(CTC_CHARS.map((c, i) => [c, i]));
const TATWEEL = OUTPUT_OF.get('\u0640') as number;
const DAGGER_ALIF = '\u0670';
const LETTER = /[\u0621-\u063a\u0641-\u064a\u0671]/;
/** Nach diesen Buchstaben schreibt das Modell vor dem kleinen Alif keinen Verbindungsstrich. */
const NOT_JOINING = /[\u0621-\u0625\u0627\u062f-\u0632\u0648\u0649\u0671]/;

/** Ein Soll-Wort in der Schreibweise des Modells (es schreibt wie der Koran-Text, nur ohne Pausenzeichen). */
export function modelOutputs(word: string): number[] {
  const out: number[] = [];
  const chars = [...word];
  let letter = '';
  chars.forEach((ch, i) => {
    if (LETTER.test(ch)) letter = ch;
    const output = OUTPUT_OF.get(ch);
    if (output === undefined || output === 0) return;
    if (ch === DAGGER_ALIF && chars[i - 1] !== '\u0640' && !NOT_JOINING.test(letter) && chars.slice(i + 1).some((c) => LETTER.test(c))) out.push(TATWEEL);
    out.push(output);
  });
  return out;
}

/** Kleinste Wahrscheinlichkeit je Rahmen: Ein einzelner Aussetzer soll nicht alles entscheiden. */
const FLOOR = 1e-5;

/** log P(Zeichenfolge | Rahmen from..to), Summe über alle Zeitverläufe. */
export function sequenceScore(logProbs: Float32Array, outputs: readonly number[], from: number, to: number, least = FLOOR): number {
  const states = 2 * outputs.length + 1;
  if (to <= from || to - from < outputs.length) return -Infinity;
  let cur = new Float64Array(states);
  let next = new Float64Array(states);
  let total = 0;
  for (let t = from; t < to; t++) {
    const row = t * CTC_VOCAB_SIZE;
    const blank = Math.max(least, Math.exp(logProbs[row + CTC_BLANK]));
    let sum = 0;
    for (let s = 0; s < states; s++) {
      let value: number;
      if (t === from) value = s < 2 ? 1 : 0;
      else {
        value = cur[s];
        if (s > 0) value += cur[s - 1];
        if (s > 1 && s % 2 === 1 && outputs[s >> 1] !== outputs[(s >> 1) - 1]) value += cur[s - 2];
      }
      if (value > 0) value *= s % 2 === 1 ? Math.max(least, Math.exp(logProbs[row + outputs[s >> 1]])) : blank;
      next[s] = value;
      sum += value;
    }
    if (sum <= 0) return -Infinity;
    for (let s = 0; s < states; s++) next[s] /= sum;
    total += Math.log(sum);
    [cur, next] = [next, cur];
  }
  const end = cur[states - 1] + (states > 1 ? cur[states - 2] : 0);
  return end > 0 ? total + Math.log(end) : -Infinity;
}

/** Bester Zeitverlauf: je Zeichen sein Rahmen-Bereich [from, to). `null`, wenn der Ton zu kurz ist. */
export function alignOutputs(logProbs: Float32Array, outputs: readonly number[], from: number, to: number): { from: number; to: number }[] | null {
  const states = 2 * outputs.length + 1;
  const frames = to - from;
  if (outputs.length === 0 || frames < outputs.length) return null;
  let cur = new Float64Array(states).fill(-Infinity);
  let next = new Float64Array(states);
  const back = new Uint8Array(frames * states);
  const floor = Math.log(FLOOR);
  for (let t = 0; t < frames; t++) {
    const row = (from + t) * CTC_VOCAB_SIZE;
    for (let s = 0; s < states; s++) {
      let best = t === 0 ? (s < 2 ? 0 : -Infinity) : cur[s];
      let step = 0;
      if (t > 0 && s > 0 && cur[s - 1] > best) {
        best = cur[s - 1];
        step = 1;
      }
      if (t > 0 && s > 1 && s % 2 === 1 && outputs[s >> 1] !== outputs[(s >> 1) - 1] && cur[s - 2] > best) {
        best = cur[s - 2];
        step = 2;
      }
      next[s] = best + Math.max(floor, logProbs[row + (s % 2 === 1 ? outputs[s >> 1] : CTC_BLANK)]);
      back[t * states + s] = step;
    }
    [cur, next] = [next, cur];
  }
  let s = cur[states - 1] >= cur[states - 2] ? states - 1 : states - 2;
  if (cur[s] === -Infinity) return null;
  const spans = outputs.map(() => ({ from: -1, to: -1 }));
  for (let t = frames - 1; t >= 0; t--) {
    if (s % 2 === 1) {
      const span = spans[s >> 1];
      if (span.to < 0) span.to = from + t + 1;
      span.from = from + t;
    }
    s -= back[t * states + s];
  }
  return spans.every((x) => x.from >= 0) ? spans : null;
}

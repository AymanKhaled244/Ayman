import { getRefWords } from '@/quran';

import { recognizeRecitation } from '../recognize';
import { modelOutputs } from '../soundScore';
import { CTC_BLANK, CTC_CHARS, CTC_VOCAB_SIZE, SAMPLES_PER_FRAME } from '../vocab';

const LEVEL = 5000;
const PAUSE = 12;
/** lam, kasra, ya, ha: „lilihi“ */
const JUMBLE = ['\u0644', '\u0650', '\u064a', '\u0647'].map((c) => CTC_CHARS.indexOf(c));

/** Verse der Fatiha mit Atempause dazwischen; Vers i beginnt bei `starts[i]`. */
function speak(verses: readonly number[]): { outputs: number[]; quiet: Set<number>; starts: number[] } {
  const outputs: number[] = [];
  const quiet = new Set<number>();
  const starts: number[] = [];
  for (const verse of verses) {
    starts.push(outputs.length);
    for (const { display } of getRefWords(1, verse, verse)) {
      for (const v of modelOutputs(display)) outputs.push(v, v, CTC_BLANK);
      outputs.push(0, CTC_BLANK);
    }
    for (let k = 0; k < PAUSE; k++) quiet.add(outputs.push(CTC_BLANK) - 1);
  }
  starts.push(outputs.length);
  return { outputs, quiet, starts };
}

/**
 * Das nachgestellte Modell zerfällt in langem Ton (über `limit` Rahmen) bis Rahmen `crumbled`: Es schreibt
 * weiter Zeichen, wiederholt sich aber und ist sich bei keinem sicher.
 */
async function recite(verses: readonly number[], limit: number) {
  const { outputs, quiet, starts } = speak(verses);
  const crumbled = starts[2];
  const samples = new Int16Array(outputs.length * SAMPLES_PER_FRAME);
  for (let t = 0; t < outputs.length; t++) samples.fill(quiet.has(t) ? 150 : LEVEL + t, t * SAMPLES_PER_FRAME, (t + 1) * SAMPLES_PER_FRAME);
  let asked = 0;
  const outcome = await recognizeRecitation({
    samples,
    surah: 1,
    startVerse: 1,
    letters: async (pcm) => {
      const frames = pcm.length / SAMPLES_PER_FRAME;
      asked += frames;
      const logProbs = new Float32Array(frames * CTC_VOCAB_SIZE).fill(Math.log(1e-5));
      for (let k = 0; k < frames; k++) {
        const t = pcm[k * SAMPLES_PER_FRAME] - LEVEL;
        const heard = outputs[t] ?? CTC_BLANK;
        const broken = frames > limit && t >= 0 && t < crumbled && heard !== CTC_BLANK;
        logProbs[k * CTC_VOCAB_SIZE + (broken ? JUMBLE[Math.floor(t / 6) % JUMBLE.length] : heard)] = broken ? Math.log(0.45) : 0;
      }
      return { frames, logProbs };
    },
  });
  if (outcome.kind !== 'result') throw new Error(outcome.kind);
  const marks = new Map<number, string>();
  for (const w of outcome.result.words) marks.set(w.verse, `${marks.get(w.verse) ?? ''}${w.status === 'correct' ? '.' : w.status === 'missing' ? 'F' : '?'}`);
  return { marks, asked: asked / outputs.length, starts };
}

describe('zerfallene Stellen (Tester: Basmala und Vers 2 richtig gelesen, aber als ausgelassen gemeldet)', () => {
  const limit = speak([1, 2]).outputs.length + 10;

  it('werden Satz für Satz nochmal angehört', async () => {
    const { marks } = await recite([1, 2, 3, 4], limit);
    expect([...marks].slice(0, 4)).toEqual([[1, '....'], [2, '....'], [3, '..'], [4, '...']]);
  });

  it('eine wirklich ausgelassene Basmala bleibt ausgelassen', async () => {
    const { marks } = await recite([2, 3, 4], limit);
    expect([...marks].slice(0, 4)).toEqual([[1, 'FFFF'], [2, '....'], [3, '..'], [4, '...']]);
  });

  it('ein wirklich ausgelassener Vers bleibt ausgelassen', async () => {
    const { marks } = await recite([1, 3, 4], limit);
    expect([...marks].slice(0, 4)).toEqual([[1, '....'], [2, 'FFFF'], [3, '..'], [4, '...']]);
  });

  it('ohne Zerfall wird nichts nochmal angehört', async () => {
    const calm = await recite([1, 2, 3, 4], Infinity);
    // einmal alles und einmal die Wort-Ketten
    expect(calm.asked).toBeLessThan(3);
  });
});

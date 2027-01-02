/**
 * Hängen geblieben: Wer an einem Wort nicht weiterkommt, setzt ein paar Wörter davor neu an. Einmal ist das meist nur Luftholen.
 * Beim zweiten Mal an derselben Stelle war das Wort weg, auch wenn es danach richtig kommt. Der Abgleich allein merkt das nicht,
 * für ihn zählt nur der letzte Versuch.
 */
import type { AlignmentResult, RefWord } from '@/types';

import type { PathStep } from './acoustic/alignAcoustic';
import { countWords } from './countWords';

/** So viele vergebliche Anläufe, dann gilt das Wort als nicht gewusst. */
export const STUCK_TRIES = 2;

/** So viele Buchstaben, die zu nichts passen, sind ein falsches Wort und nicht nur ein Verhörer. */
const NOISE_LETTERS = 4;
/** Ab hier (etwa drei Wörter) waren es mindestens zwei Anläufe. */
const LONG_NOISE_LETTERS = 13;

export interface Tries {
  /** Vergebliche Anläufe je Wort (Index wie in `reference`) */
  failed: Map<number, number>;
  /** Wörter, die schon einmal richtig waren */
  done: Set<number>;
  /** Wo der Ton gerade aufhört: das nächste Wort, oder das letzte, wenn es falsch war */
  here: { word: number; wrong: boolean } | null;
}

/**
 * Zählt am Weg durch den Ton, wie oft es an einem Wort nicht weiterging. `done`: Wörter vor `reference[0]` oder solche, die schon
 * richtig waren, zählen nicht nochmal: Wer eine fertige Stelle zum Üben wiederholt, hängt nicht.
 */
export function countTries(path: readonly PathStep[], reference: readonly RefWord[], alreadyDone: Iterable<number> = []): Tries {
  const failed = new Map<number, number>();
  const done = new Set<number>(alreadyDone);
  const fail = (at: number, times: number): void => {
    if (times > 0 && at < reference.length && !done.has(at)) failed.set(at, (failed.get(at) ?? 0) + times);
  };
  let front = Math.max(-1, ...done); // letztes Wort, das schon richtig war
  let last: PathStep | null = null;
  /** Unpassendes seit dem letzten gezählten Anlauf, in Buchstaben */
  let noise = 0;
  for (const step of path) {
    if (step.status === 'missing') continue;
    if (front >= 0) noise += step.extra ?? 0;
    if (step.status === 'extra') continue;
    const back = last !== null && step.word <= last.word;
    if (last && back) {
      const at = last.status === 'wrong' ? last.word : last.word + 1;
      // Vom Versende zurück an einen Versanfang: Da übt jemand den Vers nochmal, das ist kein Hängenbleiben.
      const practice = reference[at]?.wordIndex === 0 && reference[step.word].wordIndex === 0;
      if (!practice) fail(at, 1);
    }
    if (noise >= NOISE_LETTERS) {
      // Etwas Falsches und dann neu angesetzt ist ein einziger Anlauf. War es viel, steckten darin schon mehrere.
      fail(front + 1, (back ? 0 : 1) + (noise >= LONG_NOISE_LETTERS ? 1 : 0));
      noise = 0;
    }
    if (step.status === 'correct') {
      done.add(step.word);
      front = Math.max(front, step.word);
    }
    last = step;
  }
  if (!last) return { failed, done, here: null };
  const wrong = last.status === 'wrong';
  const word = wrong ? last.word : last.word + 1;
  return { failed, done, here: word < reference.length && !done.has(word) ? { word, wrong } : null };
}

/** Nach dem Stopp: Wörter, an denen es zweimal nicht weiterging, sind falsch, auch wenn der letzte Versuch richtig war. */
export function markStuck<T extends AlignmentResult & { path: readonly PathStep[] }>(result: T): T {
  const { failed } = countTries(result.path, result.words);
  let changed = false;
  const words = result.words.map((w, i) => {
    const tries = failed.get(i) ?? 0;
    if (tries < STUCK_TRIES || w.status === 'pending') return w;
    changed = true;
    const { heard: _heard, ...word } = w;
    return { ...word, status: 'wrong' as const, tries };
  });
  return changed ? { ...result, words, ...countWords(words) } : result;
}

/**
 * Hängen geblieben: Wer an einem Wort nicht weiterkommt, setzt ein paar Wörter davor neu an. Einmal ist das meist nur Luftholen.
 * Beim zweiten Mal an derselben Stelle war das Wort weg, auch wenn es danach richtig kommt. Der Abgleich allein merkt das nicht,
 * für ihn zählt nur der letzte Versuch.
 */
import type { AlignmentResult, RefWord, WordResult } from '@/types';

import type { FrameSpan, PathStep } from './acoustic/alignAcoustic';
import { countWords } from './countWords';
import { isMuqattaat } from './muqattaat';

/** So viele vergebliche Anläufe, dann gilt das Wort als nicht gewusst. */
export const STUCK_TRIES = 2;

/** So viele Buchstaben, die zu nichts passen, sind ein falsches Wort und nicht nur ein Verhörer. */
const NOISE_LETTERS = 4;
/** Dann richtig gesagt: Ab so vielen Buchstaben davor war es vorher falsch. Gemessen an 55 Aufnahmen: 19 von 4.535 Wörtern, 4 davon ohne Anlass. */
const SLIP_LETTERS = 5;
/** Ab hier (etwa drei Wörter) waren es mindestens zwei Anläufe. */
const LONG_NOISE_LETTERS = 13;

export interface Tries {
  /** Vergebliche Anläufe je Wort (Index wie in `reference`) */
  failed: Map<number, number>;
  /** Wörter, die zuerst falsch kamen, und wo das im Ton war */
  slips: Map<number, FrameSpan | null>;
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
    if (times > 0 && at < reference.length && !done.has(at) && !isMuqattaat(reference[at].display)) failed.set(at, (failed.get(at) ?? 0) + times);
  };
  const slips = new Map<number, FrameSpan | null>();
  /** Falsche Versuche; erst wenn das Wort danach richtig kommt, ist es ein `slip`. Sonst entscheidet das genaue Nachhören. */
  const doubts = new Map<number, FrameSpan | null>();
  const doubt = (at: number, span: FrameSpan | null): void => {
    if (at < reference.length && !done.has(at) && !doubts.has(at) && !isMuqattaat(reference[at].display)) doubts.set(at, span);
  };
  let front = Math.max(-1, ...done); // letztes Wort, das schon richtig war
  let last: PathStep | null = null;
  /** Unpassendes seit dem letzten gezählten Anlauf, in Buchstaben */
  let noise = 0;
  let noiseSpan: FrameSpan | null = null;
  for (const step of path) {
    if (step.status === 'missing') continue;
    if (front >= 0 && step.extra) {
      noise += step.extra;
      noiseSpan = step.span;
    }
    if (step.status === 'wrong') doubt(step.word, step.span);
    if (step.status === 'extra') continue;
    const back = last !== null && step.word <= last.word;
    if (last && back) {
      const at = last.status === 'wrong' ? last.word : last.word + 1;
      // Vom Versende zurück an einen Versanfang: Da übt jemand den Vers nochmal, das ist kein Hängenbleiben.
      const practice = reference[at]?.wordIndex === 0 && reference[step.word].wordIndex === 0;
      if (!practice) fail(at, 1);
    }
    if (noise >= SLIP_LETTERS) doubt(front + 1, noiseSpan);
    if (noise >= NOISE_LETTERS) {
      // Etwas Falsches und dann neu angesetzt ist ein einziger Anlauf. War es viel, steckten darin schon mehrere.
      fail(front + 1, (back ? 0 : 1) + (noise >= LONG_NOISE_LETTERS ? 1 : 0));
      noise = 0;
    }
    if (step.status === 'correct') {
      const wrongBefore = doubts.get(step.word);
      if (wrongBefore !== undefined && !done.has(step.word)) slips.set(step.word, wrongBefore);
      done.add(step.word);
      front = Math.max(front, step.word);
    }
    last = step;
  }
  if (!last) return { failed, slips, done, here: null };
  const wrong = last.status === 'wrong';
  const word = wrong ? last.word : last.word + 1;
  return { failed, slips, done, here: word < reference.length && !done.has(word) ? { word, wrong } : null };
}

/**
 * Nach dem Stopp: Was einmal falsch war oder zweimal nicht weiterging, bleibt ein Fehler, auch wenn der letzte Versuch richtig war.
 * Zum Anhören zeigt `spans` dann auf den falschen Versuch.
 */
export function markMistakes<T extends AlignmentResult & { path: readonly PathStep[]; spans: (FrameSpan | null)[] }>(result: T): T {
  const { failed, slips } = countTries(result.path, result.words);
  const spans = [...result.spans];
  let changed = false;
  const words = result.words.map((w, i) => {
    const tries = failed.get(i) ?? 0;
    const stuck = tries >= STUCK_TRIES;
    if (w.status === 'pending' || w.status === 'wrong' || w.status === 'missing' ? !stuck || w.status === 'pending' : !stuck && !slips.has(i)) return w;
    changed = true;
    spans[i] = slips.get(i) ?? spans[i];
    const { heard: _heard, ...word } = w;
    return { ...word, status: 'wrong' as const, ...(stuck ? { tries } : { slip: true }) };
  });
  return changed ? { ...result, words, spans, ...countWords(words) } : result;
}

/** Womit ein Wort schon beim Rezitieren aufgefallen ist */
export type KeptMistake = 'wrong' | 'missing' | 'stuck';

/** Setzt diesen Fehler, egal was später noch gehört wurde. */
export function withMistake(word: WordResult, kind: KeptMistake): WordResult {
  if (kind !== 'stuck') return word.status === kind ? word : { ...word, status: kind };
  const { heard: _heard, ...rest } = word;
  return { ...rest, status: 'wrong', tries: Math.max(word.tries ?? 0, STUCK_TRIES) };
}

/** Fehler, die schon beim Rezitieren rot waren, bleiben es auch im Ergebnis. */
export function keepMistakes<T extends AlignmentResult>(result: T, kept: ReadonlyMap<string, KeptMistake>): T {
  const words = result.words.map((w) => {
    const kind = kept.get(`${w.verse}:${w.wordIndex}`);
    // „Falsch“ sagt mehr als „ausgelassen“.
    return !kind || (kind === 'missing' && w.status === 'wrong') ? w : withMistake(w, kind);
  });
  return { ...result, words, ...countWords(words) };
}

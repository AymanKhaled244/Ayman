/** Test-Aufnahmen (nur Buchstaben-Wahrscheinlichkeiten, kein Ton) aus `__tests__/recordings` lesen. */
import withMistakesInBrowser from '../__tests__/recordings/luqman-1-11-fehler-browser.json';
import withMistakes from '../__tests__/recordings/luqman-1-11-fehler.json';
import withoutMistakes from '../__tests__/recordings/luqman-1-11-richtig.json';
import { decodeFrames } from '../fixtureCodec';
import { CTC_VOCAB_SIZE } from '../vocab';

export interface Recording {
  surah: number;
  from: number;
  to: number;
  parts: { samples: number; heard: string }[];
  looks: Record<string, string>;
}

/** Luqman 1–11: ohne Absicht falsch · mit absichtlichen Fehlern · dieselbe über das Mikrofon der Testseite */
export const RECORDINGS = {
  correct: withoutMistakes as Recording,
  mistakes: withMistakes as Recording,
  mistakesInBrowser: withMistakesInBrowser as Recording,
};

export function readFrames(base64: string): { frames: number; logProbs: Float32Array } {
  const logProbs = decodeFrames(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
  return { frames: logProbs.length / CTC_VOCAB_SIZE, logProbs };
}

/**
 * Auswertung einer fertigen Aufnahme, vom Ton bis zum Ergebnis je Wort. Das Modell selbst wird
 * hineingereicht (`letters`), deshalb läuft hier in App, Testseite und Tests derselbe Code.
 *
 * Ablauf: zu kurz oder zu leise aussortieren → an Pausen in Stücke teilen → Stille kürzen → Buchstaben hören,
 * unverstandene Stellen nochmal kürzer (`repair.ts`) → passenden Vers-Bereich wählen → abgleichen, auffällige Wörter
 * nochmal anhören (`alignStrict`) → Wörter einzeln auf falsche Vokale und ähnliche Buchstaben prüfen (`lookAtSounds`).
 */
import { getRefWords, getVerses } from '@/quran';
import { FRAME_SAMPLES, frameRms, isQuiet, msToSamples, PCM_SAMPLE_RATE, planChunks } from '@/speech/pcm';

import { markMistakes } from '../tries';
import { alignAcousticPaced, concatFrames, foldPosteriors, pickVerseWindowByLetters, type AcousticFrames, type AcousticResult } from './alignAcoustic';
import { originalTimes } from './originalTime';
import { breathe } from './pace';
import { alignStrict, type HeardPart } from './recheck';
import { fillGaps, rehearCrumbled } from './repair';
import { cutSilenceKeeping } from './silence';
import type { Ears } from './verdict';
import { CTC_VOCAB_SIZE, SAMPLES_PER_FRAME } from './vocab';

/** Lauter als das (Int16-RMS je 20 ms) wird es nie → „nichts verstanden“. Sprache liegt meist über 1000. */
export const TOO_QUIET_RMS = 300;
/** Kürzere Aufnahmen und Stücke werden gar nicht erst angehört. */
export const MIN_AUDIO_MS = 600;

/** Buchstaben-Modell: bekommt Ton ohne Stille (16 kHz, mono), liefert [frames * 63] log-Wahrscheinlichkeiten. */
export type Letters = (pcm: Int16Array) => Promise<{ frames: number; logProbs: Float32Array }>;

/** So viel Stille (1,2 s) kommt beim zweiten Versuch vor den Anfang einer Aufnahme. */
export const START_LEAD_FRAMES = 30;

/**
 * Geht es sofort los, schreibt das Buchstaben-Modell manchmal aus Gewohnheit „bismi llāhi“ über die ersten Wörter, egal was gesagt
 * wird. Mit Stille davor passiert das selten. Kurze Aufnahmen hört es so aber schlechter, deshalb nur als zweiter Versuch
 * (`startsBadly`, `isBetter`). Diese Rahmen fallen danach weg.
 */
function withLead(letters: Letters): Letters {
  return async (pcm) => {
    const lead = START_LEAD_FRAMES * SAMPLES_PER_FRAME;
    const longer = new Int16Array(lead + pcm.length);
    longer.set(pcm, lead);
    const { frames, logProbs } = await letters(longer);
    return { frames: Math.max(0, frames - START_LEAD_FRAMES), logProbs: logProbs.slice(START_LEAD_FRAMES * CTC_VOCAB_SIZE) };
  };
}

/** Hört ein Stück Ton an: Stille kürzen, Modell, Lautklassen. */
export async function hear(letters: Letters, samples: Int16Array): Promise<HeardPart & { pcm: Int16Array; kept: Uint8Array }> {
  const { pcm, kept } = cutSilenceKeeping(samples);
  const { frames, logProbs } = await letters(pcm);
  return { audio: foldPosteriors(logProbs, frames), samples: pcm.length, pcm, kept };
}

export type RecognizeProgress =
  | { step: 'listen'; part: number; parts: number }
  /**
   * Nochmal anhören: `look` zählt die Modell-Aufrufe. `from`/`to` in Samples ohne Stille, `word` von `words` =
   * welche auffällige Stelle. Alle vier fehlen, wenn mehrere einzelne Wörter auf einmal gehört werden.
   */
  | { step: 'recheck'; look: number; from?: number; to?: number; word?: number; words?: number };

export interface RecognizeInput {
  /** ganze Aufnahme, 16 kHz mono */
  samples: Int16Array;
  surah: number;
  startVerse: number;
  letters: Letters;
  /** Aussprache-Modelle; fehlen sie noch, prüft das Buchstaben-Modell allein. */
  ears?: Ears;
  /** Liefert das `true`, endet die Auswertung beim nächsten Schritt mit `cancelled`. */
  cancelled?: () => boolean;
  onProgress?: (progress: RecognizeProgress) => void;
}

export type RecognizeOutcome =
  | { kind: 'result'; result: AcousticResult; toVerse: number }
  /** zu kurz · zu leise · passt zu keinem Wort ab diesem Vers */
  | { kind: 'nothing'; reason: 'short' | 'quiet' | 'noMatch' }
  | { kind: 'cancelled' };

class Cancelled extends Error {}

/** Stimmt unter so vielen ersten Wörtern eines nicht, wird der Anfang nochmal gehört. */
const START_WORDS = 5;
const DOUBTFUL = new Set(['wrong', 'missing', 'unsure']);

function doubtful(outcome: RecognizeOutcome, among = Infinity): number {
  if (outcome.kind !== 'result') return Infinity;
  return outcome.result.words.filter((w) => w.status !== 'pending').slice(0, among).filter((w) => DOUBTFUL.has(w.status)).length;
}

const correctWords = (outcome: RecognizeOutcome): number => (outcome.kind === 'result' ? outcome.result.words.filter((w) => w.status === 'correct').length : 0);

const startsBadly = (outcome: RecognizeOutcome): boolean => (outcome.kind === 'nothing' ? outcome.reason === 'noMatch' : doubtful(outcome, START_WORDS) > 0);

/** Der zweite Versuch zählt nur, wenn er weniger beanstandet und kein richtiges Wort verliert. */
const isBetter = (second: RecognizeOutcome, first: RecognizeOutcome): boolean =>
  second.kind === 'result' && doubtful(second) < doubtful(first) && correctWords(second) >= correctWords(first);

/** Beide Versuche geben den Aussprache-Modellen denselben Ton: einmal anhören genügt. */
function listenOnce(ears: Ears): Ears {
  const once = (ear: Ears['tilawa']): Ears['tilawa'] => {
    let last: { pcm: Int16Array; heard: ReturnType<Ears['tilawa']> } | null = null;
    return (pcm) => {
      if (!last || last.pcm.length !== pcm.length || last.pcm.some((v, i) => v !== pcm[i])) last = { pcm, heard: ear(pcm) };
      return last.heard;
    };
  };
  return { muaalem: once(ears.muaalem), tajweed: once(ears.tajweed), tilawa: once(ears.tilawa) };
}

export async function recognizeRecitation(input: RecognizeInput): Promise<RecognizeOutcome> {
  try {
    const ears = input.ears && listenOnce(input.ears);
    let looks = 0;
    const onProgress = (p: RecognizeProgress): void => {
      if (p.step === 'recheck') looks = p.look;
      input.onProgress?.(p);
    };
    const first = await run({ ...input, ears, onProgress }, false);
    if (!startsBadly(first)) return first;
    const again = (): void => input.onProgress?.({ step: 'recheck', look: ++looks });
    const second = await run({ ...input, ears, onProgress: again }, true);
    return isBetter(second, first) ? second : first;
  } catch (error) {
    if (error instanceof Cancelled) return { kind: 'cancelled' };
    throw error;
  }
}

/** `lead`: mit Stille vor dem Anfang */
async function run({ samples, surah, startVerse, letters, ears, cancelled, onProgress }: RecognizeInput, lead: boolean): Promise<RecognizeOutcome> {
  const check = (): void => {
    if (cancelled?.()) throw new Cancelled();
  };
  check();
  if (samples.length < msToSamples(MIN_AUDIO_MS)) return { kind: 'nothing', reason: 'short' };
  const rms = await pacedRms(samples);
  if (isQuiet(rms, TOO_QUIET_RMS)) return { kind: 'nothing', reason: 'quiet' };

  const hearAgain: Letters = async (pcm) => {
    const heard = await letters(pcm);
    check();
    return heard;
  };
  const parts: (HeardPart & { pcm: Int16Array; kept: Uint8Array; start: number })[] = [];
  const chunks = planChunks(samples, rms);
  for (const [i, [start, end]] of chunks.entries()) {
    if (end - start < msToSamples(MIN_AUDIO_MS)) continue;
    onProgress?.({ step: 'listen', part: i + 1, parts: chunks.length });
    const part = await hear(lead && i === 0 ? withLead(letters) : letters, samples.subarray(start, end));
    check();
    await rehearCrumbled(hearAgain, part);
    parts.push({ ...part, start });
  }

  const heardUntil = (): number => {
    let heard = 0;
    for (const p of parts) for (const onset of p.audio.onsets) heard += onset;
    return pickVerseWindowByLetters(getVerses(surah).map((verse) => [verse]), startVerse, heard);
  };
  await fillGaps(hearAgain, parts, () => alignAcousticPaced(getRefWords(surah, startVerse, heardUntil()), concatFrames(parts.map((p) => p.audio))));
  const toVerse = heardUntil();

  const whole = new Int16Array(parts.reduce((n, p) => n + p.samples, 0));
  let at = 0;
  for (const p of parts) {
    whole.set(p.pcm, at);
    at += p.samples;
  }
  let look = 0;
  const listen = async (from: number, to: number, word: number, words: number): Promise<AcousticFrames> => {
    check();
    onProgress?.({ step: 'recheck', look: ++look, from, to, word, words });
    return (await hear(lead && from === 0 ? withLead(letters) : letters, whole.subarray(from, to))).audio;
  };
  const hearChain = async (pcm: Int16Array): ReturnType<Letters> => {
    check();
    onProgress?.({ step: 'recheck', look: ++look });
    return letters(pcm);
  };
  const listening = (ear: Ears['tilawa']): Ears['tilawa'] => async (pcm) => {
    check();
    onProgress?.({ step: 'recheck', look: ++look });
    return ear(pcm);
  };
  const result = markMistakes(await alignStrict(getRefWords(surah, startVerse, toVerse), parts, listen, { pcm: whole, hear: hearChain, ears: ears && { muaalem: listening(ears.muaalem), tajweed: listening(ears.tajweed), tilawa: listening(ears.tilawa) } }));
  check();
  // Ein Wort mit falschem Vokal ist trotzdem das erwartete Wort: Dann gibt es ein Ergebnis.
  const matched = result.words.some((w) => w.status === 'correct' || w.status === 'vowel');
  return !matched ? { kind: 'nothing', reason: 'noMatch' } : { kind: 'result', result: { ...result, times: originalTimes(result.spans, parts) }, toVerse };
}

/** Lautstärke je Rahmen, sekundenweise mit Pausen: 5 Minuten sind fast 5 Millionen Samples. */
async function pacedRms(samples: Int16Array): Promise<Float32Array> {
  const out = new Float32Array(Math.ceil(samples.length / FRAME_SAMPLES));
  for (let at = 0; at < samples.length; at += PCM_SAMPLE_RATE) {
    out.set(frameRms(samples.subarray(at, at + PCM_SAMPLE_RATE)), at / FRAME_SAMPLES);
    await breathe();
  }
  return out;
}

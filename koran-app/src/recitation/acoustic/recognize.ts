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

/** So viel Ton (1,2 s) kommt vor den Anfang einer Aufnahme. */
const START_LEAD_FRAMES = 30;

/**
 * Am Anfang einer Aufnahme schreibt das Buchstaben-Modell oft aus Gewohnheit „bismi llāhi“ hin, egal was gesagt wird. Hört es davor
 * schon etwas (den Schluss derselben Aufnahme), tut es das nicht. Diese Rahmen fallen danach wieder weg.
 */
function withLead(letters: Letters): Letters {
  return async (pcm) => {
    const lead = START_LEAD_FRAMES * SAMPLES_PER_FRAME;
    if (pcm.length < 2 * lead) return letters(pcm);
    const longer = new Int16Array(lead + pcm.length);
    longer.set(pcm.subarray(pcm.length - lead));
    longer.set(pcm, lead);
    const { frames, logProbs } = await letters(longer);
    return { frames: frames - START_LEAD_FRAMES, logProbs: logProbs.slice(START_LEAD_FRAMES * CTC_VOCAB_SIZE) };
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

export async function recognizeRecitation(input: RecognizeInput): Promise<RecognizeOutcome> {
  try {
    return await run(input);
  } catch (error) {
    if (error instanceof Cancelled) return { kind: 'cancelled' };
    throw error;
  }
}

async function run({ samples, surah, startVerse, letters, ears, cancelled, onProgress }: RecognizeInput): Promise<RecognizeOutcome> {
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
    const part = await hear(i === 0 ? withLead(letters) : letters, samples.subarray(start, end));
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
    return (await hear(from === 0 ? withLead(letters) : letters, whole.subarray(from, to))).audio;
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
  const result = await alignStrict(getRefWords(surah, startVerse, toVerse), parts, listen, { pcm: whole, hear: hearChain, ears: ears && { muaalem: listening(ears.muaalem), tajweed: listening(ears.tajweed), tilawa: listening(ears.tilawa) } });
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

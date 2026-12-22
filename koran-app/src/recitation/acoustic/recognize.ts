/**
 * Auswertung einer fertigen Aufnahme, vom Ton bis zum Ergebnis je Wort. Das Modell selbst wird
 * hineingereicht (`letters`), deshalb läuft hier in App, Testseite und Tests derselbe Code.
 *
 * Ablauf: zu kurz oder zu leise aussortieren → an Pausen in Stücke teilen → Stille kürzen → Buchstaben
 * hören → passenden Vers-Bereich wählen → abgleichen, auffällige Wörter nochmal anhören (`alignStrict`).
 */
import { getRefWords, getVerses } from '@/quran';
import { FRAME_SAMPLES, frameRms, isQuiet, msToSamples, PCM_SAMPLE_RATE, planChunks } from '@/speech/pcm';

import { foldPosteriors, pickVerseWindowByLetters, type AcousticFrames, type AcousticResult } from './alignAcoustic';
import { breathe } from './pace';
import { alignStrict, type HeardPart } from './recheck';
import { cutSilence } from './silence';

/** Lauter als das (Int16-RMS je 20 ms) wird es nie → „nichts verstanden“. Sprache liegt meist über 1000. */
export const TOO_QUIET_RMS = 300;
/** Kürzere Aufnahmen und Stücke werden gar nicht erst angehört. */
export const MIN_AUDIO_MS = 600;

/** Buchstaben-Modell: bekommt Ton ohne Stille (16 kHz, mono), liefert [frames * 63] log-Wahrscheinlichkeiten. */
export type Letters = (pcm: Int16Array) => Promise<{ frames: number; logProbs: Float32Array }>;

/** Hört ein Stück Ton an: Stille kürzen, Modell, Lautklassen. */
export async function hear(letters: Letters, samples: Int16Array): Promise<HeardPart & { pcm: Int16Array }> {
  const pcm = cutSilence(samples);
  const { frames, logProbs } = await letters(pcm);
  return { audio: foldPosteriors(logProbs, frames), samples: pcm.length, pcm };
}

export type RecognizeProgress =
  | { step: 'listen'; part: number; parts: number }
  /** auffällige Wörter nochmal anhören, `look` zählt die Ausschnitte */
  | { step: 'recheck'; look: number };

export interface RecognizeInput {
  /** ganze Aufnahme, 16 kHz mono */
  samples: Int16Array;
  surah: number;
  startVerse: number;
  letters: Letters;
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

async function run({ samples, surah, startVerse, letters, cancelled, onProgress }: RecognizeInput): Promise<RecognizeOutcome> {
  const check = (): void => {
    if (cancelled?.()) throw new Cancelled();
  };
  check();
  if (samples.length < msToSamples(MIN_AUDIO_MS)) return { kind: 'nothing', reason: 'short' };
  const rms = await pacedRms(samples);
  if (isQuiet(rms, TOO_QUIET_RMS)) return { kind: 'nothing', reason: 'quiet' };

  const parts: (HeardPart & { pcm: Int16Array })[] = [];
  const chunks = planChunks(samples, rms);
  for (const [i, [start, end]] of chunks.entries()) {
    if (end - start < msToSamples(MIN_AUDIO_MS)) continue;
    onProgress?.({ step: 'listen', part: i + 1, parts: chunks.length });
    parts.push(await hear(letters, samples.subarray(start, end)));
    check();
  }

  let heardLetters = 0;
  for (const p of parts) for (const onset of p.audio.onsets) heardLetters += onset;
  const toVerse = pickVerseWindowByLetters(getVerses(surah).map((verse) => [verse]), startVerse, heardLetters);

  const whole = new Int16Array(parts.reduce((n, p) => n + p.samples, 0));
  let at = 0;
  for (const p of parts) {
    whole.set(p.pcm, at);
    at += p.samples;
  }
  let look = 0;
  const listen = async (from: number, to: number): Promise<AcousticFrames> => {
    check();
    onProgress?.({ step: 'recheck', look: ++look });
    return (await hear(letters, whole.subarray(from, to))).audio;
  };
  const result = await alignStrict(getRefWords(surah, startVerse, toVerse), parts, listen);
  check();
  return result.correctCount === 0 ? { kind: 'nothing', reason: 'noMatch' } : { kind: 'result', result, toVerse };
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

/**
 * Auswertung einer fertigen Aufnahme, vom Ton bis zum Ergebnis je Wort. Das Modell selbst wird
 * hineingereicht (`letters`), deshalb läuft hier in App, Testseite und Tests derselbe Code.
 *
 * Ablauf: zu kurz oder zu leise aussortieren → an Pausen in Stücke teilen → Stille kürzen → Buchstaben
 * hören → passenden Vers-Bereich wählen → abgleichen, auffällige Wörter nochmal anhören (`alignStrict`)
 * → alle Wörter einzeln auf falsche Vokale und ähnliche Buchstaben prüfen (`lookAtSounds`).
 */
import { getRefWords, getVerses } from '@/quran';
import { FRAME_SAMPLES, frameRms, isQuiet, msToSamples, PCM_SAMPLE_RATE, planChunks } from '@/speech/pcm';
import type { Strictness } from '@/types';

import { DROPOUT_FRAMES, foldPosteriors, pickVerseWindowByLetters, type AcousticFrames, type AcousticResult } from './alignAcoustic';
import { originalTimes } from './originalTime';
import { breathe } from './pace';
import { alignStrict, SAMPLES_PER_FRAME, type HeardPart } from './recheck';
import { cutSilenceKeeping } from './silence';
import { CTC_VOCAB_SIZE } from './vocab';

/** Lauter als das (Int16-RMS je 20 ms) wird es nie → „nichts verstanden“. Sprache liegt meist über 1000. */
export const TOO_QUIET_RMS = 300;
/** Kürzere Aufnahmen und Stücke werden gar nicht erst angehört. */
export const MIN_AUDIO_MS = 600;

/** Buchstaben-Modell: bekommt Ton ohne Stille (16 kHz, mono), liefert [frames * 63] log-Wahrscheinlichkeiten. */
export type Letters = (pcm: Int16Array) => Promise<{ frames: number; logProbs: Float32Array }>;

/** Hört ein Stück Ton an: Stille kürzen, Modell, Lautklassen. */
export async function hear(letters: Letters, samples: Int16Array): Promise<HeardPart & { pcm: Int16Array; kept: Uint8Array }> {
  const { pcm, kept } = cutSilenceKeeping(samples);
  const { frames, logProbs } = await letters(pcm);
  return { audio: foldPosteriors(logProbs, frames), samples: pcm.length, pcm, kept };
}

/** So viel Ton vor einer Lücke hört das Modell mit. Ton danach lässt es wieder aussetzen (gemessen). */
const GAP_LEAD_FRAMES = 100;
/** Weniger neue Buchstaben sind nur ein Rest vom Rand, z. B. bei einer langen Dehnung. */
const MIN_GAP_LETTERS = 4;
/**
 * Ein einzelner verirrter Buchstabe teilt eine Lücke oft in zwei kurze. Teile ab dieser Länge gehören zusammen,
 * wenn sie zusammen `LONG_GAP_FRAMES` ergeben (kürzer sind sie meist nur gedehnt gelesen).
 */
const GAP_PIECE_FRAMES = 20;
const LONG_GAP_FRAMES = 75;

/** Wo das Modell zu lange (fast) nichts gehört hat; `letters` = Buchstaben, die trotzdem darin stehen. */
function findGaps(onsets: Uint8Array): { from: number; to: number; letters: number }[] {
  const gaps: { from: number; to: number; letters: number }[] = [];
  const silentUntil = (from: number): number => {
    let to = from;
    while (to < onsets.length && !onsets[to]) to++;
    return to;
  };
  for (let from = 0; from < onsets.length; ) {
    let to = silentUntil(from);
    let longest = to - from;
    let letters = 0;
    for (let piece = longest; piece >= GAP_PIECE_FRAMES && to < onsets.length; ) {
      const next = silentUntil(to + 1);
      piece = next - to - 1;
      if (piece < GAP_PIECE_FRAMES) break;
      letters++;
      longest = Math.max(longest, piece);
      to = next;
    }
    if (longest >= DROPOUT_FRAMES || to - from >= LONG_GAP_FRAMES) gaps.push({ from, to, letters });
    from = to + 1;
  }
  return gaps;
}

/**
 * In langen Stücken setzt das Modell manchmal sekundenlang aus, oft gleich bei der Basmala. Allein versteht
 * es dieselbe Stelle. Deshalb wird jede Lücke nochmal angehört und eingesetzt.
 */
async function fillGaps(letters: Letters, part: HeardPart & { pcm: Int16Array }, check: () => void): Promise<void> {
  const { frames, onsets, logProbs } = part.audio;
  if (!logProbs) return;
  let filled = false;
  for (const { from, to, letters: before } of findGaps(onsets)) {
    const start = Math.max(0, from - GAP_LEAD_FRAMES);
    const again = await letters(part.pcm.subarray(start * SAMPLES_PER_FRAME, to * SAMPLES_PER_FRAME));
    check();
    const end = Math.min(to, start + again.frames);
    if (end <= from) continue;
    const inside = again.logProbs.subarray((from - start) * CTC_VOCAB_SIZE, (end - start) * CTC_VOCAB_SIZE);
    const heard = foldPosteriors(inside, end - from).onsets.reduce((a, b) => a + b, 0);
    if (heard < before + MIN_GAP_LETTERS) continue;
    logProbs.set(inside, from * CTC_VOCAB_SIZE);
    filled = true;
  }
  if (filled) part.audio = foldPosteriors(logProbs, frames);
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
  /** Wie genau geprüft wird (Einstellung „Genauigkeit“), Standard 'normal'. */
  strictness?: Strictness;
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

async function run({ samples, surah, startVerse, letters, strictness = 'normal', cancelled, onProgress }: RecognizeInput): Promise<RecognizeOutcome> {
  const check = (): void => {
    if (cancelled?.()) throw new Cancelled();
  };
  check();
  if (samples.length < msToSamples(MIN_AUDIO_MS)) return { kind: 'nothing', reason: 'short' };
  const rms = await pacedRms(samples);
  if (isQuiet(rms, TOO_QUIET_RMS)) return { kind: 'nothing', reason: 'quiet' };

  const parts: (HeardPart & { pcm: Int16Array; kept: Uint8Array; start: number })[] = [];
  const chunks = planChunks(samples, rms);
  for (const [i, [start, end]] of chunks.entries()) {
    if (end - start < msToSamples(MIN_AUDIO_MS)) continue;
    onProgress?.({ step: 'listen', part: i + 1, parts: chunks.length });
    const part = await hear(letters, samples.subarray(start, end));
    check();
    await fillGaps(letters, part, check);
    parts.push({ ...part, start });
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
  const listen = async (from: number, to: number, word: number, words: number): Promise<AcousticFrames> => {
    check();
    onProgress?.({ step: 'recheck', look: ++look, from, to, word, words });
    return (await hear(letters, whole.subarray(from, to))).audio;
  };
  const hearChain = async (pcm: Int16Array): ReturnType<Letters> => {
    check();
    onProgress?.({ step: 'recheck', look: ++look });
    return letters(pcm);
  };
  const result = await alignStrict(getRefWords(surah, startVerse, toVerse), parts, listen, { pcm: whole, hear: hearChain, strictness });
  check();
  return result.correctCount === 0 ? { kind: 'nothing', reason: 'noMatch' } : { kind: 'result', result: { ...result, times: originalTimes(result.spans, parts) }, toVerse };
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

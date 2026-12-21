/**
 * Convenience entry point: clean a raw Whisper transcript, then align it.
 */
import type { AlignmentResult, RefWord } from '@/types';

import { alignRecitation, WORD_MATCH_THRESHOLD, type AlignOptions } from './align';
import { cleanTranscript } from './hallucination';
import { normalizeWord, similarityNormalized, tokenize, tokenizeDetailed } from './normalize';

export interface RecitationEvaluation extends AlignmentResult {
  /** The transcript after cleaning; "" means nothing usable was recognized. */
  cleanedTranscript: string;
  /** True if nothing usable was recognized (show "Nichts erkannt"). */
  nothingRecognized: boolean;
}

/**
 * If no reference word matched and the transcript has at most this many
 * words, it is treated as a hallucination on silence/noise (Whisper typically
 * emits one or two random words there) → nothingRecognized.
 */
export const NOTHING_RECOGNIZED_MAX_WORDS = 3;

const BASMALA = tokenize('بسم الله الرحمن الرحيم');

/**
 * Removes a leading Basmala from the cleaned transcript when the reference
 * does not start with it (reciters say it before most surahs; it is not part
 * of verse 1 there and should not show up as extra words).
 */
function stripLeadingBasmala(reference: RefWord[], cleaned: string, threshold: number): string {
  const firstRef = reference.map((w) => normalizeWord(w.display)).find((w) => w.length > 0);
  if (firstRef === undefined || similarityNormalized(firstRef, BASMALA[0]) >= threshold) return cleaned;
  const tokens = tokenizeDetailed(cleaned);
  if (tokens.length < BASMALA.length) return cleaned;
  for (let k = 0; k < BASMALA.length; k++) {
    if (similarityNormalized(tokens[k].norm, BASMALA[k]) < threshold) return cleaned;
  }
  return tokens
    .slice(BASMALA.length)
    .map((t) => t.raw)
    .join(' ');
}

/**
 * Al-Fatiha: die Spracherkennung lässt die Basmala (1:1) oft weg, wenn direkt
 * danach weiterrezitiert wird. Fehlt also NUR Vers 1:1 komplett und der Rest
 * wurde erkannt, wird 1:1 nicht als Fehler markiert, sondern neutral gelassen.
 */
function forgiveDroppedFatihaBasmala(result: AlignmentResult): AlignmentResult {
  const words = result.words;
  const verse1 = words.filter((w) => w.surah === 1 && w.verse === 1);
  if (verse1.length === 0 || verse1.length === words.length) return result;
  if (!verse1.every((w) => w.status === 'missing')) return result;
  const laterCorrect = words.some((w) => !(w.surah === 1 && w.verse === 1) && w.status === 'correct');
  if (!laterCorrect) return result;
  return {
    ...result,
    words: words.map((w) => (w.surah === 1 && w.verse === 1 ? { ...w, status: 'pending' as const } : w)),
    recitedCount: result.recitedCount - verse1.length,
  };
}

/** `cleanTranscript` + `alignRecitation` in one call. */
export function evaluateRecitation(
  reference: RefWord[],
  rawTranscript: string,
  options?: AlignOptions,
): RecitationEvaluation {
  const threshold = options?.threshold ?? WORD_MATCH_THRESHOLD;
  const cleanedTranscript = stripLeadingBasmala(reference, cleanTranscript(rawTranscript), threshold);
  const result = forgiveDroppedFatihaBasmala(alignRecitation(reference, cleanedTranscript, options));
  const wordCount = tokenize(cleanedTranscript).length;
  const nothingRecognized =
    wordCount === 0 || (result.correctCount === 0 && wordCount <= NOTHING_RECOGNIZED_MAX_WORDS);
  if (nothingRecognized && wordCount > 0) {
    // Do not show bogus 'wrong' marks for a hallucination: nothing was evaluated.
    const empty = alignRecitation(reference, '', options);
    return { ...empty, cleanedTranscript, nothingRecognized };
  }
  return { ...result, cleanedTranscript, nothingRecognized };
}

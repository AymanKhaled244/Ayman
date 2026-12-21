/**
 * Öffentliche API des Abgleichs (reines TypeScript, ohne React/native Module).
 *
 * Typischer Ablauf:
 *   const r = evaluateRecitation(getRefWords(s, from, to), whisperText);
 *   if (r.nothingRecognized) → Hinweis „Nichts erkannt“
 */
export {
  normalizeArabic,
  normalizeWord,
  tokenize,
  tokenizeDetailed,
  wordSimilarity,
  SKELETON_WEIGHT,
  SKELETON_MIN_LENGTH,
  type Token,
} from './normalize';
export {
  alignRecitation,
  WORD_MATCH_THRESHOLD,
  DEFAULT_ALIGN_COSTS,
  type AlignCosts,
  type AlignOptions,
} from './align';
export {
  cleanTranscript,
  HALLUCINATION_PHRASES,
  TRAILING_HALLUCINATIONS,
  LEADING_FORMULAS,
  TRAILING_FORMULAS,
  LOOP_MIN_REPEATS,
} from './hallucination';
export { evaluateRecitation, NOTHING_RECOGNIZED_MAX_WORDS, type RecitationEvaluation } from './evaluate';
export {
  updateLiveFeedback,
  uncuedMistakes,
  uncompletedCleanVerses,
  liveKey,
  DEFAULT_LIVE_FEEDBACK,
  INITIAL_LIVE_FEEDBACK,
  type LiveFeedbackOptions,
  type LiveFeedbackState,
  type LiveFeedbackUpdate,
  type LiveMistake,
} from './liveFeedback';

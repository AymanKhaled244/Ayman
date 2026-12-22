/** Öffentliche API des Abgleichs (reines TypeScript, ohne React/native Module). */
export { LiveAligner } from './liveAligner';
export {
  INITIAL_LIVE_FEEDBACK,
  uncompletedCleanVerses,
  uncuedMistakes,
  updateLiveFeedback,
  type LiveFeedbackState,
  type LiveFeedbackUpdate,
} from './liveFeedback';

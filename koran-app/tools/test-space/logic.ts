/**
 * Einstieg für das Bündel der Testseite (build.mjs → window.KoranLogic und dist/app/logic.cjs).
 *
 * Hier wird NICHTS nachprogrammiert: alles kommt direkt aus dem App-Quelltext (src/), damit die
 * Testseite genau so auswertet wie die App.
 */
export { BISMILLAH, getRefWords, getSurahs, getVerses } from '@/quran';
export { PAGE_COUNT, pageOf, pageParts } from '@/quran/pages';
export { CHUNK_MAX_MS, CHUNK_TAIL_MIN_MS, frameRms, isQuiet, msToSamples, planChunks, PCM_SAMPLE_RATE, samplesToMs } from '@/speech/pcm';
export { to16k } from '@/speech/resample';
export { LiveTranscriber, liveWaitMs } from '@/speech/liveTranscriber';
export { LiveAligner } from '@/recitation/liveAligner';
export { INITIAL_LIVE_FEEDBACK, updateLiveFeedback } from '@/recitation/liveFeedback';
export { hear, MIN_AUDIO_MS, recognizeRecitation, TOO_QUIET_RMS } from '@/recitation/acoustic/recognize';
export { emptyMessage, headline, nextStartVerse, RESULT_CAVEAT, summarizeResult, unheardText } from '@/state/recitationSession';
export { savedMistakes } from '@/recordings/logic';
export { wordAudioUrl } from '@/audio/urls';
export { TIMING_NOTE } from '@/audio/credits';
export { getReciter, knownReciterId, reciterLabel, reciterShortLabel, RECITER_GROUPS, RECITERS } from '@/audio/reciters';
export { verseWordCounts } from '@/audio/playback';
export { buildTimeline, highlightAt, verseStartMs } from '@/audio/segments';
export { sourceFor } from '@/audio/sources';
export { loadChapterTiming, pruneTimingCache } from '@/audio/timingCache';
export { verseMarker } from '@/state/format';
export { alignAcoustic, concatFrames, DEFAULT_ACOUSTIC_COSTS, foldPosteriors, pickVerseWindowByLetters } from '@/recitation/acoustic/alignAcoustic';
export { melFeatures } from '@/recitation/acoustic/features';
export { cutSilence } from '@/recitation/acoustic/silence';
export { frameLevels } from '@/recitation/acoustic/soundLook';
export { CTC_BLANK, CTC_CHARS, CTC_VOCAB_SIZE, SAMPLES_PER_FRAME } from '@/recitation/acoustic/vocab';
export { alignStrict } from '@/recitation/acoustic/recheck';
export { createEars } from '@/recitation/acoustic/earModels';
export { decodeFrames, encodeFrames } from '@/recitation/acoustic/fixtureCodec';
export { countTries, markMistakes } from '@/recitation/tries';

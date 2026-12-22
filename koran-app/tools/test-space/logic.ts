/**
 * Einstieg für das Bündel der Testseite (tools/test-space/build.mjs → dist/logic.js, window.KoranLogic).
 *
 * Hier wird NICHTS nachprogrammiert: alles kommt direkt aus dem App-Quelltext (src/),
 * damit die Testseite genau so erkennt und auswertet wie die App. Native Module
 * (whisper.rn, expo-*, react-native) ersetzt build.mjs durch leere Platzhalter –
 * aus whisper.ts werden nur reine Konstanten/Funktionen genutzt.
 */
export { getRefWords, getSurahs, getVerses, TANZIL_ATTRIBUTION } from '@/quran';
export { cleanTranscript, evaluateRecitation } from '@/recitation';
export { cleanTranscript as cleanChunkTranscript } from '@/speech/transcriptFilter';
export { frameRms, isAllSilence, msToSamples, planChunks, PCM_SAMPLE_RATE, samplesToMs } from '@/speech/pcm';
export { joinSegments, MIN_AUDIO_MS, TOO_QUIET_RMS, TRANSCRIBE_OPTIONS } from '@/speech/whisper';
export { nextStartVerse, pickVerseWindow, summarizeResult } from '@/state/recitationSession';
export { verseMarker } from '@/state/format';
export { alignAcoustic, concatFrames, DEFAULT_ACOUSTIC_COSTS, foldPosteriors, pickVerseWindowByLetters } from '@/recitation/acoustic/alignAcoustic';
export { melFeatures } from '@/recitation/acoustic/features';
export { cutSilence } from '@/recitation/acoustic/silence';
export { CTC_BLANK, CTC_CHARS, CTC_VOCAB_SIZE } from '@/recitation/acoustic/vocab';
export { checkWord, parseWord } from '@/recitation/acoustic/wordCheck';
export { alignStrict, SAMPLES_PER_FRAME } from '@/recitation/acoustic/recheck';
export { decodeFrames, encodeFrames } from '@/recitation/acoustic/fixtureCodec';

/**
 * Audio: Wort antippen und hören, ganze Suren von großen Scheichs, Wort für Wort mitlesen.
 *
 * Hier nur die reine Logik (ohne expo-audio) – die Hooks bitte direkt importieren:
 *   import { useRecitationPlayer } from '@/audio/useRecitationPlayer';
 *   import { useWordAudio } from '@/audio/useWordAudio';
 * Einbau-Anleitung: docs/audio-integration.md
 */
export {
  RECITERS,
  RECITER_GROUPS,
  DEFAULT_RECITER_ID,
  getReciter,
  isReciterId,
  reciterLabel,
  reciterShortLabel,
  type Reciter,
} from './reciters';
export { sourceFor, SOURCE_ORDER, type RecitationSource, type SourceId } from './sources';
export { wordAudioUrl, wordAudioUrlFromNumber } from './urls';
export {
  sourceToOurRange,
  ourToSourcePosition,
  sourceWordCount,
  wordAudioNumber,
  type WordRange,
} from './wordMap';
export {
  parseMp3quranTiming,
  parseQuranComTiming,
  buildTimeline,
  currentWordAt,
  currentVerseAt,
  highlightAt,
  sameHighlight,
  verseStartMs,
  verseWindow,
  wordSegmentFor,
  type ChapterTiming,
  type Highlight,
  type Timeline,
  type TimelineEntry,
  type VerseTiming,
  type WordSegment,
} from './segments';
export { loadChapterTiming, pruneTimingCache, defaultTimingDeps } from './timingCache';
export { AUDIO_MESSAGES, AudioError, type AudioErrorKind } from './errors';
export { claimAudio, releaseAudio, setRecordingActive, isRecordingActive } from './audioFocus';
export { PLAYBACK_RATES, formatRate, isWordInRange, verseWordCounts, type PlaybackRate } from './playback';
export { AUDIO_ATTRIBUTION, AUDIO_PRIVACY_NOTE, TIMING_NOTE, reciterCredits } from './credits';
export {
  FOLLOW_PAUSE_AFTER_SCROLL_MS,
  activeWordsFor,
  sameRange,
  shouldFollowVerse,
  soundingWordFor,
  verseNeedsScroll,
  longVerseScroll,
  verseOutOfView,
  wordAudioKey,
  type WordRangeTuple,
} from './verseHighlight';

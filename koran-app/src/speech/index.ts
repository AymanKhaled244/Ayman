/**
 * Öffentliche Schnittstelle der Spracherkennung (Task 4).
 * Alles hier ist sicher importierbar in Expo Go, Web und Jest – native Module
 * (whisper.rn, expo-audio, expo-file-system) werden erst bei Bedarf geladen.
 */
export {
  chooseModelTier,
  MODEL,
  MODEL_TIER,
  MODELS,
  type ModelSpec,
  type ModelTier,
} from './modelConfig';
export {
  decideModelState,
  downloadProgress,
  isModelPublished,
  verifyDownloadedFile,
  MESSAGES as MODEL_MESSAGES,
  type FileProbe,
  type ModelDecision,
  type ModelFilesProbe,
  type VerifyResult,
} from './modelLogic';
export { isSpeechSupported, unsupportedReason, UNSUPPORTED_MESSAGES } from './support';
export {
  cancelDownload,
  deleteModel,
  downloadModel,
  getModelState,
  useModelState,
  MODELS_DIR,
} from './model';
export {
  deleteRecording,
  meteringToLevel,
  openAppSettings,
  useRecitationRecorder,
  MAX_RECORDING_MS,
  RECORDER_MESSAGES,
  RECORDING_OPTIONS,
  type MicPermission,
  type RecitationRecorder,
  type RecitationRecorderOptions,
  type RecorderStatus,
} from './recorder';
export {
  abortLiveTranscription,
  prewarmWhisper,
  releaseWhisper,
  transcribe,
  transcribePcm,
  joinSegments,
  LIVE_TRANSCRIBE_OPTIONS,
  CONTEXT_OPTIONS,
  MIN_AUDIO_MS,
  TRANSCRIBE_OPTIONS,
  WHISPER_MESSAGES,
  type WhisperTranscribeOptions,
} from './whisper';
export { cleanTranscript } from './transcriptFilter';
export { createGrowingWavReader, type GrowingWavReader } from './liveAudio';
export {
  LiveTranscriber,
  DEFAULT_LIVE_CONFIG,
  type LiveStepResult,
  type LiveTranscriberConfig,
  type LiveTranscriberDeps,
} from './liveTranscriber';

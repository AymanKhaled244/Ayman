/**
 * Öffentliche Schnittstelle der Spracherkennung.
 * Alles hier ist sicher importierbar in Expo Go, Web und Jest – native Module
 * (quran-ear, expo-audio, expo-file-system) werden erst bei Bedarf geladen.
 */
export { EAR_MODELS, MODEL, MODELS } from './modelConfig';
export { totalBytes } from './modelLogic';
export { isSpeechSupported, unsupportedReason } from './support';
export { cancelDownload, deleteModel, downloadModel, getModelState, useModelState } from './model';
export { deleteRecording, deleteStrayRecordings, openAppSettings, useRecitationRecorder, type RecitationRecorder } from './recorder';
export { abortLive, hearLive, prewarmModel, recognizeRecording } from './letterModel';
export { createGrowingWavReader } from './liveAudio';
export { LiveTranscriber, liveWaitMs } from './liveTranscriber';

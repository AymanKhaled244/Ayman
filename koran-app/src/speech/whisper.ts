/**
 * Spracherkennung auf dem Gerät mit whisper.rn (whisper.cpp).
 *
 * `whisper.rn` wird NUR per `require` geladen und nur, wenn `isSpeechSupported()`
 * true ist. Ein statischer Import würde Expo Go, Web und Jest abstürzen lassen.
 * Die Aufnahme verlässt nie das Gerät.
 */
import { isSpeechSupported, unsupportedReason } from './support';
import { cleanTranscript } from './transcriptFilter';

// Laut Bauplan auch hier verfügbar (eigentlich in support.ts).
export { isSpeechSupported } from './support';

type FileSystemModule = typeof import('expo-file-system');

/*
 * Eigene Typen für den genutzten Teil von whisper.rn 0.7.x (siehe
 * node_modules/whisper.rn/src/NativeRNWhisper.ts und src/index.ts).
 * Grund: whisper.rn hat in package.json "exports" ohne "."-Eintrag, daher findet
 * TypeScript (moduleResolution "bundler") `import type … from 'whisper.rn'` nicht.
 * Metro löst `require('whisper.rn')` über das "react-native"-Feld auf.
 */

/** Optionen für `WhisperContext.transcribe` (Auszug aus whisper.rn `TranscribeOptions`). */
export interface WhisperTranscribeOptions {
  /** Gesprochene Sprache ('auto' = automatisch) */
  language?: string;
  /** Ins Englische übersetzen */
  translate?: boolean;
  /** Anzahl Threads (Standard: 2 bei 4 Kernen, sonst 4) */
  maxThreads?: number;
  /** Maximale Anzahl Text-Kontext-Tokens */
  maxContext?: number;
  /** Maximale Segmentlänge in Zeichen */
  maxLen?: number;
  /** Zeitstempel pro Token */
  tokenTimestamps?: boolean;
  /** Start-Temperatur beim Dekodieren */
  temperature?: number;
  /** Temperatur-Erhöhung bei Wiederholungsversuchen */
  temperatureInc?: number;
  /** Beam-Größe für Beam-Search */
  beamSize?: number;
  /** Anzahl bester Kandidaten */
  bestOf?: number;
  /** Start-Prompt */
  prompt?: string;
}

interface WhisperTranscribeResult {
  result: string;
  language: string;
  segments: Array<{ text: string; t0: number; t1: number }>;
  isAborted: boolean;
}

interface WhisperContext {
  transcribe(
    filePath: string,
    options?: WhisperTranscribeOptions,
  ): { stop: () => Promise<void>; promise: Promise<WhisperTranscribeResult> };
  release(): Promise<void>;
}

interface WhisperModule {
  initWhisper(options: {
    filePath: string;
    isBundleAsset?: boolean;
    useGpu?: boolean;
    useCoreMLIos?: boolean;
    useFlashAttn?: boolean;
  }): Promise<WhisperContext>;
}

/**
 * Optionen für `whisperContext.transcribe`. Der Orchestrator stimmt sie anhand
 * des Modell-Berichts (Task 3) ab. Geschwindigkeit ist in V1 zweitrangig →
 * Beam-Search für bessere Genauigkeit.
 */
export const TRANSCRIBE_OPTIONS: Readonly<WhisperTranscribeOptions> = {
  language: 'ar',
  translate: false,
  beamSize: 5,
  bestOf: 5,
  temperature: 0,
  temperatureInc: 0.2,
  tokenTimestamps: false,
  // maxThreads bewusst nicht gesetzt: whisper.rn wählt 2 (4 Kerne) bzw. 4 (mehr Kerne).
};

/** Optionen beim Laden des Modells. Metal (GPU) auf iOS; kein Core-ML-Encoder mitgeliefert. */
export const CONTEXT_OPTIONS = {
  useGpu: true,
  useCoreMLIos: false,
  useFlashAttn: false,
} as const;

/** Kürzere Aufnahmen werden gar nicht erst erkannt (Whisper halluziniert sonst). */
export const MIN_AUDIO_MS = 600;
/** iOS (AVAudioRecorder) schreibt einen bis zu 4 KB großen WAV-Kopf (inkl. FLLR-Füllblock). */
const WAV_HEADER_ALLOWANCE_BYTES = 4096;
/** 16 kHz · 16 bit · mono = 32 000 Bytes pro Sekunde */
const PCM_BYTES_PER_MS = 32;

export const WHISPER_MESSAGES = {
  loadFailed:
    'Das Sprachmodell konnte nicht geladen werden. Bitte lösche es in den Einstellungen und lade es neu.',
  transcribeFailed: 'Die Auswertung der Aufnahme ist fehlgeschlagen. Bitte versuche es noch einmal.',
} as const;

let whisperModule: WhisperModule | null = null;
let fsModule: FileSystemModule | null = null;
let cachedContext: { modelPath: string; promise: Promise<WhisperContext> } | null = null;
/** whisper.cpp-Kontexte sind nicht für parallele Läufe gedacht → alles nacheinander. */
let queue: Promise<unknown> = Promise.resolve();

function loadWhisper(): WhisperModule {
  if (!isSpeechSupported()) {
    throw new Error(unsupportedReason());
  }
  if (!whisperModule) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    whisperModule = require('whisper.rn') as WhisperModule;
  }
  return whisperModule;
}

function loadFs(): FileSystemModule {
  if (!fsModule) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    fsModule = require('expo-file-system') as FileSystemModule;
  }
  return fsModule;
}

/** "file:///a%20b/x.wav" → "/a b/x.wav" (whisper.cpp braucht einen echten Pfad). */
export function toNativePath(uriOrPath: string): string {
  if (!uriOrPath.startsWith('file://')) return uriOrPath;
  const path = uriOrPath.slice('file://'.length);
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}

async function getContext(modelPath: string): Promise<WhisperContext> {
  const path = toNativePath(modelPath);
  if (cachedContext && cachedContext.modelPath === path) {
    return cachedContext.promise;
  }
  if (cachedContext) {
    const old = cachedContext.promise;
    cachedContext = null;
    await old.then((ctx) => ctx.release()).catch(() => undefined);
  }
  const { initWhisper } = loadWhisper();
  const promise = initWhisper({ filePath: path, ...CONTEXT_OPTIONS });
  cachedContext = { modelPath: path, promise };
  try {
    return await promise;
  } catch (error) {
    if (cachedContext?.promise === promise) cachedContext = null;
    if (__DEV__) console.warn('[speech] initWhisper fehlgeschlagen', error);
    throw new Error(WHISPER_MESSAGES.loadFailed);
  }
}

/** Ist die WAV-Datei zu kurz für eine sinnvolle Erkennung? (null = unbekannt) */
function isRecordingTooShort(wavUri: string): boolean | null {
  try {
    const { File } = loadFs();
    const file = new File(wavUri);
    if (!file.exists) return null;
    const size = file.size;
    if (typeof size !== 'number' || size <= 0) return true;
    return size < WAV_HEADER_ALLOWANCE_BYTES + MIN_AUDIO_MS * PCM_BYTES_PER_MS;
  } catch {
    return null;
  }
}

function isEmptyAudioError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  // whisper.rn meldet leere/abgebrochene Aufnahmen so (siehe cpp/jsi/RNWhisperJSI.cpp).
  return /missing data chunk|Invalid WAV file/i.test(message);
}

export interface TranscribeOverrides {
  /** Optionaler Start-Prompt, z. B. die Basmala, um den Stil zu lenken. */
  prompt?: string;
}

/**
 * Erkennt die Rezitation in einer WAV-Datei (16 kHz, mono, 16 bit).
 * Gibt den bereinigten arabischen Text zurück; '' bedeutet "Nichts erkannt".
 * Wirft einen Fehler mit deutscher Meldung, wenn das Modell nicht lädt.
 */
export function transcribe(
  wavUri: string,
  modelPath: string,
  overrides?: TranscribeOverrides,
): Promise<string> {
  return enqueue(async () => {
    loadWhisper(); // wirft mit deutscher Meldung, falls nicht unterstützt

    if (isRecordingTooShort(wavUri) === true) return '';

    const context = await getContext(modelPath);
    const options: WhisperTranscribeOptions = { ...TRANSCRIBE_OPTIONS };
    if (overrides?.prompt) options.prompt = overrides.prompt;

    try {
      const { promise } = context.transcribe(toNativePath(wavUri), options);
      const result = await promise;
      if (result.isAborted) return '';
      return cleanTranscript(result.result);
    } catch (error) {
      if (isEmptyAudioError(error)) return '';
      if (__DEV__) console.warn('[speech] transcribe fehlgeschlagen', error);
      throw new Error(WHISPER_MESSAGES.transcribeFailed);
    }
  });
}

/** Gibt den geladenen Whisper-Kontext frei (z. B. vor dem Löschen des Modells). */
export function releaseWhisper(): Promise<void> {
  return enqueue(async () => {
    const current = cachedContext;
    cachedContext = null;
    if (!current) return;
    await current.promise.then((ctx) => ctx.release()).catch(() => undefined);
  });
}

/**
 * Spracherkennung auf dem Gerät mit whisper.rn (whisper.cpp).
 *
 * `whisper.rn` wird NUR per `require` geladen und nur, wenn `isSpeechSupported()`
 * true ist. Ein statischer Import würde Expo Go, Web und Jest abstürzen lassen.
 * Die Aufnahme verlässt nie das Gerät.
 */
import { isSpeechSupported, unsupportedReason } from './support';
import { createGrowingWavReader } from './liveAudio';
import { isAllSilence, msToSamples, planChunks } from './pcm';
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
  /** Rohes PCM: 16 kHz, mono, signed 16 bit little-endian (whisper.rn 0.7: `decodePcm16`). */
  transcribeData(
    data: ArrayBuffer,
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
 * Optionen für die genaue Auswertung nach dem Stopp. Werte aus dem Modell-Bericht
 * (tools/model/REPORT.md): Greedy war genauso gut wie Beam 5 (1,2 % vs. 1,5 %
 * Wortfehler) und schneller. KEIN Start-Prompt – mit dem erwarteten Vers als Prompt
 * brach die Genauigkeit ein (29 % Fehler), schon die Basmala als Prompt erzeugt
 * bei Stille „الرحمن الرحمن …“. Temperatur-Wiederholungen bleiben an (Standard).
 */
export const TRANSCRIBE_OPTIONS: Readonly<WhisperTranscribeOptions> = {
  language: 'ar',
  translate: false,
  temperature: 0,
  temperatureInc: 0.2,
  maxLen: 0,
  tokenTimestamps: false,
  // maxThreads bewusst nicht gesetzt: whisper.rn wählt 2 (4 Kerne) bzw. 4 (mehr Kerne).
};

/**
 * Schnelle Einstellungen für die Live-Erkennung während der Aufnahme: keine
 * Temperatur-Wiederholungen (die bei Stille sehr langsam werden).
 */
export const LIVE_TRANSCRIBE_OPTIONS: Readonly<WhisperTranscribeOptions> = {
  language: 'ar',
  translate: false,
  temperature: 0,
  temperatureInc: 0,
  bestOf: 1,
  maxLen: 0,
  tokenTimestamps: false,
};

/**
 * Text aus den Segmenten zusammensetzen. NICHT `result.result` nutzen: whisper.rn
 * klebt die Segmente ohne Leerzeichen aneinander, und bei den Koran-Modellen
 * beginnen Segmente nicht immer mit Leerzeichen → „بِإِذْنِهِيَعْلَمُ“.
 */
export function joinSegments(result: Pick<WhisperTranscribeResult, 'result' | 'segments'>): string {
  if (!Array.isArray(result.segments) || result.segments.length === 0) return result.result ?? '';
  return result.segments
    .map((seg) => (seg.text ?? '').trim())
    .filter(Boolean)
    .join(' ');
}

/** Optionen beim Laden des Modells. Metal (GPU) auf iOS; kein Core-ML-Encoder mitgeliefert. */
export const CONTEXT_OPTIONS = {
  useGpu: true,
  useCoreMLIos: false,
  useFlashAttn: false,
} as const;

/** Lauter als das (Int16-RMS je 20 ms) wird in einer Aufnahme nie → „Nichts erkannt“. Sprache liegt meist > 1000. */
export const TOO_QUIET_RMS = 300;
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

/**
 * Erkennt die Rezitation in einer WAV-Datei (16 kHz, mono, 16 bit).
 * Lange Aufnahmen werden an Atempausen in Stücke ≤ 28 s zerlegt (siehe
 * `planChunks`), jedes Stück einzeln erkannt und der Text zusammengefügt.
 * Gibt den bereinigten arabischen Text zurück; '' bedeutet "Nichts erkannt".
 * Wirft einen Fehler mit deutscher Meldung, wenn das Modell nicht lädt.
 */
export function transcribe(wavUri: string, modelPath: string): Promise<string> {
  return enqueue(async () => {
    loadWhisper(); // wirft mit deutscher Meldung, falls nicht unterstützt

    if (isRecordingTooShort(wavUri) === true) return '';

    const context = await getContext(modelPath);

    let samples: Int16Array;
    try {
      const reader = createGrowingWavReader(wavUri);
      try {
        samples = await reader.readNew();
      } finally {
        reader.close();
      }
    } catch (error) {
      if (__DEV__) console.warn('[speech] WAV lesen fehlgeschlagen', error);
      throw new Error(WHISPER_MESSAGES.transcribeFailed);
    }
    if (samples.length < msToSamples(MIN_AUDIO_MS)) return '';
    // Ganz leise Aufnahme → gar nicht erst erkennen (Whisper erfindet sonst Wörter).
    if (isAllSilence(samples, TOO_QUIET_RMS)) return '';

    const texts: string[] = [];
    try {
      for (const [start, end] of planChunks(samples)) {
        const piece = samples.slice(start, end);
        if (piece.length < msToSamples(MIN_AUDIO_MS)) continue;
        const { promise } = context.transcribeData(piece.buffer, { ...TRANSCRIBE_OPTIONS });
        const result = await promise;
        if (result.isAborted) return '';
        const text = cleanTranscript(joinSegments(result));
        if (text) texts.push(text);
      }
    } catch (error) {
      if (isEmptyAudioError(error)) return '';
      if (__DEV__) console.warn('[speech] transcribe fehlgeschlagen', error);
      throw new Error(WHISPER_MESSAGES.transcribeFailed);
    }
    return texts.join(' ');
  });
}

/**
 * Lädt das Modell schon vorab (z. B. beim Öffnen von „Üben“), damit die erste
 * Live-Rückmeldung nicht auf das Laden warten muss. Fehler werden ignoriert –
 * sie zeigen sich dann beim eigentlichen Erkennen mit deutscher Meldung.
 */
export function prewarmWhisper(modelPath: string): void {
  if (!isSpeechSupported()) return;
  enqueue(() => getContext(modelPath)).catch(() => undefined);
}

/** Stopp-Funktion der gerade laufenden Live-Erkennung (falls eine läuft). */
let liveAbort: (() => Promise<void>) | null = null;
/** Erhöht sich bei jedem Abbruch → wartende Live-Aufträge laufen gar nicht erst. */
let liveGeneration = 0;

/**
 * Live-Erkennung eines PCM-Abschnitts (16 kHz, mono, 16 bit) während der Aufnahme.
 * Läuft in derselben Warteschlange wie `transcribe`. Gibt bereinigten Text zurück.
 */
export function transcribePcm(samples: Int16Array, modelPath: string): Promise<string> {
  const generation = liveGeneration;
  return enqueue(async () => {
    loadWhisper();
    if (generation !== liveGeneration) return '';
    if (samples.length < (MIN_AUDIO_MS * PCM_BYTES_PER_MS) / 2) return '';
    const context = await getContext(modelPath);
    if (generation !== liveGeneration) return '';
    const copy = new Int16Array(samples.length);
    copy.set(samples);
    try {
      const { stop, promise } = context.transcribeData(copy.buffer, { ...LIVE_TRANSCRIBE_OPTIONS });
      liveAbort = stop;
      const result = await promise;
      if (result.isAborted) return '';
      return cleanTranscript(joinSegments(result));
    } catch (error) {
      if (__DEV__) console.warn('[speech] Live-Erkennung fehlgeschlagen', error);
      throw new Error(WHISPER_MESSAGES.transcribeFailed);
    } finally {
      liveAbort = null;
    }
  });
}

/**
 * Bricht die laufende und alle wartenden Live-Erkennungen ab (z. B. beim Stopp,
 * damit die genaue Auswertung sofort starten kann). Fehler werden ignoriert.
 */
export function abortLiveTranscription(): void {
  liveGeneration++;
  const stop = liveAbort;
  liveAbort = null;
  if (stop) stop().catch(() => undefined);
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

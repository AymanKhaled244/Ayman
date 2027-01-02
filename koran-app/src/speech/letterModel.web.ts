/** Web-Fassung von `letterModel.ts`: gleiche Schnittstelle, gerechnet wird in `web/engine.ts`. */
import type { LiveFrames } from '@/recitation/liveAligner';
import { EAR_NAMES, type EarName } from '@/recitation/acoustic/ears';
import { hear, recognizeRecitation, type RecognizeInput, type RecognizeOutcome } from '@/recitation/acoustic/recognize';

import { createGrowingWavReader } from './liveAudio';
import { muteStart } from './pcm';
import * as engine from './web/engine';

export const RECOGNITION_MESSAGES = {
  loadFailed: 'Das Sprachmodell konnte nicht geladen werden. Bitte lösche es in den Einstellungen und lade es neu.',
  failed: 'Die Auswertung der Aufnahme ist fehlgeschlagen. Bitte versuche es noch einmal.',
} as const;

/** `muteMs`: So lange ist am Anfang der Startton zu hören und wird ausgeblendet. */
type EvaluationOptions = Pick<RecognizeInput, 'surah' | 'startVerse' | 'cancelled' | 'onProgress'> & { muteMs?: number };

async function load(): Promise<void> {
  try {
    await engine.startEngine();
  } catch {
    throw new Error(RECOGNITION_MESSAGES.loadFailed);
  }
}

export async function recognizeRecording(wavUri: string, _modelPath: string, { muteMs = 0, ...options }: EvaluationOptions): Promise<RecognizeOutcome> {
  await load();
  const reader = createGrowingWavReader(wavUri);
  const samples = muteStart(await reader.readNew().finally(() => reader.close()), muteMs);
  const input: RecognizeInput = { ...options, samples, letters: engine.letters };
  if (!engine.isLight()) {
    const ears = Object.fromEntries(EAR_NAMES.map((name) => [name, (pcm: Int16Array) => engine.ear(name, pcm)])) as Record<
      EarName,
      (pcm: Int16Array) => ReturnType<typeof engine.ear>
    >;
    try {
      return await recognizeRecitation({ ...input, ears });
    } catch {
      // Meist zu wenig Speicher: frisch starten und ohne Aussprache-Modelle auswerten.
      engine.stopEngine();
      await load();
    }
  }
  try {
    return await recognizeRecitation(input);
  } catch {
    throw new Error(RECOGNITION_MESSAGES.failed);
  }
}

export function prewarmModel(_modelPath: string): void {
  void engine
    .areModelsCached()
    .then((cached) => (cached ? engine.startEngine() : undefined))
    .catch(() => undefined);
}

let liveGeneration = 0;

export async function hearLive(samples: Int16Array, _modelPath: string): Promise<LiveFrames> {
  const generation = liveGeneration;
  await load();
  const skip = generation !== liveGeneration;
  const { audio, pcm } = await hear(skip ? async () => ({ frames: 0, logProbs: new Float32Array(0) }) : engine.letters, samples);
  return { ...audio, pcm };
}

export function abortLive(): void {
  liveGeneration++;
}

export function releaseModel(): Promise<void> {
  engine.stopEngine();
  return Promise.resolve();
}

/**
 * Spracherkennung auf dem Gerät: Buchstaben-Modell und drei Aussprache-Modelle im eigenen Modul `quran-ear`.
 * Live hört nur das Buchstaben-Modell; die Aussprache-Modelle kommen erst bei der Auswertung dazu und gehen wieder,
 * wenn die App in den Hintergrund kommt.
 * Die Aufnahme verlässt nie das Gerät.
 */
import { AppState } from 'react-native';

import type { LiveFrames } from '@/recitation/liveAligner';
import { createEars, type RunEar } from '@/recitation/acoustic/earModels';
import { EAR_NAMES, type EarName } from '@/recitation/acoustic/ears';
import { hear, recognizeRecitation, type RecognizeInput, type RecognizeOutcome } from '@/recitation/acoustic/recognize';

import * as quranEar from '../../modules/quran-ear';
import { createGrowingWavReader } from './liveAudio';
import { muteStart } from './pcm';
import { EAR_MODELS } from './modelConfig';
import { isSpeechSupported, unsupportedReason } from './support';

export const RECOGNITION_MESSAGES = {
  loadFailed:
    'Das Sprachmodell konnte nicht geladen werden. Bitte lösche es in den Einstellungen und lade es neu.',
  failed: 'Die Auswertung der Aufnahme ist fehlgeschlagen. Bitte versuche es noch einmal.',
} as const;

/** Laden, Anhören und Freigeben laufen nacheinander, sonst verschwindet das Modell unter einem laufenden Auftrag. */
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}

async function load(modelPath: string): Promise<void> {
  if (!isSpeechSupported()) throw new Error(unsupportedReason());
  try {
    await quranEar.loadModel(modelPath);
  } catch (error) {
    if (__DEV__) console.warn('[speech] Modell laden fehlgeschlagen', error);
    throw new Error(RECOGNITION_MESSAGES.loadFailed);
  }
}

async function letters(pcm: Int16Array): Promise<quranEar.Letters> {
  try {
    return await quranEar.letters(pcm);
  } catch (error) {
    if (__DEV__) console.warn('[speech] Erkennung fehlgeschlagen', error);
    throw new Error(RECOGNITION_MESSAGES.failed);
  }
}

type Ears = ReturnType<typeof createEars>;

/** Ein Aussprache-Modell ist ausgefallen; die Auswertung geht auch ohne. */
class EarFailed extends Error {}

const forEachEar = <T>(make: (name: EarName) => T): Record<EarName, T> => ({
  muaalem: make('muaalem'),
  tajweed: make('tajweed'),
  tilawa: make('tilawa'),
});

let evaluating = 0;
let watchingAppState = false;

/**
 * Im Hintergrund beendet Android zuerst Apps mit viel Speicher. Die Aussprache-Modelle sind nach ein paar Sekunden
 * wieder geladen; das Buchstaben-Modell bleibt, weil eine Aufnahme gleich darauf wartet. Eine laufende Auswertung behält alle.
 */
function releaseEarsInBackground(): void {
  if (evaluating > 0 || AppState.currentState !== 'background') return;
  void enqueue(() => quranEar.releaseEars()).catch(() => undefined);
}

/** Alle Aussprache-Modelle, oder `undefined`, wenn eines nicht lädt (z. B. zu wenig Speicher). */
async function loadEars(modelPath: string): Promise<Ears | undefined> {
  // Alle Modelle liegen im selben Ordner.
  const folder = modelPath.slice(0, modelPath.lastIndexOf('/') + 1);
  try {
    for (const name of EAR_NAMES) await quranEar.loadEar(name, folder + EAR_MODELS[name].fileName);
  } catch (error) {
    if (__DEV__) console.warn('[speech] Aussprache-Modell laden fehlgeschlagen, es geht ohne weiter', error);
    return undefined;
  }
  const ears = createEars(
    forEachEar((name): RunEar => ({ data, frames }) => enqueue(() => quranEar.runEar(name, data, frames))),
  );
  return forEachEar((name): Ears[EarName] => async (pcm) => {
    try {
      return await ears[name](pcm);
    } catch (error) {
      throw new EarFailed(`${name}: ${(error as Error).message}`);
    }
  });
}

/** `muteMs`: So lange ist am Anfang der Startton zu hören und wird ausgeblendet. */
type EvaluationOptions = Pick<RecognizeInput, 'surah' | 'startVerse' | 'cancelled' | 'onProgress'> & { muteMs?: number };

/** Wertet eine fertige WAV-Aufnahme aus (16 kHz, mono, 16 bit). Wirft Fehler mit deutscher Meldung. */
export async function recognizeRecording(wavUri: string, modelPath: string, options: EvaluationOptions): Promise<RecognizeOutcome> {
  if (!watchingAppState) {
    watchingAppState = true;
    AppState.addEventListener('change', releaseEarsInBackground);
  }
  evaluating++;
  try {
    return await evaluate(wavUri, modelPath, options);
  } finally {
    evaluating--;
    releaseEarsInBackground();
  }
}

async function evaluate(wavUri: string, modelPath: string, { muteMs = 0, ...options }: EvaluationOptions): Promise<RecognizeOutcome> {
  await enqueue(() => load(modelPath));
  let samples: Int16Array;
  const reader = createGrowingWavReader(wavUri);
  try {
    samples = muteStart(await reader.readNew(), muteMs);
  } catch (error) {
    if (__DEV__) console.warn('[speech] WAV lesen fehlgeschlagen', error);
    throw new Error(RECOGNITION_MESSAGES.failed);
  } finally {
    reader.close();
  }
  const input: RecognizeInput = { ...options, samples, letters: (pcm) => enqueue(() => letters(pcm)) };
  const ears = await enqueue(() => loadEars(modelPath));
  try {
    return await recognizeRecitation({ ...input, ears });
  } catch (error) {
    if (!(error instanceof EarFailed)) throw error;
    if (__DEV__) console.warn('[speech] Aussprache-Modell ausgefallen, neue Auswertung ohne', error);
    return recognizeRecitation(input);
  }
}

/**
 * Lädt das Modell schon vorab (z. B. beim Öffnen von „Üben“), damit die erste
 * Rückmeldung nicht auf das Laden warten muss. Fehler werden ignoriert –
 * sie zeigen sich dann beim eigentlichen Erkennen mit deutscher Meldung.
 */
export function prewarmModel(modelPath: string): void {
  if (isSpeechSupported()) enqueue(() => load(modelPath)).catch(() => undefined);
}

/** Erhöht sich bei jedem Abbruch → wartende Live-Aufträge laufen gar nicht erst. */
let liveGeneration = 0;

/** Hört während der Aufnahme einen Abschnitt an und liefert den Ton ohne Stille mit. Nach `abortLive()` kommen 0 Rahmen zurück. */
export function hearLive(samples: Int16Array, modelPath: string): Promise<LiveFrames> {
  const generation = liveGeneration;
  return enqueue(async () => {
    await load(modelPath);
    const skip = generation !== liveGeneration;
    const { audio, pcm } = await hear(skip ? async () => ({ frames: 0, logProbs: new Float32Array(0) }) : letters, samples);
    return { ...audio, pcm };
  });
}

/** Verwirft wartende Live-Aufträge (z. B. beim Stopp, damit die genaue Auswertung sofort starten kann). */
export function abortLive(): void {
  liveGeneration++;
}

/** Gibt alle geladenen Modelle frei (z. B. vor dem Löschen der Datei). */
export function releaseModel(): Promise<void> {
  return enqueue(() => quranEar.releaseModel());
}

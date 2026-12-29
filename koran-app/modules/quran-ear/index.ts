/**
 * Lokales Expo-Modul: Buchstaben-Modell (Mel-Merkmale + ONNX), drei Aussprache-Modelle und Aufnahme, alles nativ im Hintergrund.
 * In Expo Go, im Web und in Jest fehlt das native Modul → isAvailable() ist false.
 */
import { requireOptionalNativeModule } from 'expo';

export interface Letters {
  frames: number;
  /** [frames * 63], Log-Wahrscheinlichkeiten */
  logProbs: Float32Array;
}

export type EarName = 'muaalem' | 'tajweed' | 'tilawa';

export interface EarOutput {
  frames: number;
  classes: number;
  /** [frames * classes] */
  logProbs: Float32Array;
}

export interface RecordingState {
  recording: boolean;
  durationMs: number;
  /** −160 … 0 */
  meteringDb: number;
}

interface QuranEarNative {
  loadModel(path: string): Promise<void>;
  releaseModel(): Promise<void>;
  /** Int16-Bytes → Float32-Bytes (die Länge ergibt die Rahmenzahl) */
  letters(pcm: Uint8Array): Promise<ArrayBuffer>;
  // fehlen in älteren installierten Versionen
  loadEar?(name: string, path: string): Promise<void>;
  /** Float32-Bytes → int32 Rahmen, int32 Klassen, Float32-Bytes */
  runEar?(
    name: string,
    features: Uint8Array,
    shape: number[],
    input: string,
    output: string,
    intInput: string | null,
    intValue: number,
  ): Promise<ArrayBuffer>;
  releaseEars?(): Promise<void>;
  // nur Android
  startRecording?(path: string): Promise<void>;
  stopRecording?(): Promise<void>;
  recordingState?(): RecordingState;
}

const LETTERS = 63;
const MELS = 80;
interface EarSpec {
  input: string;
  output: string;
  shape: (frames: number) => number[];
  /** weiterer int64-Eingang mit einem einzigen Wert */
  int?: { name: string; value: (frames: number) => number };
}
/** Ein- und Ausgang der Aussprache-Modelle. */
const EARS: Record<EarName, EarSpec> = {
  muaalem: { input: 'features', output: 'log_probs', shape: (frames) => [1, MELS, frames], int: { name: 'lengths', value: (frames) => frames } },
  // riwaya 0 = Hafs
  tajweed: { input: 'mel', output: 'logprobs', shape: (frames) => [1, MELS, frames], int: { name: 'riwaya', value: () => 0 } },
  tilawa: { input: 'fbank_all', output: 'log_probs', shape: (frames) => [frames, MELS] },
};
const native = requireOptionalNativeModule<QuranEarNative>('QuranEar');

function module(): QuranEarNative {
  if (!native) throw new Error('Die Spracherkennung ist in dieser Umgebung nicht verfügbar.');
  return native;
}

/** "file:///…" oder Pfad → Pfad */
function toPath(uriOrPath: string): string {
  return uriOrPath.startsWith('file://') ? decodeURIComponent(uriOrPath.slice('file://'.length)) : uriOrPath;
}

/** Expo stellt nativen Fehlern technische Sätze voran; übrig bleibt die eigentliche Meldung. */
async function readable<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (error) {
    throw new Error(String((error as Error).message).split('Caused by: ').pop());
  }
}

export function isAvailable(): boolean {
  return native !== null;
}

/** Lädt die ONNX-Datei. Mehrfachaufruf mit gleichem Pfad ist gratis. Wirft bei Fehler. */
export async function loadModel(uriOrPath: string): Promise<void> {
  await readable(module().loadModel(toPath(uriOrPath)));
}

/** Gibt das Buchstaben-Modell und die Aussprache-Modelle frei. */
export async function releaseModel(): Promise<void> {
  await native?.releaseModel();
}

/** Gibt nur die Aussprache-Modelle frei; das Buchstaben-Modell bleibt geladen. */
export async function releaseEars(): Promise<void> {
  await native?.releaseEars?.();
}

/** PCM 16 kHz mono, Stille schon gekürzt. Zu kurz (< 20 Mel-Rahmen) → { frames: 0, logProbs: leer }. */
export async function letters(pcm: Int16Array): Promise<Letters> {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const logProbs = new Float32Array(await readable(module().letters(bytes)));
  return { frames: logProbs.length / LETTERS, logProbs };
}

/** Lädt ein Aussprache-Modell. Mehrfachaufruf mit gleichem Pfad ist gratis. Wirft bei Fehler. */
export async function loadEar(name: EarName, uriOrPath: string): Promise<void> {
  const { loadEar: load } = module();
  if (!load) throw new Error('Diese App-Version kennt die Aussprache-Modelle noch nicht.');
  await readable(load(name, toPath(uriOrPath)));
}

/** Rechnet ein geladenes Aussprache-Modell; `features` wie in `earFeatures.ts`: Tilawa [frames][80], die anderen [80][frames]. */
export async function runEar(name: EarName, features: Float32Array, frames: number): Promise<EarOutput> {
  const { runEar: run } = module();
  if (!run) throw new Error('Diese App-Version kennt die Aussprache-Modelle noch nicht.');
  const { input, output, shape, int } = EARS[name];
  const bytes = new Uint8Array(features.buffer, features.byteOffset, features.byteLength);
  const out = await readable(run(name, bytes, shape(frames), input, output, int?.name ?? null, int?.value(frames) ?? 0));
  const [outFrames, classes] = new Int32Array(out, 0, 2);
  return { frames: outFrames, classes, logProbs: new Float32Array(out, 8) };
}

/** Nur Android: nimmt fortlaufend in eine WAV-Datei auf (16 kHz mono 16 bit), die dabei schon lesbar ist. */
export async function startRecording(uriOrPath: string): Promise<void> {
  const { startRecording: start } = module();
  if (!start) throw new Error('Diese Aufnahme gibt es nur auf Android.');
  await readable(start(toPath(uriOrPath)));
}

/** Beendet die Aufnahme und schreibt den WAV-Kopf fertig. Ohne laufende Aufnahme passiert nichts. */
export async function stopRecording(): Promise<void> {
  await native?.stopRecording?.();
}

/** Nach einem Anruf oder Lesefehler ist recording false; die Datei bleibt bis dahin gültig. */
export function recordingState(): RecordingState {
  return native?.recordingState?.() ?? { recording: false, durationMs: 0, meteringDb: -160 };
}

/**
 * Lokales Expo-Modul: Buchstaben-Modell (Mel-Merkmale + ONNX) und Aufnahme, beides nativ im Hintergrund.
 * In Expo Go, im Web und in Jest fehlt das native Modul → isAvailable() ist false.
 */
import { requireOptionalNativeModule } from 'expo';

export interface Letters {
  frames: number;
  /** [frames * 63], Log-Wahrscheinlichkeiten */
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
  // nur Android
  startRecording?(path: string): Promise<void>;
  stopRecording?(): Promise<void>;
  recordingState?(): RecordingState;
}

const LETTERS = 63;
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

export async function releaseModel(): Promise<void> {
  await native?.releaseModel();
}

/** PCM 16 kHz mono, Stille schon gekürzt. Zu kurz (< 20 Mel-Rahmen) → { frames: 0, logProbs: leer }. */
export async function letters(pcm: Int16Array): Promise<Letters> {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const logProbs = new Float32Array(await readable(module().letters(bytes)));
  return { frames: logProbs.length / LETTERS, logProbs };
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

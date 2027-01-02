/**
 * Spracherkennung im Browser (Web-Fassung der App): dieselben vier Modelle mit ONNX Runtime (WebAssembly) in einem Worker.
 * Worker und WebAssembly liegen unter `/engine/`, gebaut von tools/web-app/build.mjs. Nichts verlässt das Gerät.
 */
import type { Letters } from '../../../modules/quran-ear';
import type { EarName } from '@/recitation/acoustic/ears';
import type { EarHeard } from '@/recitation/acoustic/ctc';

import { EAR_MODELS, MODEL } from '../modelConfig';

const LOCAL = typeof location !== 'undefined' && new URLSearchParams(location.search).get('modellquelle') === 'lokal';
/** Reihenfolge wie im Worker: das Buchstaben-Modell zuerst. */
const FILES = [
  { name: 'letters', spec: MODEL },
  { name: 'muaalem', spec: EAR_MODELS.muaalem },
  { name: 'tilawa', spec: EAR_MODELS.tilawa },
  { name: 'tajweed', spec: EAR_MODELS.tajweed },
].map(({ name, spec }) => ({ name, size: spec.sizeBytes, sha256: spec.sha256, url: LOCAL ? `${location.origin}/models/${spec.fileName}` : spec.url }));

const CACHE_NAME = 'koran-models-v1'; // wie in letter-worker.js
export const WEB_MODEL_PATH = 'web';

/**
 * Beendet iOS die Seite beim Rechnen (zu wenig Speicher), lädt sie sich ohne Meldung neu. Darum steht beim Rechnen ein Zeichen
 * im Speicher. Ist es beim nächsten Start noch da, war das ein Absturz: eine Woche lang nur ein Kern und nur das Buchstaben-Modell.
 */
const BUSY = 'koran.computing';
const CRASHED = 'koran.crashedAt';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function remember(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // privater Tab
  }
}
function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

let computing = false;
const markComputing = (on: boolean): void => {
  computing = on;
  remember(BUSY, on && !document.hidden ? '1' : null);
};
let light = false;
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (recall(BUSY)) remember(CRASHED, String(Date.now()));
  remember(BUSY, null);
  light = Date.now() - Number(recall(CRASHED) ?? 0) < WEEK_MS;
  document.addEventListener('visibilitychange', () => markComputing(computing));
  window.addEventListener('pagehide', () => remember(BUSY, null));
}

/** Sparmodus: nur das Buchstaben-Modell, weil das Gerät zu wenig Speicher hatte. */
export const isLight = (): boolean => light;
const wanted = () => (light ? FILES.slice(0, 1) : FILES);

type Message =
  | { type: 'progress'; phase: 'download' | 'init'; loaded: number }
  | { type: 'ready'; threads: number; lettersOnly?: boolean }
  | { type: 'threads-failed'; bytes: Record<string, Uint8Array> }
  | { type: 'result'; id: number; frames: number; logProbs: Float32Array; classes?: number }
  | { type: 'error'; id?: number; message: string };

let worker: Worker | null = null;
let starting: Promise<void> | null = null;
let ready = false;
let careful = false;
let nextId = 1;
const pending = new Map<number, { resolve: (m: Extract<Message, { type: 'result' }>) => void; reject: (e: Error) => void }>();

export async function areModelsCached(): Promise<boolean> {
  if (ready) return true;
  try {
    const cache = await caches.open(CACHE_NAME);
    for (const { url } of wanted()) if (!(await cache.match(url))) return false;
    return true;
  } catch {
    return false;
  }
}

export async function deleteCachedModels(): Promise<void> {
  stopEngine();
  await caches.delete(CACHE_NAME).catch(() => false);
}

export function stopEngine(): void {
  worker?.terminate();
  worker = null;
  ready = false;
  starting = null;
  for (const p of pending.values()) p.reject(new Error('beendet'));
  pending.clear();
  markComputing(false);
}

function threads(): number {
  if (!window.crossOriginIsolated || careful || light) return 1;
  // Zwei wie in der Android-App: Mehr Kerne warten aufeinander, sobald einer beschäftigt ist.
  return Math.min(navigator.hardwareConcurrency || 2, 2);
}

/** Startet den Rechenkern und lädt fehlende Modelle. `onProgress`: Anteil 0 bis 1 beim Herunterladen. */
export function startEngine(onProgress?: (share: number) => void): Promise<void> {
  if (ready) return Promise.resolve();
  starting ??= run(threads(), undefined, onProgress).then(
    () => {
      ready = true;
    },
    (e) => {
      stopEngine();
      throw e;
    },
  );
  return starting;
}

async function run(count: number, bytes: Record<string, Uint8Array> | undefined, onProgress?: (share: number) => void): Promise<void> {
  worker?.terminate();
  const packed = await fetch('/engine/ort.txt');
  if (!packed.ok) throw new Error('Der Rechen-Teil ist gerade nicht erreichbar. Versuch es gleich nochmal.');
  const bytesGz = Uint8Array.from(atob(await packed.text()), (c) => c.charCodeAt(0));
  const wasmBinary = await new Response(new Blob([bytesGz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mine = new Worker('/engine/letter-worker.js', { type: 'module' });
  worker = mine;
  markComputing(true);
  const total = wanted().reduce((n, m) => n + m.size, 0);
  const again = await new Promise<Record<string, Uint8Array> | null>((resolve, reject) => {
    mine.onmessage = ({ data: m }: MessageEvent<Message>) => {
      if (m.type === 'progress') {
        if (m.phase === 'download') onProgress?.(Math.min(0.99, m.loaded / total));
      } else if (m.type === 'ready') {
        if (m.lettersOnly) light = true;
        markComputing(false);
        resolve(null);
      } else if (m.type === 'threads-failed') resolve(m.bytes);
      else if (m.type === 'result') {
        pending.get(m.id)?.resolve(m);
        settle(m.id);
      } else if (m.id) {
        pending.get(m.id)?.reject(new Error(m.message));
        settle(m.id);
      } else reject(new Error(m.message));
    };
    mine.onerror = (e) => {
      const error = new Error(e.message || 'Der Rechen-Teil ist abgestürzt (zu wenig Speicher?).');
      reject(error);
      careful = true;
      if (worker === mine) stopEngine();
    };
    mine.postMessage({ type: 'load', models: wanted(), keep: FILES.map((m) => m.url), wasmBinary, threads: count, bytes }, [
      wasmBinary,
      ...Object.values(bytes ?? {}).map((b) => b.buffer as ArrayBuffer),
    ]);
  });
  if (again) await run(1, again, onProgress);
}

function settle(id: number): void {
  pending.delete(id);
  if (pending.size === 0) markComputing(false);
}

function compute(job: { type: 'letters'; pcm: Int16Array } | { type: 'ear'; name: EarName; pcm: Int16Array }) {
  return new Promise<Extract<Message, { type: 'result' }>>((resolve, reject) => {
    if (!worker) {
      reject(new Error('Der Rechen-Teil läuft nicht.'));
      return;
    }
    const id = nextId++;
    pending.set(id, { resolve, reject });
    markComputing(true);
    worker.postMessage({ ...job, id });
  });
}

export const letters = (pcm: Int16Array): Promise<Letters> => compute({ type: 'letters', pcm });
export const ear = (name: EarName, pcm: Int16Array): Promise<EarHeard> => compute({ type: 'ear', name, pcm }) as Promise<unknown> as Promise<EarHeard>;

/**
 * Lädt Zeitmarken (je Rezitator + Sure) und hält sie zwischengespeichert:
 * im Speicher für die laufende Sitzung und in AsyncStorage für höchstens 7 Tage
 * (Nutzungsbedingungen der Quran Foundation: Inhalte nicht länger als 1 Woche speichern).
 *
 * Speicher und fetch sind austauschbar (Tests).
 */
import { AudioError, isNetworkError } from './errors';
import type { Reciter } from './reciters';
import { compactTiming, expandTiming, parseChapterTiming, type ChapterTiming } from './segments';
import { timingUrl } from './urls';

export const TIMING_CACHE_PREFIX = 'audio.timing.v1.';
/** Höchstens 7 Tage (siehe oben). */
export const TIMING_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 15_000;
const MEMORY_LIMIT = 6;

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  getAllKeys?(): Promise<readonly string[]>;
}

export interface TimingDeps {
  store: KeyValueStore;
  fetch: (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{
    ok: boolean;
    status: number;
    json(): Promise<unknown>;
  }>;
  now: () => number;
}

interface Envelope {
  t: number;
  data: unknown;
}

export function timingCacheKey(reciter: Pick<Reciter, 'qdcId'>, surah: number): string {
  return `${TIMING_CACHE_PREFIX}${reciter.qdcId}.${surah}`;
}

const memory = new Map<string, { t: number; timing: ChapterTiming }>();

function remember(key: string, t: number, timing: ChapterTiming): void {
  memory.delete(key);
  memory.set(key, { t, timing });
  while (memory.size > MEMORY_LIMIT) {
    const oldest = memory.keys().next().value;
    if (oldest === undefined) break;
    memory.delete(oldest);
  }
}

/** Nur für Tests. */
export function clearTimingMemory(): void {
  memory.clear();
}

async function fetchWithTimeout(deps: TimingDeps, url: string): Promise<unknown> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : undefined;
  try {
    const res = await deps.fetch(url, { signal: controller?.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new AudioError('timing', `HTTP ${res.status}`);
    return await res.json();
  } catch (error) {
    if (error instanceof AudioError) throw error;
    const aborted = error instanceof Error && error.name === 'AbortError';
    if (aborted || isNetworkError(error)) throw new AudioError('offline', String(error));
    throw new AudioError('timing', String(error));
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Zeitmarken für Rezitator + Sure. Reihenfolge: Speicher → AsyncStorage (≤ 7 Tage) → Netz.
 * Wirft `AudioError` ('offline' oder 'timing').
 */
export async function loadChapterTiming(reciter: Reciter, surah: number, deps: TimingDeps): Promise<ChapterTiming> {
  const key = timingCacheKey(reciter, surah);
  const now = deps.now();

  const mem = memory.get(key);
  if (mem && now - mem.t < TIMING_CACHE_TTL_MS) return mem.timing;

  try {
    const raw = await deps.store.getItem(key);
    if (raw) {
      const env = JSON.parse(raw) as Envelope;
      const fresh = typeof env?.t === 'number' && now - env.t < TIMING_CACHE_TTL_MS && env.t <= now;
      const timing = fresh ? expandTiming(env.data) : null;
      if (timing && timing.surah === surah && timing.qdcId === reciter.qdcId) {
        remember(key, env.t, timing);
        return timing;
      }
      await deps.store.removeItem(key).catch(() => undefined);
    }
  } catch {
    // kaputter Eintrag → neu laden
  }

  const json = await fetchWithTimeout(deps, timingUrl(reciter, surah));
  let timing: ChapterTiming;
  try {
    timing = parseChapterTiming(json, surah, reciter.qdcId);
  } catch (error) {
    throw new AudioError('timing', String(error));
  }
  remember(key, now, timing);
  const env: Envelope = { t: now, data: compactTiming(timing) };
  deps.store.setItem(key, JSON.stringify(env)).catch(() => undefined);
  return timing;
}

/** Löscht abgelaufene (> 7 Tage) Zeitmarken. Einmal beim App-Start aufrufen. Gibt die Anzahl zurück. */
export async function pruneTimingCache(deps: Pick<TimingDeps, 'store' | 'now'>): Promise<number> {
  if (!deps.store.getAllKeys) return 0;
  const keys = (await deps.store.getAllKeys()).filter((k) => k.startsWith(TIMING_CACHE_PREFIX));
  let removed = 0;
  for (const key of keys) {
    let expired = true;
    try {
      const raw = await deps.store.getItem(key);
      const env = raw ? (JSON.parse(raw) as Envelope) : null;
      expired = !env || typeof env.t !== 'number' || deps.now() - env.t >= TIMING_CACHE_TTL_MS;
    } catch {
      expired = true;
    }
    if (expired) {
      await deps.store.removeItem(key).catch(() => undefined);
      removed++;
    }
  }
  return removed;
}

/** Standard-Abhängigkeiten der App (AsyncStorage + globales fetch). */
export function defaultTimingDeps(): TimingDeps {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const AsyncStorage = require('@react-native-async-storage/async-storage').default as KeyValueStore;
  return {
    store: AsyncStorage,
    fetch: (url, init) => fetch(url, init),
    now: () => Date.now(),
  };
}

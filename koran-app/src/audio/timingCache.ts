/**
 * Lädt Wortzeiten (je Rezitation und Sure) und hält sie zwischengespeichert: im Speicher für die laufende Sitzung und in
 * AsyncStorage. Wie lange, bestimmt die Quelle (`CacheRules` in `sources.ts`).
 *
 * Alt, aber noch brauchbar: sofort benutzen, im Hintergrund mit dem ETag nachfragen, ob sich etwas geändert hat.
 *
 * Speicher und fetch sind austauschbar (Tests).
 */
import { AudioError, isNetworkError } from './errors';
import { timingLimit, type RequestLimit } from './requestLimit';
import { compactTiming, expandTiming, type ChapterTiming } from './segments';
import type { RecitationSource } from './sources';

const ANY_VERSION = 'audio.timing.';
export const TIMING_CACHE_PREFIX = `${ANY_VERSION}v2.`;
/** Mehr Suren bleiben nicht auf dem Handy (eine lange Sure braucht rund 100 KB). */
export const TIMING_CACHE_LIMIT = 40;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Länger bleibt nichts liegen, egal aus welcher Quelle. */
const LONGEST_KEEP_MS = 30 * DAY_MS;
const FETCH_TIMEOUT_MS = 15_000;
/** Die längste Sure braucht rund 250 KB. Was viel größer ist, sind keine Wortzeiten. */
const MAX_BYTES = 4_000_000;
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
    headers?: { get(name: string): string | null };
    json(): Promise<unknown>;
  }>;
  now: () => number;
  limit?: RequestLimit;
}

interface Entry {
  /** zuletzt geladen oder bestätigt */
  t: number;
  etag?: string;
  /** Löschen nach */
  until: number;
  timing: ChapterTiming;
}

interface Envelope {
  t: number;
  e?: string;
  x: number;
  data: unknown;
}

export function timingCacheKey(source: Pick<RecitationSource, 'key'>, surah: number): string {
  return `${TIMING_CACHE_PREFIX}${source.key}.${surah}`;
}

const memory = new Map<string, Entry>();
/** Laufende Nachfragen, damit keine doppelt läuft */
const refreshing = new Map<string, Promise<unknown>>();

function remember(key: string, entry: Entry): void {
  memory.delete(key);
  memory.set(key, entry);
  while (memory.size > MEMORY_LIMIT) {
    const oldest = memory.keys().next().value;
    if (oldest === undefined) break;
    memory.delete(oldest);
  }
}

/** Nur für Tests. */
export function clearTimingMemory(): void {
  memory.clear();
  refreshing.clear();
}

/** Nur für Tests: wartet auf Nachfragen im Hintergrund. */
export async function settleTimingRefresh(): Promise<void> {
  await Promise.allSettled([...refreshing.values()]);
}

async function request(deps: TimingDeps, url: string, etag?: string): Promise<{ json: unknown; etag?: string } | 'unchanged'> {
  if (deps.limit && !deps.limit.take()) throw new AudioError('timing', 'zu viele Abrufe');
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : undefined;
  try {
    const headers: Record<string, string> = { Accept: 'application/json', ...(etag ? { 'If-None-Match': etag } : {}) };
    const res = await deps.fetch(url, { signal: controller?.signal, headers });
    if (etag && res.status === 304) return 'unchanged';
    if (res.status === 429 || res.status === 503) deps.limit?.pause(Number(res.headers?.get('retry-after')));
    if (!res.ok) throw new AudioError('timing', `HTTP ${res.status}`);
    if (Number(res.headers?.get('content-length')) > MAX_BYTES) throw new AudioError('timing', 'Antwort zu groß');
    return { json: await res.json(), etag: res.headers?.get('etag') ?? undefined };
  } catch (error) {
    if (error instanceof AudioError) throw error;
    const aborted = error instanceof Error && error.name === 'AbortError';
    if (aborted || isNetworkError(error)) throw new AudioError('offline', String(error));
    throw new AudioError('timing', String(error));
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function readStored(source: RecitationSource, surah: number, deps: TimingDeps): Promise<Entry | null> {
  const key = timingCacheKey(source, surah);
  const now = deps.now();
  try {
    const raw = await deps.store.getItem(key);
    if (!raw) return null;
    const env = JSON.parse(raw) as Envelope;
    const usable = typeof env?.t === 'number' && env.t <= now && now - env.t < source.cache.keepMs;
    const timing = usable ? expandTiming(env.data) : null;
    if (timing && timing.surah === surah && timing.recitation === source.key) return { t: env.t, etag: env.e, until: env.x, timing };
    await deps.store.removeItem(key).catch(() => undefined);
  } catch {
    // kaputter Eintrag → neu laden
  }
  return null;
}

async function fetchTiming(source: RecitationSource, surah: number, deps: TimingDeps, old: Entry | null): Promise<ChapterTiming> {
  const key = timingCacheKey(source, surah);
  const answer = await request(deps, source.timingUrl(surah), old?.etag);
  let { timing, etag } = old ?? {};
  if (answer !== 'unchanged') {
    etag = answer.etag;
    try {
      timing = source.parseTiming(answer.json, surah);
    } catch (error) {
      throw new AudioError('timing', String(error));
    }
  }
  const t = deps.now();
  const entry: Entry = { t, etag, until: t + source.cache.keepMs, timing: timing as ChapterTiming };
  remember(key, entry);
  const env: Envelope = { t, e: etag, x: entry.until, data: compactTiming(entry.timing) };
  deps.store.setItem(key, JSON.stringify(env)).catch(() => undefined);
  return entry.timing;
}

/**
 * Wortzeiten für Rezitation + Sure. Reihenfolge: Speicher → AsyncStorage → Netz.
 * Wirft `AudioError` ('offline' oder 'timing').
 */
export async function loadChapterTiming(source: RecitationSource, surah: number, deps: TimingDeps): Promise<ChapterTiming> {
  const key = timingCacheKey(source, surah);
  let entry = memory.get(key) ?? null;
  if (entry && deps.now() - entry.t >= source.cache.keepMs) entry = null;
  if (!entry) {
    entry = await readStored(source, surah, deps);
    if (entry) remember(key, entry);
  }
  const age = entry ? deps.now() - entry.t : Infinity;
  if (entry && age < source.cache.freshMs) return entry.timing;
  if (entry && age < source.cache.staleMs) {
    if (!refreshing.has(key)) {
      const refresh = fetchTiming(source, surah, deps, entry)
        .catch(() => undefined)
        .finally(() => refreshing.delete(key));
      refreshing.set(key, refresh);
    }
    return entry.timing;
  }
  try {
    return await fetchTiming(source, surah, deps, entry);
  } catch (error) {
    // Ohne Internet oder bei einer Störung: lieber die älteren Zeiten als kein Mitlesen.
    if (entry) return entry.timing;
    throw error;
  }
}

/** Löscht abgelaufene Wortzeiten, alte Formate und was über `TIMING_CACHE_LIMIT` hinausgeht. Beim App-Start aufrufen. */
export async function pruneTimingCache(deps: Pick<TimingDeps, 'store' | 'now'>): Promise<number> {
  if (!deps.store.getAllKeys) return 0;
  const keys = (await deps.store.getAllKeys()).filter((k) => k.startsWith(ANY_VERSION));
  const kept: { key: string; t: number }[] = [];
  const drop: string[] = [];
  for (const key of keys) {
    try {
      const raw = key.startsWith(TIMING_CACHE_PREFIX) ? await deps.store.getItem(key) : null;
      const env = raw ? (JSON.parse(raw) as Envelope) : null;
      const now = deps.now();
      if (env && typeof env.t === 'number' && typeof env.x === 'number' && now < env.x && now - env.t < LONGEST_KEEP_MS) kept.push({ key, t: env.t });
      else drop.push(key);
    } catch {
      drop.push(key);
    }
  }
  kept.sort((a, b) => b.t - a.t);
  drop.push(...kept.slice(TIMING_CACHE_LIMIT).map(({ key }) => key));
  for (const key of drop) await deps.store.removeItem(key).catch(() => undefined);
  return drop.length;
}

/** Standard-Abhängigkeiten der App (AsyncStorage + globales fetch). */
export function defaultTimingDeps(): TimingDeps {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const AsyncStorage = require('@react-native-async-storage/async-storage').default as KeyValueStore;
  return {
    store: AsyncStorage,
    fetch: (url, init) => fetch(url, init),
    now: () => Date.now(),
    limit: timingLimit,
  };
}

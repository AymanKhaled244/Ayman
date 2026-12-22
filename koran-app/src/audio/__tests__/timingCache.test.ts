/// <reference types="jest" />
import { AUDIO_MESSAGES, AudioError, classifyPlaybackError, isNetworkError } from '../errors';
import { getReciter } from '../reciters';
import {
  TIMING_CACHE_TTL_MS,
  clearTimingMemory,
  loadChapterTiming,
  pruneTimingCache,
  timingCacheKey,
  type KeyValueStore,
  type TimingDeps,
} from '../timingCache';

const reciter = getReciter('alafasy');

function apiResponse(surah = 1) {
  return {
    audio_files: [
      {
        chapter_id: surah,
        audio_url: `https://download.quranicaudio.com/qdc/mishari_al_afasy/murattal/${surah}.mp3`,
        verse_timings: [{ verse_key: `${surah}:1`, timestamp_from: 0, timestamp_to: 1000, segments: [[1, 0, 500], [2, 500, 990]] }],
      },
    ],
  };
}

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      data.set(k, v);
    },
    removeItem: async (k) => {
      data.delete(k);
    },
    getAllKeys: async () => [...data.keys()],
  };
}

function makeDeps(overrides: Partial<TimingDeps> = {}) {
  const store = memoryStore();
  let now = 1_000_000;
  const fetch = jest.fn(async (_url: string) => ({ ok: true, status: 200, json: async () => apiResponse() }));
  const deps: TimingDeps = { store, fetch, now: () => now, ...overrides };
  return { deps, store, fetch, setNow: (n: number) => (now = n), getNow: () => now };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => clearTimingMemory());

describe('loadChapterTiming', () => {
  it('fetches once and then serves from memory and storage', async () => {
    const { deps, fetch, store } = makeDeps();
    const a = await loadChapterTiming(reciter, 1, deps);
    expect(a.verses[0].segments).toHaveLength(2);
    await flush();
    expect(store.data.has(timingCacheKey(reciter, 1))).toBe(true);
    await loadChapterTiming(reciter, 1, deps);
    expect(fetch).toHaveBeenCalledTimes(1);
    clearTimingMemory();
    const b = await loadChapterTiming(reciter, 1, deps);
    expect(b).toEqual(a);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toContain('/audio/reciters/7/audio_files?chapter=1');
  });

  it('refetches after 7 days (terms: store at most one week)', async () => {
    const { deps, fetch, setNow, getNow } = makeDeps();
    await loadChapterTiming(reciter, 1, deps);
    await flush();
    clearTimingMemory();
    setNow(getNow() + TIMING_CACHE_TTL_MS + 1);
    await loadChapterTiming(reciter, 1, deps);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('reports no internet as offline', async () => {
    const { deps } = makeDeps({
      fetch: async () => {
        throw new TypeError('Network request failed');
      },
    });
    await expect(loadChapterTiming(reciter, 1, deps)).rejects.toMatchObject({ kind: 'offline', message: AUDIO_MESSAGES.offline });
  });

  it('reports server errors and junk as timing errors', async () => {
    const { deps } = makeDeps({ fetch: async () => ({ ok: false, status: 503, json: async () => ({}) }) });
    await expect(loadChapterTiming(reciter, 1, deps)).rejects.toMatchObject({ kind: 'timing' });
    const junk = makeDeps({ fetch: async () => ({ ok: true, status: 200, json: async () => ({ hello: 1 }) }) });
    await expect(loadChapterTiming(reciter, 1, junk.deps)).rejects.toBeInstanceOf(AudioError);
  });

  it('ignores a corrupt stored entry and refetches', async () => {
    const { deps, fetch, store } = makeDeps();
    store.data.set(timingCacheKey(reciter, 1), '{kaputt');
    await loadChapterTiming(reciter, 1, deps);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('pruneTimingCache', () => {
  it('removes only expired timing entries', async () => {
    const { deps, store, setNow, getNow } = makeDeps();
    await loadChapterTiming(reciter, 1, deps);
    await flush();
    store.data.set('settings.v1', '{}');
    store.data.set('audio.timing.v1.7.2', JSON.stringify({ t: getNow() - TIMING_CACHE_TTL_MS - 5, data: {} }));
    expect(await pruneTimingCache(deps)).toBe(1);
    expect(store.data.has('settings.v1')).toBe(true);
    expect(store.data.has(timingCacheKey(reciter, 1))).toBe(true);
    setNow(getNow() + TIMING_CACHE_TTL_MS);
    expect(await pruneTimingCache(deps)).toBe(1);
    expect([...store.data.keys()]).toEqual(['settings.v1']);
  });
});

describe('errors', () => {
  it('recognises network errors', () => {
    expect(isNetworkError(new TypeError('Network request failed'))).toBe(true);
    expect(isNetworkError(new TypeError('fetch failed'))).toBe(true);
    expect(isNetworkError(new Error('Unexpected token'))).toBe(false);
  });

  it('classifies player errors', () => {
    expect(classifyPlaybackError('The Internet connection appears to be offline. (NSURLErrorDomain -1009)')).toBe('offline');
    expect(classifyPlaybackError('Cannot decode')).toBe('playback');
    expect(classifyPlaybackError(null)).toBe('playback');
  });
});

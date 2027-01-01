/// <reference types="jest" />
import { AUDIO_MESSAGES, AudioError, classifyPlaybackError, isNetworkError } from '../errors';
import { getReciter } from '../reciters';
import { sourceFor } from '../sources';
import {
  TIMING_CACHE_LIMIT,
  clearTimingMemory,
  loadChapterTiming,
  pruneTimingCache,
  settleTimingRefresh,
  timingCacheKey,
  type KeyValueStore,
  type TimingDeps,
} from '../timingCache';

const DAY = 24 * 60 * 60 * 1000;
const reciter = sourceFor(getReciter('alafasy'), ['quranCom']);
const mp3 = sourceFor(getReciter('alafasy'), ['mp3quran']);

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
    setNow(getNow() + 7 * DAY + 1);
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

describe('mp3quran cache rules', () => {
  const words = (end: number) => ({ data: { surah: 1, words: [[1, 1, 0, 500, 1], [1, 2, 500, end, 1]], estimated: [] } });
  function server() {
    let etag = '"a"';
    let end = 990;
    const fetch = jest.fn(async (_url: string, init?: { headers?: Record<string, string> }) => {
      const same = init?.headers?.['If-None-Match'] === etag;
      return { ok: !same, status: same ? 304 : 200, headers: { get: (n: string) => (n === 'etag' ? etag : null) }, json: async () => words(end) };
    });
    return { fetch, change: () => ((etag = '"b"'), (end = 1200)) };
  }

  it('asks nothing for a day, then serves the old times and checks in the background', async () => {
    const api = server();
    const { deps, setNow, getNow } = makeDeps({ fetch: api.fetch });
    await loadChapterTiming(mp3, 1, deps);
    setNow(getNow() + DAY - 1);
    await loadChapterTiming(mp3, 1, deps);
    expect(api.fetch).toHaveBeenCalledTimes(1);

    setNow(getNow() + 2);
    expect((await loadChapterTiming(mp3, 1, deps)).verses[0].toMs).toBe(990);
    await settleTimingRefresh();
    expect(api.fetch).toHaveBeenCalledTimes(2);
    expect(api.fetch.mock.calls[1][1]?.headers?.['If-None-Match']).toBe('"a"');
    await loadChapterTiming(mp3, 1, deps); // mit 304 bestätigt → wieder einen Tag frisch
    expect(api.fetch).toHaveBeenCalledTimes(2);
  });

  it('takes over changed times after the background check, also after a restart', async () => {
    const api = server();
    const { deps, setNow, getNow } = makeDeps({ fetch: api.fetch });
    await loadChapterTiming(mp3, 1, deps);
    await flush();
    clearTimingMemory();
    api.change();
    setNow(getNow() + 2 * DAY);
    expect((await loadChapterTiming(mp3, 1, deps)).verses[0].toMs).toBe(990);
    await settleTimingRefresh();
    expect((await loadChapterTiming(mp3, 1, deps)).verses[0].toMs).toBe(1200);
  });

  it('uses older times offline, but never beyond 30 days', async () => {
    const api = server();
    const { deps, setNow, getNow } = makeDeps({ fetch: api.fetch });
    await loadChapterTiming(mp3, 1, deps);
    await flush();
    const start = getNow();
    api.fetch.mockRejectedValue(new TypeError('Network request failed'));
    setNow(start + 20 * DAY);
    expect((await loadChapterTiming(mp3, 1, deps)).verses[0].toMs).toBe(990);
    setNow(start + 30 * DAY);
    await expect(loadChapterTiming(mp3, 1, deps)).rejects.toMatchObject({ kind: 'offline' });
  });

  it('keeps the two sources apart', async () => {
    expect(timingCacheKey(mp3, 1)).not.toBe(timingCacheKey(reciter, 1));
  });
});

describe('pruneTimingCache', () => {
  it('removes expired entries and the old format, nothing else', async () => {
    const { deps, store, setNow, getNow } = makeDeps();
    await loadChapterTiming(reciter, 1, deps);
    await flush();
    store.data.set('settings.v1', '{}');
    store.data.set('audio.timing.v1.7.2', JSON.stringify({ t: getNow(), data: {} }));
    expect(await pruneTimingCache(deps)).toBe(1);
    expect(store.data.has('settings.v1')).toBe(true);
    expect(store.data.has(timingCacheKey(reciter, 1))).toBe(true);
    setNow(getNow() + 7 * DAY);
    expect(await pruneTimingCache(deps)).toBe(1);
    expect([...store.data.keys()]).toEqual(['settings.v1']);
  });
});

describe('cache size', () => {
  it('keeps only the most recent surahs', async () => {
    const { deps, store, getNow } = makeDeps();
    for (let i = 1; i <= TIMING_CACHE_LIMIT + 3; i++) {
      store.data.set(timingCacheKey(mp3, i), JSON.stringify({ t: getNow() - i, x: getNow() + DAY, data: {} }));
    }
    expect(await pruneTimingCache(deps)).toBe(3);
    expect(store.data.has(timingCacheKey(mp3, 1))).toBe(true);
    expect(store.data.has(timingCacheKey(mp3, TIMING_CACHE_LIMIT + 1))).toBe(false);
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

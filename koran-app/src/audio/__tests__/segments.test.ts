/// <reference types="jest" />
import {
  buildTimeline,
  compactTiming,
  currentVerseAt,
  currentWordAt,
  expandTiming,
  highlightAt,
  parseQuranComTiming,
  sameHighlight,
  verseStartMs,
  verseWindow,
  wordSegmentFor,
  WORD_HOLD_MS,
  type TimelineEntry,
} from '../segments';

/** Aufbau wie die echte Antwort von quran.com (qdc), Zahlen ausgedacht. */
function fatihaLike() {
  return {
    audio_files: [
      {
        id: 1,
        chapter_id: 1,
        audio_url: 'https://download.quranicaudio.com/qdc/mishari_al_afasy/murattal/1.mp3',
        verse_timings: [
          { verse_key: '1:1', timestamp_from: 0, timestamp_to: 6000, segments: [[1, 0, 600], [2, 600, 1400], [3, 1400, 2500], [4, 2500, 5400]] },
          // erstes Wort beginnt 50 ms vor dem Vers
          { verse_key: '1:2', timestamp_from: 6000, timestamp_to: 11000, segments: [[1, 5950, 7000], [2, 7000, 7900], [3, 7900, 8500], [4, 8500, 10900]] },
          // Müll-Einträge wie in der echten 1:3
          { verse_key: '1:3', timestamp_from: 11000, timestamp_to: 16000, segments: [[1, 11000, 12800], [1], [2, 12800, 15900], [2], [1]] },
        ],
      },
    ],
  };
}

const fatihaCounts = (v: number) => [4, 4, 2][v - 1] ?? 0;

describe('parseQuranComTiming', () => {
  it('reads the qdc format and drops malformed segments', () => {
    const t = parseQuranComTiming(fatihaLike(), 1, 'quranCom:7');
    expect(t.verses).toHaveLength(3);
    expect(t.verses[2].segments).toEqual([
      { position: 1, startMs: 11000, endMs: 12800 },
      { position: 2, startMs: 12800, endMs: 15900 },
    ]);
    expect(t.audioUrl).toContain('/murattal/1.mp3');
  });

  it('reads the v4 format too', () => {
    const v4 = { audio_file: { chapter_id: 1, audio_url: 'x', timestamps: fatihaLike().audio_files[0].verse_timings } };
    expect(parseQuranComTiming(v4, 1, 'quranCom:7').verses).toHaveLength(3);
  });

  it('rejects wrong surah or empty data', () => {
    expect(() => parseQuranComTiming(fatihaLike(), 2, 'quranCom:7')).toThrow();
    expect(() => parseQuranComTiming({}, 1, 'quranCom:7')).toThrow();
    expect(() => parseQuranComTiming(null, 1, 'quranCom:7')).toThrow();
    expect(() => parseQuranComTiming({ audio_files: [{ verse_timings: [] }] }, 1, 'quranCom:7')).toThrow();
  });

  it('drops segments with negative, reversed or non-numeric times and sorts by start', () => {
    const json = {
      audio_files: [
        {
          verse_timings: [
            { verse_key: '1:1', timestamp_from: 0, timestamp_to: 100, segments: [[2, 50, 90], [1, 0, 50], [3, 80, 70], [4, -5, 10], ['5', 1, 2], [0, 1, 2]] },
          ],
        },
      ],
    };
    expect(parseQuranComTiming(json, 1, 'quranCom:7').verses[0].segments.map((s) => s.position)).toEqual([1, 2]);
  });
});

describe('currentWordAt (binary search)', () => {
  const t = parseQuranComTiming(fatihaLike(), 1, 'quranCom:7');
  const tl = buildTimeline(t, fatihaCounts);

  it('finds the word at a position', () => {
    expect(currentWordAt(tl.entries, 0)).toMatchObject({ verse: 1, position: 1 });
    expect(currentWordAt(tl.entries, 599)).toMatchObject({ verse: 1, position: 1 });
    expect(currentWordAt(tl.entries, 600)).toMatchObject({ verse: 1, position: 2 });
    expect(currentWordAt(tl.entries, 9000)).toMatchObject({ verse: 2, position: 4 });
  });

  it('holds the last word briefly, then nothing', () => {
    expect(currentWordAt(tl.entries, 5400 + WORD_HOLD_MS - 1)).toMatchObject({ verse: 1, position: 4 });
    expect(currentWordAt(tl.entries, 5400 + WORD_HOLD_MS + 1)).toBeNull();
    expect(currentWordAt(tl.entries, -1)).toBeNull();
    expect(currentWordAt(tl.entries, Number.NaN)).toBeNull();
    expect(currentWordAt([], 10)).toBeNull();
  });

  it('finds a long word that overlaps a short later one', () => {
    const entries: TimelineEntry[] = [
      { startMs: 0, endMs: 10_000, verse: 1, position: 1 },
      { startMs: 100, endMs: 200, verse: 1, position: 2 },
    ];
    expect(currentWordAt(entries, 5000)).toBe(entries[0]);
    expect(currentWordAt(entries, 150)).toBe(entries[1]);
  });

  it('agrees with a linear scan on random data (incl. repeated positions)', () => {
    let seed = 42;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const entries: TimelineEntry[] = [];
    let at = 0;
    for (let i = 0; i < 2000; i++) {
      at += Math.floor(rnd() * 400);
      const len = 100 + Math.floor(rnd() * 900);
      entries.push({ startMs: at, endMs: at + len, verse: 1 + Math.floor(i / 10), position: 1 + Math.floor(rnd() * 10) });
    }
    entries.sort((a, b) => a.startMs - b.startMs);
    // Referenz: zuletzt begonnenes Segment (mit Nachhall), sonst das zuletzt begonnene, das noch läuft.
    const linear = (ms: number) => {
      let last: TimelineEntry | null = null;
      let active: TimelineEntry | null = null;
      for (const e of entries) {
        if (e.startMs > ms) break;
        if (last && ms < last.endMs) active = last;
        last = e;
      }
      if (last && ms < last.endMs + WORD_HOLD_MS) return last;
      return active;
    };
    for (let k = 0; k < 3000; k++) {
      const ms = Math.floor(rnd() * (at + 1000));
      expect(currentWordAt(entries, ms)).toBe(linear(ms));
    }
  });
});

describe('verses and highlight', () => {
  const t = parseQuranComTiming(fatihaLike(), 1, 'quranCom:7');
  const tl = buildTimeline(t, fatihaCounts);

  it('currentVerseAt / verseStartMs / verseWindow / wordSegmentFor', () => {
    expect(currentVerseAt(t.verses, 0)).toBe(1);
    expect(currentVerseAt(t.verses, 5999)).toBe(1);
    expect(currentVerseAt(t.verses, 6000)).toBe(2);
    expect(currentVerseAt(t.verses, 99999)).toBe(3);
    expect(currentVerseAt([], 10)).toBeNull();
    expect(verseStartMs(t, 2)).toBe(6000);
    expect(verseStartMs(t, 9)).toBeNull();
    expect(verseWindow(t, 3)).toEqual({ fromMs: 11000, toMs: 16000 });
    expect(wordSegmentFor(t, 2, 3)).toEqual({ position: 3, startMs: 7900, endMs: 8500 });
    expect(wordSegmentFor(t, 2, 9)).toBeNull();
  });

  it('maps the current word to our word indices', () => {
    expect(highlightAt(tl, 700, fatihaCounts)).toEqual({ verse: 1, words: [1, 1] });
    expect(highlightAt(tl, 12000, fatihaCounts)).toEqual({ verse: 3, words: [0, 0] });
  });

  it('moves to the next verse when its first word starts a few ms early', () => {
    expect(highlightAt(tl, 5960, fatihaCounts)).toEqual({ verse: 2, words: [0, 0] });
  });

  it('highlights only the verse in pauses', () => {
    expect(highlightAt(tl, 5400 + WORD_HOLD_MS + 10, fatihaCounts)).toEqual({ verse: 1, words: null });
  });

  it('falls back to verse-only when segments point past the source word count', () => {
    const json = fatihaLike();
    json.audio_files[0].verse_timings[0].segments.push([5, 5800, 5900]);
    const tl2 = buildTimeline(parseQuranComTiming(json, 1, 'quranCom:7'), fatihaCounts);
    expect(tl2.verseOnly.has(1)).toBe(true);
    expect(highlightAt(tl2, 700, fatihaCounts)).toEqual({ verse: 1, words: null });
    expect(highlightAt(tl2, 7000, fatihaCounts)).toEqual({ verse: 2, words: [1, 1] });
  });

  it('uses the exception mapping in mismatched verses (37:130: source has 3 words, we have 4)', () => {
    const json = {
      audio_files: [
        {
          chapter_id: 37,
          verse_timings: [
            { verse_key: '37:130', timestamp_from: 0, timestamp_to: 4000, segments: [[1, 0, 1000], [2, 1000, 2000], [3, 2000, 3900]] },
          ],
        },
      ],
    };
    const counts = (v: number) => (v === 130 ? 4 : 0);
    const tl3 = buildTimeline(parseQuranComTiming(json, 37, 'quranCom:7'), counts);
    expect(tl3.verseOnly.size).toBe(0);
    expect(highlightAt(tl3, 2500, counts)).toEqual({ verse: 130, words: [2, 3] });
    expect(highlightAt(tl3, 500, counts)).toEqual({ verse: 130, words: [0, 0] });
  });

  it('marks a verse without segments as verse-only', () => {
    const json = { audio_files: [{ verse_timings: [{ verse_key: '1:1', timestamp_from: 0, timestamp_to: 100, segments: [] }] }] };
    expect(buildTimeline(parseQuranComTiming(json, 1, 'quranCom:7'), fatihaCounts).verseOnly.has(1)).toBe(true);
  });

  it('sameHighlight compares by value', () => {
    expect(sameHighlight({ verse: 1, words: [1, 1] }, { verse: 1, words: [1, 1] })).toBe(true);
    expect(sameHighlight({ verse: 1, words: [1, 1] }, { verse: 1, words: [1, 2] })).toBe(false);
    expect(sameHighlight({ verse: 1, words: null }, { verse: 1, words: [1, 1] })).toBe(false);
    expect(sameHighlight(null, null)).toBe(true);
    expect(sameHighlight(null, { verse: 1, words: null })).toBe(false);
  });
});

describe('compact storage', () => {
  it('round-trips', () => {
    const t = parseQuranComTiming(fatihaLike(), 1, 'quranCom:7');
    expect(expandTiming(JSON.parse(JSON.stringify(compactTiming(t))))).toEqual(t);
  });

  it('rejects junk', () => {
    expect(expandTiming(null)).toBeNull();
    expect(expandTiming({ v: 2 })).toBeNull();
    expect(expandTiming({ v: 1, s: 1, q: 7, u: null, d: [[1, 2]] })).toBeNull();
  });
});

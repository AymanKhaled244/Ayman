/// <reference types="jest" />
import {
  FOLLOW_PAUSE_AFTER_SCROLL_MS,
  activeWordsFor,
  sameRange,
  shouldFollowVerse,
  soundingWordFor,
  verseNeedsScroll,
  longVerseScroll,
  verseOutOfView,
  wordAudioKey,
} from '../verseHighlight';
import { getReciter, reciterShortLabel } from '../reciters';

describe('sameRange', () => {
  it('treats equal values as equal, even as new tuples', () => {
    expect(sameRange([1, 2], [1, 2])).toBe(true);
    expect(sameRange(null, undefined)).toBe(true);
    expect(sameRange(null, null)).toBe(true);
  });

  it('detects differences', () => {
    expect(sameRange([1, 2], [1, 3])).toBe(false);
    expect(sameRange([0, 0], null)).toBe(false);
    expect(sameRange(undefined, [0, 0])).toBe(false);
  });
});

describe('activeWordsFor', () => {
  it('only gives the highlighted verse its words', () => {
    const h = { verse: 3, words: [2, 4] as const };
    expect(activeWordsFor(h, 3)).toEqual([2, 4]);
    expect(activeWordsFor(h, 2)).toBeNull();
    expect(activeWordsFor(h, 4)).toBeNull();
  });

  it('gives null for verse-only highlights and no highlight', () => {
    expect(activeWordsFor({ verse: 3, words: null }, 3)).toBeNull();
    expect(activeWordsFor(null, 3)).toBeNull();
  });
});

describe('soundingWordFor', () => {
  it('reads the word index of the matching verse', () => {
    expect(soundingWordFor(wordAudioKey(12, 3), 12)).toBe(3);
    expect(soundingWordFor('12:0', 12)).toBe(0);
  });

  it('ignores other verses (no prefix confusion 1 vs 12)', () => {
    expect(soundingWordFor('12:3', 1)).toBeNull();
    expect(soundingWordFor('1:3', 12)).toBeNull();
  });

  it('ignores empty or malformed keys', () => {
    expect(soundingWordFor(null, 1)).toBeNull();
    expect(soundingWordFor('', 1)).toBeNull();
    expect(soundingWordFor('1', 1)).toBeNull();
    expect(soundingWordFor('1:x', 1)).toBeNull();
    expect(soundingWordFor('1:-2', 1)).toBeNull();
  });
});

describe('shouldFollowVerse', () => {
  it('follows while playing when the user has not scrolled', () => {
    expect(shouldFollowVerse(true, 0, 100_000)).toBe(true);
  });

  it('pauses following right after a manual scroll', () => {
    expect(shouldFollowVerse(true, 100_000, 100_000 + 1000)).toBe(false);
    expect(shouldFollowVerse(true, 100_000, 100_000 + FOLLOW_PAUSE_AFTER_SCROLL_MS)).toBe(true);
  });

  it('never follows when not playing', () => {
    expect(shouldFollowVerse(false, 0, 100_000)).toBe(false);
  });
});

describe('verseNeedsScroll', () => {
  it('stays calm while the verse is comfortably visible', () => {
    expect(verseNeedsScroll(3, [2, 6])).toBe(false);
    expect(verseNeedsScroll(2, [2, 6])).toBe(false);
  });

  it('scrolls when the verse reaches the last visible row or is outside', () => {
    expect(verseNeedsScroll(6, [2, 6])).toBe(true);
    expect(verseNeedsScroll(9, [2, 6])).toBe(true);
    expect(verseNeedsScroll(1, [2, 6])).toBe(true);
  });

  it('scrolls when visibility is unknown', () => {
    expect(verseNeedsScroll(1, null)).toBe(true);
  });
});

describe('reciterShortLabel', () => {
  it('uses the family name', () => {
    expect(reciterShortLabel(getReciter('alafasy'))).toBe('Alafasy');
    expect(reciterShortLabel(getReciter('sudais'))).toBe('As-Sudais');
    expect(reciterShortLabel(getReciter('husary-muallim'))).toBe('Al-Husary');
    expect(reciterShortLabel(getReciter('abdulbasit-mujawwad'))).toBe('Abdus-Samad');
  });
});

describe('verseOutOfView', () => {
  it('is false while the verse is anywhere in the visible range', () => {
    expect(verseOutOfView(2, [2, 6])).toBe(false);
    expect(verseOutOfView(6, [2, 6])).toBe(false);
  });

  it('is true outside the range or when unknown', () => {
    expect(verseOutOfView(7, [2, 6])).toBe(true);
    expect(verseOutOfView(1, [2, 6])).toBe(true);
    expect(verseOutOfView(1, null)).toBe(true);
  });
});

describe('longVerseScroll (langer Vers, mitlaufen beim Rezitieren)', () => {
  it('kurze Verse und unbekannte Höhen bleiben stehen', () => {
    expect(longVerseScroll(1, 200, 600)).toEqual({ step: 0, offset: 0 });
    expect(longVerseScroll(0.5, 2000, 0)).toEqual({ step: 0, offset: 0 });
  });

  it('das gelesene Wort bleibt immer in der oberen Hälfte der Liste', () => {
    let shown = { step: 0, offset: 0 };
    let moves = 0;
    for (let read = 0; read <= 1; read += 0.01) {
      const next = longVerseScroll(read, 2000, 600);
      if (next.step > shown.step) {
        shown = next;
        moves++;
      }
      expect(read * 2000 - shown.offset).toBeGreaterThanOrEqual(0);
      expect(read * 2000 - shown.offset).toBeLessThan(300);
    }
    expect(moves).toBeGreaterThan(5);
  });
});

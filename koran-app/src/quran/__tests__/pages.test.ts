/// <reference types="jest" />
import { getSurahs } from '../index';
import { PAGE_COUNT, pageOf, pageParts } from '../pages';

describe('mushaf pages', () => {
  it('covers every verse exactly once, in order', () => {
    const seen: string[] = [];
    for (let p = 1; p <= PAGE_COUNT; p++) {
      for (const { surah, from, to } of pageParts(p)) {
        expect(to).toBeGreaterThanOrEqual(from);
        for (let v = from; v <= to; v++) {
          seen.push(`${surah}:${v}`);
          expect(pageOf(surah, v)).toBe(p);
        }
      }
    }
    expect(seen).toEqual(getSurahs().flatMap((s) => Array.from({ length: s.verseCount }, (_, i) => `${s.number}:${i + 1}`)));
  });

  it('knows pages every hafiz knows', () => {
    expect(PAGE_COUNT).toBe(604);
    expect(pageParts(1)).toEqual([{ surah: 1, from: 1, to: 7 }]);
    expect(pageParts(2)).toEqual([{ surah: 2, from: 1, to: 5 }]);
    expect(pageOf(2, 255)).toBe(42);
    expect(pageOf(18, 1)).toBe(293);
    expect(pageOf(36, 1)).toBe(440);
    expect(pageOf(67, 1)).toBe(562);
    expect(pageParts(604).map((x) => x.surah)).toEqual([112, 113, 114]);
  });

  it('rejects pages that do not exist', () => {
    expect(() => pageParts(0)).toThrow(RangeError);
    expect(() => pageParts(605)).toThrow(RangeError);
  });
});

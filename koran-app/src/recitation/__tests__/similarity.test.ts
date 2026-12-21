/// <reference types="jest" />

import { levenshtein, similarityNormalized } from '../normalize';
import { codeWord, concatCoded, levenshteinCodes, SimilarityScorer, similarityUpperBoundCoded } from '../similarity';

/** Deterministic pseudo-random normalized Arabic words. */
function randomWords(count: number, seed: number, minLen = 1, maxLen = 9): string[] {
  // Biased towards ا و ي ل so that skeleton paths and near-matches occur.
  const letters = 'اااووييللمنبتسعرهكقفدحخصطذزشجثضظغ';
  let x = seed >>> 0;
  const rnd = () => {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    return x / 0x100000000;
  };
  const out: string[] = [];
  for (let k = 0; k < count; k++) {
    const len = minLen + Math.floor(rnd() * (maxLen - minLen + 1));
    let w = '';
    for (let c = 0; c < len; c++) w += letters[Math.floor(rnd() * letters.length)];
    out.push(w);
  }
  return out;
}

/** Mutates a word slightly (to create similar pairs). */
function mutate(w: string, seed: number): string {
  const ops = seed % 4;
  const pos = seed % (w.length + 1);
  if (ops === 0) return w.slice(0, pos) + 'ا' + w.slice(pos);
  if (ops === 1) return w.slice(0, pos) + w.slice(pos + 1);
  if (ops === 2) return w.slice(0, pos) + 'ق' + w.slice(pos + 1);
  return w + 'ه';
}

describe('SimilarityScorer (bit-parallel) equals the reference implementation', () => {
  const a = randomWords(120, 1);
  const b = [...randomWords(80, 2), ...a.slice(0, 40).map((w, k) => mutate(w, k * 7 + 3))];

  it('levenshteinCodes equals the string implementation', () => {
    for (const x of a) {
      for (const y of b) {
        const expected = levenshtein(x, y);
        expect(levenshteinCodes(codeWord(x).norm, codeWord(y).norm)).toBe(expected);
      }
    }
  });

  it('similarity is identical to similarityNormalized', () => {
    const scorer = new SimilarityScorer();
    for (const x of a) {
      scorer.setPattern(codeWord(x));
      for (const y of b) {
        expect(scorer.similarity(codeWord(y))).toBeCloseTo(similarityNormalized(x, y), 12);
      }
    }
  });

  it('works for long words beyond 32 letters (fallback) and concatenations', () => {
    const longA = randomWords(10, 3, 30, 45);
    const longB = [...randomWords(10, 4, 25, 45), ...longA.map((w, k) => mutate(w, k))];
    const scorer = new SimilarityScorer();
    for (const x of longA) {
      scorer.setPattern(codeWord(x));
      for (const y of longB) {
        expect(scorer.similarity(codeWord(y))).toBeCloseTo(similarityNormalized(x, y), 12);
      }
    }
    // "يا" + "ايها" = "ياايها" (Uthmani يَٰٓأَيُّهَا normalizes to "يايها")
    const p = concatCoded(codeWord('يا'), codeWord('ايها'));
    scorer.setPattern(codeWord('يايها'));
    expect(scorer.similarity(p)).toBeCloseTo(similarityNormalized('يايها', 'ياايها'), 12);
    expect(scorer.similarity(p)).toBeCloseTo(5 / 6, 12);
    expect(similarityUpperBoundCoded(codeWord('يايها'), p)).toBeGreaterThanOrEqual(5 / 6);
  });

  it('upper bound is never below the real similarity', () => {
    for (const x of a) {
      const cx = codeWord(x);
      for (const y of b) {
        expect(similarityUpperBoundCoded(cx, codeWord(y))).toBeGreaterThanOrEqual(similarityNormalized(x, y) - 1e-12);
      }
    }
  });

  it('handles empty words', () => {
    const scorer = new SimilarityScorer();
    scorer.setPattern(codeWord(''));
    expect(scorer.similarity(codeWord(''))).toBe(1);
    expect(scorer.similarity(codeWord('الله'))).toBe(0);
    scorer.setPattern(codeWord('الله'));
    expect(scorer.similarity(codeWord(''))).toBe(0);
  });
});

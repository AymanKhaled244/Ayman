/**
 * Fast word similarity for the aligner: the same score as
 * `similarityNormalized` in normalize.ts, but computed with Myers'
 * bit-parallel edit distance (one fixed "pattern" word scored against many
 * words) on pre-encoded code arrays. No allocations in the hot path.
 */
import { SKELETON_MIN_LENGTH, SKELETON_WEIGHT, skeleton } from './normalize';

/**
 * A normalized word and its skeleton as UTF-16 code arrays, plus 32-bit sets
 * of the distinct letters they contain (for a cheap similarity upper bound).
 */
export interface CodedWord {
  norm: Uint16Array;
  skel: Uint16Array;
  mask: number;
  skelMask: number;
}

export function codeWord(normalizedWord: string): CodedWord {
  const norm = toCodes(normalizedWord);
  const skel = toCodes(skeleton(normalizedWord));
  return { norm, skel, mask: letterMask(norm), skelMask: letterMask(skel) };
}

/** Concatenation of two coded words (norm and skeleton). */
export function concatCoded(a: CodedWord, b: CodedWord): CodedWord {
  return {
    norm: concatCodes(a.norm, b.norm),
    skel: concatCodes(a.skel, b.skel),
    mask: a.mask | b.mask,
    skelMask: a.skelMask | b.skelMask,
  };
}

/** Bit for a letter: ا..غ → 1..20, ف..ي → 21..30, anything else → 31 (shared). */
function letterBit(code: number): number {
  if (code >= 0x0627 && code <= 0x063a) return code - 0x0626;
  if (code >= 0x0641 && code <= 0x064a) return code - 0x0641 + 21;
  return 31;
}

function letterMask(codes: Uint16Array): number {
  let mask = 0;
  for (let k = 0; k < codes.length; k++) mask |= 1 << letterBit(codes[k]);
  return mask;
}

function popcount(x: number): number {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  x = (x + (x >>> 4)) & 0x0f0f0f0f;
  return Math.imul(x, 0x01010101) >>> 24;
}

/**
 * Upper bound of `SimilarityScorer.similarity(a, b)` in O(1).
 * Edit distance ≥ max(len) − (number of letters the words can share), and a
 * word shares at most len − |own distinct letters missing in the other|.
 */
export function similarityUpperBoundCoded(a: CodedWord, b: CodedWord): number {
  const la = a.norm.length;
  const lb = b.norm.length;
  if (la === 0 || lb === 0) return la === lb ? 1 : 0;
  const shareA = la - popcount(a.mask & ~b.mask);
  const shareB = lb - popcount(b.mask & ~a.mask);
  const direct = (shareA < shareB ? shareA : shareB) / (la > lb ? la : lb);
  const sa = a.skel.length;
  const sb = b.skel.length;
  if (sa < SKELETON_MIN_LENGTH || sb < SKELETON_MIN_LENGTH) return direct;
  const sShareA = sa - popcount(a.skelMask & ~b.skelMask);
  const sShareB = sb - popcount(b.skelMask & ~a.skelMask);
  const skel = (SKELETON_WEIGHT * (sShareA < sShareB ? sShareA : sShareB)) / (sa > sb ? sa : sb);
  return skel > direct ? skel : direct;
}

function toCodes(s: string): Uint16Array {
  const out = new Uint16Array(s.length);
  for (let k = 0; k < s.length; k++) out[k] = s.charCodeAt(k);
  return out;
}

function concatCodes(a: Uint16Array, b: Uint16Array): Uint16Array {
  const out = new Uint16Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

// Normalized words only contain Arabic letters (U+0621–U+08C9), so a small
// table indexed by (code − PEQ_BASE) is enough for the pattern bitmasks.
const PEQ_BASE = 0x0600;
const PEQ_SIZE = 0x0300;
const MAX_BITS = 32;

let fallbackRow = new Int32Array(64);

/** Classic DP edit distance on code arrays (fallback for long/unusual words). */
export function levenshteinCodes(a: Uint16Array, b: Uint16Array): number {
  if (a.length < b.length) {
    const t = a;
    a = b;
    b = t;
  }
  const la = a.length;
  const lb = b.length;
  if (lb === 0) return la;
  if (fallbackRow.length < lb + 1) fallbackRow = new Int32Array(2 * lb + 2);
  const row = fallbackRow;
  for (let j = 0; j <= lb; j++) row[j] = j;
  for (let i = 1; i <= la; i++) {
    const ca = a[i - 1];
    let diag = row[0];
    row[0] = i;
    for (let j = 1; j <= lb; j++) {
      const up = row[j];
      let v = diag + (ca === b[j - 1] ? 0 : 1);
      if (up + 1 < v) v = up + 1;
      const left = row[j - 1] + 1;
      if (left < v) v = left;
      row[j] = v;
      diag = up;
    }
  }
  return row[lb];
}

/** Bit-parallel edit distance for one pattern (Myers 1999 / Hyyrö). */
class MyersPattern {
  private readonly peq = new Int32Array(PEQ_SIZE);
  private codes: Uint16Array = new Uint16Array(0);
  private fast = false;

  set(codes: Uint16Array): void {
    this.clear();
    this.codes = codes;
    const m = codes.length;
    let ok = m > 0 && m <= MAX_BITS;
    for (let k = 0; ok && k < m; k++) {
      const idx = codes[k] - PEQ_BASE;
      if (idx < 0 || idx >= PEQ_SIZE) ok = false;
    }
    this.fast = ok;
    if (!ok) return;
    for (let k = 0; k < m; k++) this.peq[codes[k] - PEQ_BASE] |= 1 << k;
  }

  private clear(): void {
    if (!this.fast) return;
    const codes = this.codes;
    for (let k = 0; k < codes.length; k++) this.peq[codes[k] - PEQ_BASE] = 0;
    this.fast = false;
  }

  get length(): number {
    return this.codes.length;
  }

  distance(text: Uint16Array): number {
    const m = this.codes.length;
    if (m === 0) return text.length;
    if (text.length === 0) return m;
    if (!this.fast) return levenshteinCodes(this.codes, text);
    const peq = this.peq;
    const last = 1 << (m - 1);
    let pv = -1;
    let mv = 0;
    let score = m;
    for (let k = 0; k < text.length; k++) {
      const idx = text[k] - PEQ_BASE;
      const eq = idx >= 0 && idx < PEQ_SIZE ? peq[idx] : 0;
      const xv = eq | mv;
      const xh = (((eq & pv) + pv) ^ pv) | eq;
      let ph = mv | ~(xh | pv);
      let mh = pv & xh;
      if (ph & last) score++;
      else if (mh & last) score--;
      ph = (ph << 1) | 1;
      mh = mh << 1;
      pv = mh | ~(xv | ph);
      mv = ph & xv;
    }
    return score;
  }
}

/**
 * Scores one fixed pattern word against many words. Gives exactly the value of
 * `similarityNormalized(pattern, other)` from normalize.ts.
 */
export class SimilarityScorer {
  private readonly direct = new MyersPattern();
  private readonly skel = new MyersPattern();
  private current: CodedWord | null = null;

  setPattern(word: CodedWord): void {
    if (word === this.current) return;
    this.current = word;
    this.direct.set(word.norm);
    this.skel.set(word.skel);
  }

  /** Plain normalized Levenshtein similarity (no skeleton relaxation). */
  directSimilarity(other: CodedWord): number {
    const la = this.direct.length;
    const lb = other.norm.length;
    if (la === 0 || lb === 0) return la === lb ? 1 : 0;
    return 1 - this.direct.distance(other.norm) / (la > lb ? la : lb);
  }

  similarity(other: CodedWord): number {
    const la = this.direct.length;
    const lb = other.norm.length;
    if (la === 0 || lb === 0) return la === lb ? 1 : 0;
    const direct = 1 - this.direct.distance(other.norm) / (la > lb ? la : lb);
    const sa = this.skel.length;
    const sb = other.skel.length;
    if (direct === 1 || sa < SKELETON_MIN_LENGTH || sb < SKELETON_MIN_LENGTH) return direct;
    const maxS = sa > sb ? sa : sb;
    // Skip the skeleton distance if it cannot beat the direct score.
    if (SKELETON_WEIGHT * (1 - Math.abs(sa - sb) / maxS) <= direct) return direct;
    const skel = SKELETON_WEIGHT * (1 - this.skel.distance(other.skel) / maxS);
    return skel > direct ? skel : direct;
  }
}

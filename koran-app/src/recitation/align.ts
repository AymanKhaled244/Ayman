/**
 * Word-by-word comparison of a recitation transcript with the reference text.
 *
 * Algorithm: semi-global alignment (Needleman–Wunsch with affine deletion
 * gaps, Gotoh-style), computed bottom-up with typed arrays, no recursion.
 *
 *  - Start fixed: the recitation is expected to begin at reference[0]
 *    (reference words skipped at the start are 'missing'; transcript words
 *    before the first reference word are extra words).
 *  - End free in the reference: the user may stop anywhere. Reference words
 *    after the last aligned one are 'pending', never 'missing'. All
 *    transcript words are consumed (unmatched ones become extra words).
 *  - Operations and their costs (all tunable via `options.costs`):
 *      match       ref ↔ hyp, similarity ≥ threshold   −matchBonus + matchSimWeight·(1−sim)
 *      substitute  ref ↔ hyp, similarity < threshold   substituteMax for sim ≤ substituteFloorSim,
 *                  → 'wrong' with `heard`               falling linearly to substituteMin at the threshold
 *      delete      ref word skipped → 'missing'         deleteOpen for the first word of a
 *                                                       run, deleteExtend for each further word
 *      insert      hyp word not in ref → extraWords     insert
 *      merge 1↔2   one ref word ~ two hyp words         −matchBonus + mergePenalty + matchSimWeight·(1−sim)
 *                  (Uthmani "يَٰٓأَيُّهَا" vs Whisper "يا أيها")
 *      merge 2↔1   two ref words ~ one hyp word         −2·matchBonus + mergePenalty + matchSimWeight·(1−sim)
 *                  (Uthmani "عَن مَّن" vs imla'i "عمن")
 *      merge 2↔2   two ref words ~ two hyp words with   −2·matchBonus + mergePenalty + matchSimWeight·(1−sim)
 *                  a shifted word boundary ("يَأْبَ ٱلشُّهَدَآءُ" heard as "يأبش هداء":
 *                  the assimilated sun letter moves to the previous word)
 *    A merge is only allowed if the concatenation reaches the threshold AND is
 *    more similar than each single word, so a merge never swallows a word that
 *    simply was not recited or an unrelated extra word. The 2↔2 merge uses the
 *    plain Levenshtein similarity (no skeleton relaxation), because a long
 *    correct word could otherwise hide a wrong short neighbour.
 *
 * Why these costs:
 *  - substituteMax (1.4) < deleteOpen + insert (2): one misheard word in the
 *    middle is 'wrong' (with what was heard), not 'missing' + extra word.
 *  - insert (1) < substituteMax: trailing garbage after the last good match
 *    (hallucinations, unrelated words) becomes extra words and leaves the
 *    remaining reference 'pending' instead of turning it 'wrong' en masse. Only
 *    a trailing word quite similar to the next reference word (sim ≳ 0.63) is
 *    still reported as 'wrong'.
 *  - matchBonus (0.4) > deleteOpen − substituteMin: with a free end, "skip a
 *    word, then recite the next one" must beat "substitute and stop", so
 *    matches are rewarded.
 *  - deleteExtend (0.3) ≪ deleteOpen: skipping a whole verse and continuing is
 *    recognized as a block of 'missing' words once ~3 words match after it,
 *    instead of treating the continuation as extra words.
 *  - substituteFloorSim (0.4): below it all substitutions cost the same, so
 *    the exact similarity of clearly unrelated word pairs is never needed and
 *    is skipped via an O(1) upper bound (speed, especially on Hermes).
 *
 * Complexity: O(n·m) time and memory (n reference words, m transcript words).
 */
import { isSpellingVariant } from './differentWord';
import type { AlignmentResult, RefWord, WordResult, WordStatus } from '@/types';

import { normalizeWord, tokenizeDetailed } from './normalize';
import { codeWord, concatCoded, SimilarityScorer, similarityUpperBoundCoded, type CodedWord } from './similarity';

/** A word counts as correct if its similarity is at least this value. */
export const WORD_MATCH_THRESHOLD = 0.75;

export interface AlignCosts {
  /** Reward (negative cost) for a matched reference word. */
  matchBonus: number;
  /** Extra cost per (1 − similarity) of a match, to prefer better matches. */
  matchSimWeight: number;
  /** Substitution cost when the similarity is just below the threshold. */
  substituteMin: number;
  /** Substitution cost for unrelated words (similarity ≤ substituteFloorSim). */
  substituteMax: number;
  /** Similarity at or below which a substitution costs substituteMax. */
  substituteFloorSim: number;
  /** Cost of an extra transcript word. */
  insert: number;
  /** Cost of the first skipped reference word of a run. */
  deleteOpen: number;
  /** Cost of each further skipped reference word in the same run. */
  deleteExtend: number;
  /** Extra cost of a merge (1↔2 or 2↔1) compared to a plain match. */
  mergePenalty: number;
}

export const DEFAULT_ALIGN_COSTS: Readonly<AlignCosts> = Object.freeze({
  matchBonus: 0.4,
  matchSimWeight: 0.4,
  substituteMin: 0.8,
  substituteMax: 1.4,
  substituteFloorSim: 0.4,
  insert: 1,
  deleteOpen: 1,
  deleteExtend: 0.3,
  mergePenalty: 0.15,
});

export interface AlignOptions {
  /** Similarity needed for 'correct'. Default WORD_MATCH_THRESHOLD. */
  threshold?: number;
  /** Partial override of DEFAULT_ALIGN_COSTS. */
  costs?: Partial<AlignCosts>;
  /**
   * Second look at a tolerated 1:1 match that is not letter-identical: return
   * true if `heard` is really a different word → 'wrong' instead of 'correct'.
   */
  isDifferentWord?: (reference: string, heard: string) => boolean;
}

// Operation codes stored per DP cell (state "M" = last op is not a deletion).
const OP_MATCH = 1;
const OP_SUB = 2;
const OP_INS = 3;
const OP_MERGE12 = 4; // 1 ref ↔ 2 hyp
const OP_MERGE21 = 5; // 2 ref ↔ 1 hyp
const OP_MERGE22 = 6; // 2 ref ↔ 2 hyp (shifted word boundary)

const INF = Number.POSITIVE_INFINITY;

/**
 * Aligns a transcript with the reference words and classifies every
 * reference word as correct / wrong / missing / pending.
 *
 * `hypothesis` may be raw Whisper text (diacritics, punctuation); it is
 * normalized here. Run `cleanTranscript` first to remove hallucinations
 * (or use `evaluateRecitation`).
 */
export function alignRecitation(
  reference: RefWord[],
  hypothesis: string,
  options: AlignOptions = {},
): AlignmentResult {
  const threshold = options.threshold ?? WORD_MATCH_THRESHOLD;
  const costs: AlignCosts = { ...DEFAULT_ALIGN_COSTS, ...options.costs };

  // Reference words that normalize to nothing (a stray mark as its own
  // RefWord) take no part in the alignment; they get a status afterwards.
  const activeIndex: number[] = [];
  const refNorm: string[] = [];
  for (let k = 0; k < reference.length; k++) {
    const norm = normalizeWord(reference[k].display);
    if (norm.length > 0) {
      activeIndex.push(k);
      refNorm.push(norm);
    }
  }
  const hypTokens = tokenizeDetailed(hypothesis);
  const hypRaw = hypTokens.map((t) => t.raw);
  const hypNorm = hypTokens.map((t) => t.norm);

  const table = buildPairTable(refNorm, hypNorm, threshold, costs);
  const dp = runDp(table, threshold, costs);
  const path = backtrack(dp, hypRaw);
  for (let k = 0; k < activeIndex.length; k++) {
    const heard = path.heard[k];
    if (heard === undefined) continue;
    const display = reference[activeIndex[k]].display;
    if (path.status[k] === 'wrong') {
      // Short words fall below the threshold just because of Uthmani spelling (قَٰلَ / قال).
      if (isSpellingVariant(display, heard)) path.status[k] = 'correct';
    } else if (path.status[k] === 'correct' && options.isDifferentWord?.(display, heard)) {
      path.status[k] = 'wrong';
    }
  }
  return buildResult(reference, activeIndex, path);
}

// ---------------------------------------------------------------------------
// Pair table: similarities and diagonal costs per distinct word pair
// ---------------------------------------------------------------------------

interface PairTable {
  n: number;
  m: number;
  /** Number of distinct hypothesis words (row stride of the u* arrays). */
  uh: number;
  refId: Int32Array;
  hypId: Int32Array;
  refCoded: CodedWord[];
  hypCoded: CodedWord[];
  /** Similarity per distinct pair (0 if not computed because ≤ floorSim). */
  uSim: Float64Array;
  /** Match or substitution cost per distinct pair. */
  uDiag: Float64Array;
  /** OP_MATCH or OP_SUB per distinct pair. */
  uOp: Uint8Array;
  /** Per distinct ref word: hyp positions whose similarity is ≥ floorSim. */
  partialPositions: number[][];
  floorSim: number;
  scorer: SimilarityScorer;
}

/**
 * Similarities and diagonal costs, once per distinct (ref word, hyp word)
 * pair. Pairs whose O(1) upper bound is ≤ floorSim are not computed: every
 * similarity in [0, floorSim] gives the same substitution cost.
 */
function buildPairTable(refNorm: string[], hypNorm: string[], threshold: number, c: AlignCosts): PairTable {
  const floorSim = Math.min(c.substituteFloorSim, threshold);
  const refIds = internIds(refNorm);
  const hypIds = internIds(hypNorm);
  const uniqueRef = refIds.unique.map(codeWord);
  const uniqueHyp = hypIds.unique.map(codeWord);
  const ur = uniqueRef.length;
  const uh = uniqueHyp.length;
  const uSim = new Float64Array(ur * uh);
  const uDiag = new Float64Array(ur * uh).fill(c.substituteMax);
  const uOp = new Uint8Array(ur * uh).fill(OP_SUB);
  const partialHyp: number[][] = [];
  const subSlope = threshold > floorSim ? (c.substituteMax - c.substituteMin) / (threshold - floorSim) : 0;
  const scorer = new SimilarityScorer();

  for (let a = 0; a < ur; a++) {
    const ra = uniqueRef[a];
    const base = a * uh;
    const partial: number[] = [];
    for (let b = 0; b < uh; b++) {
      if (floorSim > 0 && similarityUpperBoundCoded(ra, uniqueHyp[b]) <= floorSim) continue;
      scorer.setPattern(ra);
      const s = scorer.similarity(uniqueHyp[b]);
      uSim[base + b] = s;
      if (s >= floorSim) partial.push(b);
      if (s >= threshold) {
        uDiag[base + b] = -c.matchBonus + c.matchSimWeight * (1 - s);
        uOp[base + b] = OP_MATCH;
      } else if (s > floorSim) {
        uDiag[base + b] = c.substituteMax - subSlope * (s - floorSim);
      }
    }
    partialHyp.push(partial);
  }

  // Positions of every distinct hyp word, then partial-match positions per ref word.
  const hypPositions: number[][] = Array.from({ length: uh }, () => []);
  for (let j = 0; j < hypIds.ids.length; j++) hypPositions[hypIds.ids[j]].push(j);
  const partialPositions = partialHyp.map((list) => {
    const positions: number[] = [];
    for (const b of list) for (const p of hypPositions[b]) positions.push(p);
    return positions;
  });

  return {
    n: refNorm.length,
    m: hypNorm.length,
    uh,
    refId: refIds.ids,
    hypId: hypIds.ids,
    refCoded: Array.from(refIds.ids, (id) => uniqueRef[id]),
    hypCoded: Array.from(hypIds.ids, (id) => uniqueHyp[id]),
    uSim,
    uDiag,
    uOp,
    partialPositions,
    floorSim,
    scorer,
  };
}

// ---------------------------------------------------------------------------
// Dynamic programming
// ---------------------------------------------------------------------------

interface DpResult {
  n: number;
  m: number;
  W: number;
  /** Best cost with last op not a deletion. */
  M: Float64Array;
  /** Best cost with last op a deletion. */
  G: Float64Array;
  opM: Uint8Array;
  /** 0 = gap opened from M, 1 = gap extended from G. */
  opG: Uint8Array;
  /** Row where the alignment ends (free end in the reference). */
  endI: number;
}

function runDp(t: PairTable, threshold: number, c: AlignCosts): DpResult {
  const { n, m } = t;
  const W = m + 1;
  const size = (n + 1) * W;
  const M = new Float64Array(size);
  const G = new Float64Array(size);
  const B = new Float64Array(size); // min(M, G)
  const opM = new Uint8Array(size);
  const opG = new Uint8Array(size);
  const merge12 = new Float64Array(W);
  const merge21 = new Float64Array(W);
  const merge22 = new Float64Array(W);
  const hypPairs: (CodedWord | undefined)[] = new Array<CodedWord | undefined>(Math.max(0, m - 1));

  M[0] = 0;
  G[0] = INF;
  B[0] = 0;
  for (let j = 1; j <= m; j++) {
    M[j] = M[j - 1] + c.insert;
    opM[j] = OP_INS;
    G[j] = INF;
    B[j] = M[j];
  }

  for (let i = 1; i <= n; i++) {
    computeMerges12(t, i - 1, threshold, c, merge12, hypPairs);
    computeMerges21(t, i - 1, threshold, c, merge21);
    computeMerges22(t, i - 1, threshold, c, merge22, hypPairs);
    fillRow(
      i * W,
      m,
      W,
      M,
      G,
      B,
      opM,
      opG,
      t.uDiag,
      t.uOp,
      t.refId[i - 1] * t.uh,
      t.hypId,
      merge12,
      merge21,
      merge22,
      c.insert,
      c.deleteOpen,
      c.deleteExtend,
    );
  }

  // Free end in the reference: best row in the last column (the smallest
  // such row on ties, i.e. never claim more was recited than necessary).
  let endI = 0;
  let endCost = B[m];
  for (let i = 1; i <= n; i++) {
    const v = B[i * W + m];
    if (v < endCost) {
      endCost = v;
      endI = i;
    }
  }
  return { n, m, W, M, G, opM, opG, endI };
}

/** One DP row (reference word i-1 against all hyp words). Hot loop. */
function fillRow(
  row: number,
  m: number,
  W: number,
  M: Float64Array,
  G: Float64Array,
  B: Float64Array,
  opM: Uint8Array,
  opG: Uint8Array,
  uDiag: Float64Array,
  uOp: Uint8Array,
  uRow: number,
  hypId: Int32Array,
  merge12: Float64Array,
  merge21: Float64Array,
  merge22: Float64Array,
  insertCost: number,
  deleteOpen: number,
  deleteExtend: number,
): void {
  const up = row - W;

  // j = 0: only deletions.
  let gOpen = M[up] + deleteOpen;
  let gExt = G[up] + deleteExtend;
  if (gExt < gOpen) {
    G[row] = gExt;
    opG[row] = 1;
  } else {
    G[row] = gOpen;
    opG[row] = 0;
  }
  M[row] = INF;
  B[row] = G[row];

  for (let j = 1; j <= m; j++) {
    const idx = row + j;

    // Deletion of the reference word.
    let g: number;
    gOpen = M[up + j] + deleteOpen;
    gExt = G[up + j] + deleteExtend;
    if (gExt < gOpen) {
      g = gExt;
      opG[idx] = 1;
    } else {
      g = gOpen;
      opG[idx] = 0;
    }
    G[idx] = g;

    // Match / substitution with hyp word j-1.
    const d = uRow + hypId[j - 1];
    let bestCost = B[up + j - 1] + uDiag[d];
    let bestOp = uOp[d];

    const m12 = merge12[j];
    if (m12 !== INF) {
      const cost = B[up + j - 2] + m12;
      if (cost < bestCost) {
        bestCost = cost;
        bestOp = OP_MERGE12;
      }
    }

    const m21 = merge21[j];
    if (m21 !== INF) {
      const cost = B[up - W + j - 1] + m21;
      if (cost < bestCost) {
        bestCost = cost;
        bestOp = OP_MERGE21;
      }
    }

    const m22 = merge22[j];
    if (m22 !== INF) {
      const cost = B[up - W + j - 2] + m22;
      if (cost < bestCost) {
        bestCost = cost;
        bestOp = OP_MERGE22;
      }
    }

    // Insertion of hyp word j-1.
    const ins = B[idx - 1] + insertCost;
    if (ins < bestCost) {
      bestCost = ins;
      bestOp = OP_INS;
    }

    M[idx] = bestCost;
    opM[idx] = bestOp;
    B[idx] = bestCost <= g ? bestCost : g;
  }
}

/**
 * Merge 1↔2 costs for reference word ri: merge12[j] is the cost of matching
 * ri with hyp words (j-2, j-1), INF if not allowed. Only positions where one
 * of the two hyp words already resembles ri (similarity ≥ floorSim) are tried.
 */
function computeMerges12(
  t: PairTable,
  ri: number,
  threshold: number,
  c: AlignCosts,
  merge12: Float64Array,
  hypPairs: (CodedWord | undefined)[],
): void {
  merge12.fill(INF);
  const positions = t.partialPositions[t.refId[ri]];
  if (positions.length === 0 || t.m < 2) return;
  const uRow = t.refId[ri] * t.uh;
  for (const p of positions) {
    // p as first word (j = p + 2) or as second word (j = p + 1).
    for (let j = p + 1; j <= p + 2; j++) {
      if (j < 2 || j > t.m || merge12[j] !== INF) continue;
      let pair = hypPairs[j - 2];
      if (pair === undefined) {
        pair = concatCoded(t.hypCoded[j - 2], t.hypCoded[j - 1]);
        hypPairs[j - 2] = pair;
      }
      if (similarityUpperBoundCoded(t.refCoded[ri], pair) < threshold) continue;
      t.scorer.setPattern(t.refCoded[ri]);
      const sc = t.scorer.similarity(pair);
      if (sc >= threshold && sc > t.uSim[uRow + t.hypId[j - 2]] && sc > t.uSim[uRow + t.hypId[j - 1]]) {
        merge12[j] = -c.matchBonus + c.matchSimWeight * (1 - sc) + c.mergePenalty;
      }
    }
  }
}

/**
 * Merge 2↔1 costs for reference words (ri-1, ri): merge21[j] is the cost of
 * matching both with hyp word j-1, INF if not allowed. The match bonus counts
 * for both reference words, the similarity penalty once.
 */
function computeMerges21(t: PairTable, ri: number, threshold: number, c: AlignCosts, merge21: Float64Array): void {
  merge21.fill(INF);
  if (ri < 1) return;
  const first = t.partialPositions[t.refId[ri - 1]];
  const second = t.partialPositions[t.refId[ri]];
  if (first.length === 0 && second.length === 0) return;
  const uRowPrev = t.refId[ri - 1] * t.uh;
  const uRow = t.refId[ri] * t.uh;
  let pattern: CodedWord | null = null;
  for (let list = 0; list < 2; list++) {
    for (const p of list === 0 ? first : second) {
      const j = p + 1;
      if (merge21[j] !== INF) continue;
      if (pattern === null) pattern = concatCoded(t.refCoded[ri - 1], t.refCoded[ri]);
      const h = t.hypCoded[p];
      if (similarityUpperBoundCoded(pattern, h) < threshold) continue;
      t.scorer.setPattern(pattern);
      const sc = t.scorer.similarity(h);
      if (sc >= threshold && sc > t.uSim[uRowPrev + t.hypId[p]] && sc > t.uSim[uRow + t.hypId[p]]) {
        merge21[j] = -2 * c.matchBonus + c.matchSimWeight * (1 - sc) + c.mergePenalty;
      }
    }
  }
}

/**
 * Merge 2↔2 costs for reference words (ri-1, ri): merge22[j] is the cost of
 * matching both with hyp words (j-2, j-1) when the word boundary is shifted,
 * INF if not allowed. Plain Levenshtein similarity only; the concatenation
 * must beat both words of the plain pairing (ri-1↔j-2, ri↔j-1).
 */
function computeMerges22(
  t: PairTable,
  ri: number,
  threshold: number,
  c: AlignCosts,
  merge22: Float64Array,
  hypPairs: (CodedWord | undefined)[],
): void {
  merge22.fill(INF);
  if (ri < 1 || t.m < 2) return;
  const first = t.partialPositions[t.refId[ri - 1]];
  const second = t.partialPositions[t.refId[ri]];
  if (first.length === 0 && second.length === 0) return;
  const uRowPrev = t.refId[ri - 1] * t.uh;
  const uRow = t.refId[ri] * t.uh;
  let pattern: CodedWord | null = null;
  const tried = new Set<number>();
  for (let list = 0; list < 2; list++) {
    for (const p of list === 0 ? first : second) {
      for (let j = p + 1; j <= p + 2; j++) {
        if (j < 2 || j > t.m || tried.has(j)) continue;
        tried.add(j);
        const s1 = t.uSim[uRowPrev + t.hypId[j - 2]];
        const s2 = t.uSim[uRow + t.hypId[j - 1]];
        if (s1 >= threshold && s2 >= threshold) continue; // plain pairing is fine
        let pair = hypPairs[j - 2];
        if (pair === undefined) {
          pair = concatCoded(t.hypCoded[j - 2], t.hypCoded[j - 1]);
          hypPairs[j - 2] = pair;
        }
        if (pattern === null) pattern = concatCoded(t.refCoded[ri - 1], t.refCoded[ri]);
        if (similarityUpperBoundCoded(pattern, pair) < threshold) continue;
        t.scorer.setPattern(pattern);
        const sc = t.scorer.directSimilarity(pair);
        if (sc >= threshold && sc > s1 && sc > s2) {
          merge22[j] = -2 * c.matchBonus + c.matchSimWeight * (1 - sc) + c.mergePenalty;
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Backtracking and result
// ---------------------------------------------------------------------------

interface AlignedPath {
  /** Status per active reference word. */
  status: WordStatus[];
  /** Heard word per active reference word (only for 'wrong'). */
  heard: (string | undefined)[];
  extras: string[];
}

function backtrack(dp: DpResult, hypRaw: string[]): AlignedPath {
  const { n, W, M, G, opM, opG } = dp;
  const status: WordStatus[] = new Array<WordStatus>(n).fill('pending');
  const heard: (string | undefined)[] = new Array<string | undefined>(n);
  const extras: string[] = [];
  let i = dp.endI;
  let j = dp.m;
  let inGap = !(M[i * W + j] <= G[i * W + j]);
  while (i > 0 || j > 0) {
    const idx = i * W + j;
    if (inGap) {
      status[i - 1] = 'missing';
      inGap = opG[idx] === 1;
      i -= 1;
      continue;
    }
    switch (opM[idx]) {
      case OP_MATCH:
        status[i - 1] = 'correct';
        heard[i - 1] = hypRaw[j - 1];
        i -= 1;
        j -= 1;
        break;
      case OP_SUB:
        status[i - 1] = 'wrong';
        heard[i - 1] = hypRaw[j - 1];
        i -= 1;
        j -= 1;
        break;
      case OP_MERGE12:
        status[i - 1] = 'correct';
        i -= 1;
        j -= 2;
        break;
      case OP_MERGE21:
        status[i - 1] = 'correct';
        status[i - 2] = 'correct';
        i -= 2;
        j -= 1;
        break;
      case OP_MERGE22:
        status[i - 1] = 'correct';
        status[i - 2] = 'correct';
        i -= 2;
        j -= 2;
        break;
      case OP_INS:
        extras.push(hypRaw[j - 1]);
        j -= 1;
        break;
      default:
        throw new Error(`alignRecitation: invalid backtrack state at (${i}, ${j})`);
    }
    const nidx = i * W + j;
    inGap = !(M[nidx] <= G[nidx]);
  }
  extras.reverse();
  return { status, heard, extras };
}

function buildResult(reference: RefWord[], activeIndex: number[], path: AlignedPath): AlignmentResult {
  const words: WordResult[] = new Array<WordResult>(reference.length);
  const statusOf = new Array<WordStatus | undefined>(reference.length);
  for (let k = 0; k < activeIndex.length; k++) {
    const refIdx = activeIndex[k];
    const st = path.status[k];
    statusOf[refIdx] = st;
    const w: WordResult = { ...reference[refIdx], status: st };
    if (st === 'wrong' && path.heard[k] !== undefined) w.heard = path.heard[k];
    words[refIdx] = w;
  }
  for (let k = 0; k < reference.length; k++) {
    if (words[k] !== undefined) continue;
    words[k] = { ...reference[k], status: inheritedStatus(statusOf, k) };
  }

  let correctCount = 0;
  let recitedCount = 0;
  for (const w of words) {
    if (w.status === 'correct') correctCount++;
    if (w.status !== 'pending') recitedCount++;
  }
  return { words, extraWords: path.extras, recitedCount, correctCount };
}

/**
 * Status for a mark-only reference word (only possible if the caller did not
 * attach marks to a neighbouring word): a mark cannot be mis-recited, so it is
 * 'correct' inside the recited range (nearest real word before it – or, at the
 * very start, after it – was reached) and 'pending' otherwise.
 */
function inheritedStatus(statusOf: (WordStatus | undefined)[], k: number): WordStatus {
  for (let p = k - 1; p >= 0; p--) {
    const s = statusOf[p];
    if (s !== undefined) return s === 'pending' ? 'pending' : 'correct';
  }
  for (let p = k + 1; p < statusOf.length; p++) {
    const s = statusOf[p];
    if (s !== undefined) return s === 'pending' ? 'pending' : 'correct';
  }
  return 'pending';
}

function internIds(words: string[]): { ids: Int32Array; unique: string[] } {
  const map = new Map<string, number>();
  const unique: string[] = [];
  const ids = new Int32Array(words.length);
  for (let k = 0; k < words.length; k++) {
    let id = map.get(words[k]);
    if (id === undefined) {
      id = unique.length;
      unique.push(words[k]);
      map.set(words[k], id);
    }
    ids[k] = id;
  }
  return { ids, unique };
}

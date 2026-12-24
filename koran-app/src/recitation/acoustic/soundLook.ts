/**
 * Laute genau prüfen: Endvokale, Vokale im Wort, ähnliche Buchstaben.
 *
 * Das Buchstaben-Modell kennt den Koran auswendig. Im ganzen Vers schreibt es deshalb oft den bekannten Vokal hin,
 * auch wenn ein anderer gesagt wurde. Ohne Nachbarwörter fehlt ihm dieser Halt. Darum werden Wörter einzeln
 * ausgeschnitten, durcheinander und mit kurzer Stille dazwischen aneinandergehängt und so in EINEM Aufruf angehört.
 * Was dort verdächtig klingt, wird noch zusammen mit dem nächsten Wort gehört: Erst da ist der Endvokal ganz zu hören.
 *
 * Messwerte: tools/model/acoustic-test/README.md.
 */
import type { RefWord, Strictness } from '@/types';

import type { FrameSpan } from './alignAcoustic';
import { breathe } from './pace';
import { ALIF_WASL, scoreChanges, soundChanges, type SoundChange } from './soundCheck';
import { alignOutputs, modelOutputs } from './soundScore';
import { SAMPLES_PER_FRAME } from './vocab';
import { SPACE } from './wordCheck';

/** Hört einen zusammengesetzten Ton an, ohne Stille zu kürzen; liefert log-Wahrscheinlichkeiten ([Rahmen][63]). */
export type HearChain = (pcm: Int16Array) => Promise<{ frames: number; logProbs: Float32Array }>;

/** Stille zwischen zwei Ausschnitten einer Kette. */
const GAP_FRAMES = 5;
const WORDS_PER_CHAIN = 6;
const PAIRS_PER_CHAIN = 4;

/** Das Modell meldet einen Buchstaben etwas nach seinem Anfang: früher anfangen, vor dem nächsten Wort aufhören. */
const LEAD_FRAMES = 4;
const BEFORE_NEXT_FRAMES = 3;
/** Ohne nächstes Wort: so viel Ton nach dem letzten Zeichen. */
const TAIL_FRAMES = 5;
/** So weit reicht der Ton um ein Wort höchstens, wenn daneben nichts erkannt wurde. */
const REACH_FRAMES = 8;

/** Pause = so viele Rahmen am Stück leiser als dieser Anteil der lautesten Stelle: Dann entfällt der Endvokal (Waqf). */
const PAUSE_FRAMES = 3;
const PAUSE_LEVEL = 0.04;

export interface SoundFinding {
  change: SoundChange;
  /** sicher genug für einen Fehler, sonst nur ein Hinweis */
  sure: boolean;
}

export interface SoundInput {
  reference: readonly RefWord[];
  /** wo jedes richtig gefundene Wort steht; `null` = nicht prüfen */
  spans: readonly (FrameSpan | null)[];
  logProbs: Float32Array;
  frames: number;
  /** Ton ohne Stille, passend zu den Rahmen */
  pcm: Int16Array;
  sampleAt: (frame: number) => number;
  hear: HearChain;
  strictness: Strictness;
}

interface Place {
  index: number;
  changes: SoundChange[];
  /** Zeichen des Wortes [from, to), Ende des vorigen und Anfang des nächsten Wortes */
  from: number;
  to: number;
  before: number;
  next: number;
  /** Das nächste Wort schließt ohne Pause an. */
  joined: boolean;
}

function loudness(pcm: Int16Array, from: number, to: number): number {
  let sum = 0;
  for (let k = from; k < to; k++) sum += pcm[k] * pcm[k];
  return Math.sqrt(sum / Math.max(1, to - from));
}

/** Rahmen, in denen es (fast) still ist. Exportiert für record-fixture.mjs. */
export function quietFrames(pcm: Int16Array, frames: number, sampleAt: (frame: number) => number): Uint8Array {
  const levels = Float32Array.from({ length: frames }, (_, t) => loudness(pcm, sampleAt(t), sampleAt(t + 1)));
  const quiet = PAUSE_LEVEL * levels.reduce((a, b) => Math.max(a, b), 0);
  return Uint8Array.from(levels, (x) => (x < quiet ? 1 : 0));
}

/** Findet jedes Wort auf das Zeichen genau und sammelt seine möglichen Abweichungen. */
async function findPlaces({ reference, spans, logProbs, frames, pcm, sampleAt }: SoundInput): Promise<Place[]> {
  const quiet = quietFrames(pcm, frames, sampleAt);
  const hasPause = (from: number, to: number): boolean => {
    for (let t = Math.max(0, from), run = 0; t <= to && t < frames; t++) {
      run = quiet[t] ? run + 1 : 0;
      if (run >= PAUSE_FRAMES) return true;
    }
    return false;
  };
  const places: Place[] = [];
  for (let i = 0; i < reference.length; i++) {
    const span = spans[i];
    if (!span) continue;
    await breathe();
    const left = spans[i - 1];
    const right = spans[i + 1];
    const hasLeft = !!left && left.to <= span.from;
    const hasRight = !!right && right.from >= span.to;
    const words = [...(hasLeft ? [reference[i - 1].display] : []), reference[i].display, ...(hasRight ? [reference[i + 1].display] : [])];
    const at = hasLeft ? 1 : 0;
    const area = { from: hasLeft ? left.from : Math.max(0, span.from - 3), to: hasRight ? right.to : Math.min(frames, span.to + 3) };
    const start = hasLeft ? modelOutputs(words[0]).length + 1 : 0;
    const length = modelOutputs(words[at]).length;
    const outputs = words.flatMap((w, k) => (k > 0 ? [SPACE, ...modelOutputs(w)] : modelOutputs(w)));
    const signs = length > 0 ? alignOutputs(logProbs, outputs, area.from, area.to) : null;
    if (!signs) continue;
    const from = signs[start].from;
    const to = signs[start + length - 1].to;
    const next = hasRight ? signs[start + length + 1].from : Math.min(frames, to + REACH_FRAMES);
    const joined = hasRight && !hasPause(to - 4, next);
    const following = reference[i + 1];
    // Am Versende halten fast alle an. Beginnt der nächste Vers mit Hamzat al-Wasl, klingt dessen erster Vokal
    // sonst wie eine falsche Endung (nastaʿin | ihdina).
    const stopped = !joined || (following.verse !== reference[i].verse && following.display.startsWith(ALIF_WASL));
    const changes = soundChanges(words[at], { stopped, next: following?.display ?? null });
    if (changes.length === 0) continue;
    places.push({ index: i, changes, from, to, before: hasLeft ? signs[start - 2].to : Math.max(0, from - REACH_FRAMES), next, joined });
  }
  return places;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Reihenfolge, in der Nachbarwörter nicht nebeneinander liegen; sonst erkennt das Modell den Vers wieder. */
export function scattered(n: number): number[] {
  let step = Math.max(1, n - 1);
  if (n > 3) for (step = Math.max(2, Math.floor(n / 2.6)); gcd(step, n) !== 1; ) step++;
  return Array.from({ length: n }, (_, i) => ((i + 1) * step) % n);
}

/** Hängt Ausschnitte mit Stille dazwischen aneinander und hört sie in einem Aufruf an. */
async function hearChain(clips: readonly Int16Array[], hear: HearChain): Promise<{ logProbs: Float32Array; spans: FrameSpan[] }> {
  const starts: number[] = [];
  let total = GAP_FRAMES;
  for (const clip of clips) {
    starts.push(total);
    total += Math.ceil(clip.length / SAMPLES_PER_FRAME) + GAP_FRAMES;
  }
  const pcm = new Int16Array(total * SAMPLES_PER_FRAME);
  clips.forEach((clip, k) => pcm.set(clip, starts[k] * SAMPLES_PER_FRAME));
  const { frames, logProbs } = await hear(pcm);
  return {
    logProbs,
    spans: clips.map((clip, k) => ({
      from: Math.max(0, starts[k] - 1),
      to: Math.min(frames, starts[k] + Math.ceil(clip.length / SAMPLES_PER_FRAME) + 2),
    })),
  };
}

/** Wie `SoundKind`, nur feiner: Jede Art klingt für das Modell verschieden deutlich und hat eine eigene Grenze. */
type Sort = 'ending' | 'tanwin' | 'mixed' | 'vowel' | 'lost' | 'letter';

const TANWIN = /[\u064b-\u064d]/;
const count = (word: string, sign: string): number => word.split(sign).length;

function sortOf(own: string, { kind, word }: SoundChange): Sort {
  if (kind === 'letter') return 'letter';
  if (kind === 'vowel') return count(word, '\u0652') > count(own, '\u0652') ? 'lost' : 'vowel';
  const tanwin = TANWIN.test(own);
  if (tanwin !== TANWIN.test(word)) return 'mixed'; // hudan statt huda
  return tanwin ? 'tanwin' : 'ending';
}

const needsNext = (sort: Sort): boolean => sort === 'ending' || sort === 'tanwin' || sort === 'mixed';

/**
 * Ab hier zählt eine Abweichung (log, wie viel besser sie zum Ton passt als der Soll-Text). An Laien so gewählt,
 * dass richtig gelesene Wörter selten auffallen; Messung im README.
 */
const LIMITS: Record<Strictness, Record<Sort, number>> = {
  normal: { ending: 1.5, tanwin: 1.5, mixed: 3, vowel: 1.8, lost: 1.5, letter: 3.5 },
  strict: { ending: 0.7, tanwin: 0.5, mixed: 2, vowel: 1.2, lost: 0.9, letter: 2 },
};
/** Ab hier ist ein anderer Buchstabe ein Fehler und nicht nur ein Hinweis. */
const SURE_LETTER = 8;
/** Eine Endung, die einzeln so klar richtig klingt, wird mit dem nächsten Wort zusammen nicht mehr falsch. */
const ENDING_WORTH_PAIR = -1;
/** Laute im Wort dürfen zusammen mit dem nächsten Wort so viel schwächer abweichen: Dort hilft das Gedächtnis mit. */
const PAIR_BONUS = 1;
/** Ohne zweiten Ausschnitt muss der einzelne deutlicher sein. */
const NO_PAIR_MALUS = 1;

/** Ein Ausschnitt allein soll nicht alles entscheiden. */
const CLAMP = 10;
const clamp = (x: number): number => Math.max(-CLAMP, Math.min(CLAMP, x));

function combine(sort: Sort, alone: number, pair: number | undefined): number {
  if (needsNext(sort)) {
    if (pair === undefined) return -Infinity;
    const both = (clamp(alone) + clamp(pair)) / 2;
    // Tanwin geht oft im nächsten Buchstaben auf (hudan min): Das -n muss auch im Wort allein fehlen oder da sein.
    return sort === 'mixed' ? Math.min(alone, both) : both;
  }
  if (pair === undefined) return clamp(alone) - NO_PAIR_MALUS;
  return Math.min(clamp(alone), (clamp(alone) + clamp(pair)) / 2 + PAIR_BONUS);
}

/** Sucht in allen richtig gefundenen Wörtern nach falschen Lauten. Schlüssel: Stelle in `reference`. */
export async function lookAtSounds(input: SoundInput): Promise<Map<number, SoundFinding>> {
  const { reference, spans, pcm, sampleAt, hear, strictness } = input;
  const places = await findPlaces(input);
  const byIndex = new Map(places.map((p) => [p.index, p]));
  const cut = (p: Place, to: number): Int16Array => pcm.subarray(sampleAt(Math.max(0, p.before - 1, p.from - LEAD_FRAMES)), sampleAt(to));
  const pairEnd = (p: Place): number => {
    const next = byIndex.get(p.index + 1);
    return next ? Math.min(next.next, next.to + TAIL_FRAMES) : (spans[p.index + 1] as FrameSpan).to;
  };
  const order = scattered(places.length).map((k) => places[k]);

  const alone = new Map<number, number[]>();
  for (let k = 0; k < order.length; ) {
    // Ein letztes Wort allein hätte zu wenig Ton um sich: lieber eine Kette länger machen.
    const size = order.length - k === WORDS_PER_CHAIN + 1 ? WORDS_PER_CHAIN + 1 : WORDS_PER_CHAIN;
    const group = order.slice(k, (k += size));
    const heard = await hearChain(group.map((p) => cut(p, Math.min(p.next - BEFORE_NEXT_FRAMES, p.to + TAIL_FRAMES))), hear);
    group.forEach((p, j) => {
      const scores = scoreChanges(heard.logProbs, heard.spans[j], [reference[p.index].display], 0, p.changes);
      if (scores) alone.set(p.index, scores);
    });
  }

  const limits = LIMITS[strictness];
  const sorts = new Map(places.map((p) => [p.index, p.changes.map((c) => sortOf(reference[p.index].display, c))]));
  const sortsOf = (p: Place): Sort[] => sorts.get(p.index) ?? [];
  const isDoubtful = (p: Place): boolean =>
    p.joined && sortsOf(p).some((sort, k) => (alone.get(p.index)?.[k] ?? -Infinity) > (needsNext(sort) ? ENDING_WORTH_PAIR : limits[sort]));
  const doubtful = order.filter(isDoubtful);
  const pair = new Map<number, number[]>();
  for (let k = 0; k < doubtful.length; k += PAIRS_PER_CHAIN) {
    const group = doubtful.slice(k, k + PAIRS_PER_CHAIN);
    const heard = await hearChain(group.map((p) => cut(p, pairEnd(p))), hear);
    group.forEach((p, j) => {
      const words = [reference[p.index].display, reference[p.index + 1].display];
      const scores = scoreChanges(heard.logProbs, heard.spans[j], words, 0, p.changes);
      if (scores) pair.set(p.index, scores);
    });
  }

  const findings = new Map<number, SoundFinding>();
  for (const p of places) {
    const single = alone.get(p.index);
    if (!single) continue;
    let best = 0;
    sortsOf(p).forEach((sort, k) => {
      const score = combine(sort, single[k], pair.get(p.index)?.[k]);
      if (score - limits[sort] <= best) return;
      best = score - limits[sort];
      findings.set(p.index, { change: p.changes[k], sure: sort === 'letter' && score >= SURE_LETTER });
    });
  }
  return findings;
}

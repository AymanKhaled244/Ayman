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
import type { RefWord } from '@/types';

import type { FrameSpan } from './alignAcoustic';
import { breathe } from './pace';
import { freeSound } from './readings';
import { ALIF_WASL, scoreChanges, soundChanges, type SoundChange } from './soundCheck';
import { alignOutputs, modelOutputs } from './soundScore';
import { typicalSlip } from './typical';
import { gatherOpinions, judge, limitFor, spellSlip, SURE, type Ears } from './verdict';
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

/**
 * Lange Dehnungen (bis zu 3 s) machen die Ketten teuer und sagen über die Laute daneben nichts: Von einer Strecke ohne
 * neues Zeichen bleiben nur so viele Rahmen am Anfang und am Ende.
 */
const HOLD_FRAMES = 6;
/** So viele Samples weich überblenden, damit die Naht nicht knackt. */
const SEAM_SAMPLES = 160;

/**
 * Das Gedächtnis des Modells überdeckt einen falschen Laut im ganzen Stück, aber selten völlig: Ist jede Abweichung dort
 * so aussichtslos (log), wird das Wort nicht einzeln gehört. Gemessen: Das spart ein Drittel der Wörter, von 177
 * gefundenen echten Fehlern bleiben 174.
 */
const CLEARLY_RIGHT = -18;
/** Dafür zählen auch winzige Wahrscheinlichkeiten. */
const FAINT = 1e-12;
/** So viele Rahmen (90 s) werden je Aufnahme höchstens einzeln gehört, in langen Aufnahmen die verdächtigsten Wörter. */
const MAX_CHAIN_FRAMES = 2250;

/** Pause = so viele Rahmen am Stück leiser als dieser Anteil der lautesten Stelle: Dann entfällt der Endvokal (Waqf). */
const PAUSE_FRAMES = 3;
const PAUSE_LEVEL = 0.04;
/** Bei Rauschen wird es nie so leise: Dann zählt der leiseste Moment der Aufnahme und etwas darüber, bis zu dieser Grenze. */
const ABOVE_NOISE = 1.3;
const MAX_NOISE_LEVEL = 0.08;
/**
 * An einem Pausenzeichen wird meist angehalten, und Hall füllt die Pause. Verbunden gelesen folgt das nächste Wort dort
 * nach höchstens 7 Rahmen, angehalten nach mindestens 9 (gemessen an 4 Rezitatoren) und mit einer leiseren Stelle.
 */
const SIGN_PAUSE_FRAMES = 9;
const SIGN_PAUSE_LEVEL = 0.15;
const PAUSE_SIGN = /[\u06d6-\u06db]/;

export interface SoundFinding {
  /** das Wort, wie es gehört wurde */
  heard: string;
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
  /** Aussprache-Modelle, falls geladen: Dann entscheiden sie (`verdict.ts`). */
  ears?: Ears;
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
  /** Wie gut jede Abweichung schon im ganzen Stück passt (log), sonst leer; `suspicion` = die beste davon. */
  whole: number[];
  suspicion: number;
}

function loudness(pcm: Int16Array, from: number, to: number): number {
  let sum = 0;
  for (let k = from; k < to; k++) sum += pcm[k] * pcm[k];
  return Math.sqrt(sum / Math.max(1, to - from));
}

/** Lautstärke je Rahmen, 1 = lauteste Stelle. Exportiert für record-fixture.mjs. */
export function frameLevels(pcm: Int16Array, frames: number, sampleAt: (frame: number) => number): Float32Array {
  const levels = Float32Array.from({ length: frames }, (_, t) => loudness(pcm, sampleAt(t), sampleAt(t + 1)));
  const loudest = levels.reduce((a, b) => Math.max(a, b), 0);
  return loudest > 0 ? levels.map((x) => x / loudest) : levels;
}

/** Leiseste Stelle in [from, to], über `PAUSE_FRAMES` Rahmen gehalten (1 = so laut wie die lauteste Stelle). */
function quietest(levels: Float32Array, from: number, to: number): number {
  let least = 1;
  for (let t = Math.max(0, from); t + PAUSE_FRAMES - 1 <= to && t + PAUSE_FRAMES <= levels.length; t++) {
    let loudest = 0;
    for (let k = t; k < t + PAUSE_FRAMES; k++) loudest = Math.max(loudest, levels[k]);
    least = Math.min(least, loudest);
  }
  return least;
}

/** Findet jedes Wort auf das Zeichen genau und sammelt seine möglichen Abweichungen. */
async function findPlaces({ reference, spans, logProbs, frames, pcm, sampleAt }: SoundInput): Promise<{ places: Place[]; holds: FrameSpan[]; ends: Map<number, number>; stopped: Set<number> }> {
  const levels = frameLevels(pcm, frames, sampleAt);
  const pauseLevel = Math.max(PAUSE_LEVEL, Math.min(MAX_NOISE_LEVEL, ABOVE_NOISE * quietest(levels, 0, frames - 1)));
  /** Wird zwischen dem letzten Zeichen (bis `to`) und dem nächsten Wort angehalten? */
  const hasPause = (word: string, to: number, next: number): boolean => {
    const level = quietest(levels, to - 4, next);
    return level < pauseLevel || (PAUSE_SIGN.test(word) && next - to >= SIGN_PAUSE_FRAMES && level < SIGN_PAUSE_LEVEL);
  };
  const places: Place[] = [];
  const holds: FrameSpan[] = [];
  const ends = new Map<number, number>(); // Ende jedes Wortes mit etwas Ton danach
  const pausesAfter = new Set<number>();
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
    for (let k = start + 1; k < start + length; k++) {
      const hold = { from: signs[k - 1].to + HOLD_FRAMES, to: signs[k].from - HOLD_FRAMES };
      if (hold.from < hold.to) holds.push(hold);
    }
    const next = hasRight ? signs[start + length + 1].from : Math.min(frames, to + REACH_FRAMES);
    ends.set(i, Math.min(next, to + TAIL_FRAMES));
    const joined = hasRight && !hasPause(words[at], to, next);
    if (!joined) pausesAfter.add(i);
    const following = reference[i + 1];
    // Am Versende halten fast alle an. Beginnt der nächste Vers mit Hamzat al-Wasl, klingt dessen erster Vokal
    // sonst wie eine falsche Endung (nastaʿin | ihdina).
    const stopped = !joined || (following.verse !== reference[i].verse && following.display.startsWith(ALIF_WASL));
    const changes = soundChanges(words[at], { stopped, next: following?.display ?? null, free: freeSound(reference[i]) });
    if (changes.length === 0) continue;
    const first = joined
      ? scoreChanges(logProbs, { from: Math.max(0, from - 1), to: right.to }, [words[at], words[at + 1]], 0, changes, FAINT)
      : scoreChanges(logProbs, { from: Math.max(0, from - 1), to: next }, [words[at]], 0, changes, FAINT);
    const suspicion = Math.max(...(first ?? [0]));
    if (suspicion < CLEARLY_RIGHT) continue;
    places.push({ index: i, changes, whole: first ?? [], suspicion, from, to, before: hasLeft ? signs[start - 2].to : Math.max(0, from - REACH_FRAMES), next, joined });
  }
  return { places, holds: holds.sort((a, b) => a.from - b.from), ends, stopped: pausesAfter };
}

/** Ton der Rahmen [from, to) ohne die Mitte langer Dehnungen. */
function cutOut(pcm: Int16Array, sampleAt: (frame: number) => number, holds: readonly FrameSpan[], from: number, to: number): Int16Array {
  const pieces: { start: number; end: number }[] = [];
  let at = from;
  for (const hold of holds) {
    if (hold.from <= at || hold.to >= to) continue;
    pieces.push({ start: sampleAt(at), end: sampleAt(hold.from) });
    at = hold.to;
  }
  pieces.push({ start: sampleAt(at), end: sampleAt(to) });
  const out = new Int16Array(pieces.reduce((n, p) => n + p.end - p.start, 0));
  let length = 0;
  pieces.forEach(({ start, end }, i) => {
    out.set(pcm.subarray(start, end), length);
    // An der Naht klingt der Ton davor kurz weiter und geht in das nächste Stück über.
    for (let k = 0; i > 0 && k < SEAM_SAMPLES && k < end - start; k++) {
      const share = k / SEAM_SAMPLES;
      out[length + k] = Math.round(out[length + k] * share + pcm[pieces[i - 1].end + k] * (1 - share));
    }
    length += end - start;
  });
  return out;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Reihenfolge, in der Nachbarwörter nicht nebeneinander liegen; sonst erkennt das Modell den Vers wieder. */
export function scattered(n: number): number[] {
  let step = Math.max(1, n - 1);
  if (n > 3) for (step = Math.max(2, Math.floor(n / 2.6)); gcd(step, n) !== 1; ) step++;
  return Array.from({ length: n }, (_, i) => ((i + 1) * step) % n);
}

/** Die verdächtigsten Wörter, die zusammen in `MAX_CHAIN_FRAMES` passen, in Textfolge. */
function withinBudget(places: readonly Place[], length: (p: Place) => number): Place[] {
  const chosen = new Set<Place>();
  let used = 0;
  for (const p of [...places].sort((a, b) => b.suspicion - a.suspicion)) {
    used += length(p);
    if (used > MAX_CHAIN_FRAMES) break;
    chosen.add(p);
  }
  return places.filter((p) => chosen.has(p));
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
 * dass richtig gelesene Wörter selten auffallen; Messung im README. Lieber einmal zu viel melden (Ayman, 29.12.2026).
 */
const LIMITS: Record<Sort, number> = { ending: 0.7, tanwin: 0.5, mixed: 2, vowel: 1.2, lost: 0.9, letter: 2 };
/**
 * Schreibt das Modell den falschen Laut schon im ganzen Vers hin, also gegen sein Gedächtnis, wiegt das schwer: Dann
 * genügt es, dass das einzelne Wort nicht klar dagegen spricht. Anlass: yūlid in 112:3 (ganz 12,2, einzeln −1,5).
 * Bei richtig gelesenen Wörtern kam „ganz“ höchstens auf 4,9 (319 Laien-Clips, 87 Profi-Verse).
 */
const WHOLE_SURE = 6;
/**
 * Umgekehrt: Passt im ganzen Vers das Soll-Wort besser, muss der Ausschnitt um diesen Anteil deutlicher sein. Kurze Wörter
 * klingen ausgeschnitten oft falsch (qul wie qal, scharr wie sarr). Nur ein Anteil, weil dort auch das Gedächtnis mitredet.
 */
const WHOLE_AGAINST = 0.1;
const ALONE_AGAINST = -4;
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

/** Mit den Aussprache-Modellen: Sie hören die Aufnahme einmal am Stück, einzelne Wörter braucht es dann nicht. */
async function lookWithEars({ reference, spans, pcm, sampleAt, frames }: SoundInput, ears: Ears, stopped: ReadonlySet<number>): Promise<Map<number, SoundFinding>> {
  const judged = await gatherOpinions({ reference, spans, pcm, sampleAt, frames, stopped: (i) => stopped.has(i), ears });
  const findings = new Map<number, SoundFinding>();
  for (const [word, slips] of judged) {
    let best = -Infinity;
    for (const s of slips) {
      const value = judge(s);
      if (value <= limitFor(s) || value <= best) continue;
      best = value;
      findings.set(word, { heard: spellSlip(reference[word].display, s.slip), sure: (s.slip.kind === 'letter' || s.slip.kind === 'gone') && value >= SURE });
    }
    if (findings.has(word)) continue;
    let clearest = 0;
    for (const s of slips) {
      const value = typicalSlip(reference[word], s);
      if (value <= clearest) continue;
      clearest = value;
      findings.set(word, { heard: spellSlip(reference[word].display, s.slip), sure: false });
    }
  }
  return findings;
}

/** Sucht in allen richtig gefundenen Wörtern nach falschen Lauten. Schlüssel: Stelle in `reference`. */
export async function lookAtSounds(input: SoundInput): Promise<Map<number, SoundFinding>> {
  const { reference, spans, pcm, sampleAt, hear } = input;
  const { places, holds, ends, stopped } = await findPlaces(input);
  if (input.ears) return lookWithEars(input, input.ears, stopped);
  const cut = (p: Place, to: number): Int16Array => cutOut(pcm, sampleAt, holds, Math.max(0, p.before - 1, p.from - LEAD_FRAMES), to);
  const pairEnd = (p: Place): number => ends.get(p.index + 1) ?? (spans[p.index + 1] as FrameSpan).to;
  const clips = new Map(places.map((p) => [p.index, cut(p, Math.min(p.next - BEFORE_NEXT_FRAMES, p.to + TAIL_FRAMES))]));
  const chosen = withinBudget(places, (p) => (clips.get(p.index) as Int16Array).length / SAMPLES_PER_FRAME + GAP_FRAMES);
  const order = scattered(chosen.length).map((k) => chosen[k]);

  const alone = new Map<number, number[]>();
  for (let k = 0; k < order.length; ) {
    // Ein letztes Wort allein hätte zu wenig Ton um sich: lieber eine Kette länger machen.
    const size = order.length - k === WORDS_PER_CHAIN + 1 ? WORDS_PER_CHAIN + 1 : WORDS_PER_CHAIN;
    const group = order.slice(k, (k += size));
    const heard = await hearChain(group.map((p) => clips.get(p.index) as Int16Array), hear);
    group.forEach((p, j) => {
      const scores = scoreChanges(heard.logProbs, heard.spans[j], [reference[p.index].display], 0, p.changes);
      if (scores) alone.set(p.index, scores);
    });
  }

  const sorts = new Map(chosen.map((p) => [p.index, p.changes.map((c) => sortOf(reference[p.index].display, c))]));
  const sortsOf = (p: Place): Sort[] => sorts.get(p.index) ?? [];
  const isDoubtful = (p: Place): boolean =>
    p.joined && sortsOf(p).some((sort, k) => (alone.get(p.index)?.[k] ?? -Infinity) > (needsNext(sort) ? ENDING_WORTH_PAIR : LIMITS[sort]));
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
  for (const p of chosen) {
    const single = alone.get(p.index);
    if (!single) continue;
    let best = 0;
    sortsOf(p).forEach((sort, k) => {
      const score = combine(sort, single[k], pair.get(p.index)?.[k]) + WHOLE_AGAINST * Math.min(0, p.whole[k] ?? 0);
      const evident = p.whole[k] >= WHOLE_SURE && single[k] > ALONE_AGAINST;
      const margin = Math.max(score - LIMITS[sort], evident ? p.whole[k] - WHOLE_SURE + single[k] - ALONE_AGAINST : -Infinity);
      if (margin <= best) return;
      best = margin;
      findings.set(p.index, { heard: p.changes[k].word, sure: sort === 'letter' && score >= SURE_LETTER });
    });
  }
  return findings;
}

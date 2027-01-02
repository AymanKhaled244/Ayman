/**
 * Abgleich direkt am Ton: Statt frei mitzuschreiben und Texte zu vergleichen, wird geprüft,
 * ob der ERWARTETE Text zu den Buchstaben-Wahrscheinlichkeiten des Modells passt (Viterbi).
 * Ein Wort wird nur dann rot, wenn „anderes Wort“ oder „ausgelassen“ deutlich besser passt –
 * eine unsaubere Mitschrift allein reicht nicht mehr.
 *
 * Wege durch den Ton je Wortgrenze w: Pause · Einschub (Versprecher) ·
 * Wort w lautgetreu · Wort w durch etwas anderes ersetzt · Wörter ausgelassen ·
 * ein paar Wörter zurück (Wiederholung nach dem Luftholen) · Ende.
 */
import type { AlignmentResult, RefWord, WordStatus } from '@/types';

import { breathe } from './pace';
import { freeSound } from './readings';
import { CLASS_COUNT, CLASS_OF_OUTPUT, CTC_VOCAB_SIZE, FREE_CLASS, SAD_OR_SIN_CLASS, wordClasses } from './vocab';

export interface AcousticFrames {
  /** [frames][CLASS_COUNT] log-Werte, je Rahmen ist der beste 0 */
  scores: Float32Array;
  /** 1, wo ein neuer Buchstabe beginnt */
  onsets: Uint8Array;
  frames: number;
  /** Rohwerte des Modells ([frames][63], log) für die genaue Prüfung je Wort */
  logProbs?: Float32Array;
}

export interface AcousticCosts {
  /** ein anderes Wort */
  substitute: number;
  /** Einschub */
  insert: number;
  /** erstes ausgelassenes Wort */
  omit: number;
  /** jedes weitere direkt danach */
  omitNext: number;
  /** ein ganzer Vers, egal wie lang */
  omitVerse: number;
  /** je Buchstabe im Einschub */
  insertLetter: number;
  /** je Buchstabe im ersetzten Wort */
  substituteLetter: number;
  /** ein paar Wörter zurückspringen und wiederholen */
  repeat: number;
}

/** So viele Wörter darf man zum Neuansetzen höchstens zurückgehen. */
export const MAX_REPEAT_WORDS = 20;

/** An echten Laien-Aufnahmen gewählt, siehe tools/model/acoustic-test/README.md. */
export const DEFAULT_ACOUSTIC_COSTS: AcousticCosts = {
  substitute: 6,
  insert: 3,
  omit: 6,
  omitNext: 1,
  omitVerse: 20,
  insertLetter: 1,
  substituteLetter: 0.5,
  repeat: 3,
};

const [SAD, SIN] = wordClasses('\u0635\u0633');

/** Buchstaben eines Soll-Wortes; wo ص und س richtig sind, zählt beides. */
function expectedLetters(word: RefWord): number[] {
  const letters = wordClasses(word.display);
  const free = freeSound(word);
  if (free?.kind === 'letter') letters[free.at] = SAD_OR_SIN_CLASS;
  return letters;
}

/** Log-Wahrscheinlichkeiten des Modells ([frames][63]) → Lautklassen. */
export function foldPosteriors(logProbs: Float32Array, frames: number): AcousticFrames {
  const scores = new Float32Array(frames * CLASS_COUNT);
  const onsets = new Uint8Array(frames);
  const sum = new Float64Array(CLASS_COUNT);
  let previous = FREE_CLASS;
  for (let t = 0; t < frames; t++) {
    sum.fill(0);
    for (let v = 0; v < CTC_VOCAB_SIZE; v++) sum[CLASS_OF_OUTPUT[v]] += Math.exp(logProbs[t * CTC_VOCAB_SIZE + v]);
    let best = 0;
    for (let c = 1; c < CLASS_COUNT; c++) if (sum[c] > sum[best]) best = c;
    sum[SAD_OR_SIN_CLASS] = sum[SAD] + sum[SIN];
    const top = Math.log(Math.max(sum[best], 1e-6));
    for (let c = 0; c < CLASS_COUNT; c++) scores[t * CLASS_COUNT + c] = Math.log(Math.max(sum[c], 1e-6)) - top;
    if (best !== FREE_CLASS && best !== previous) onsets[t] = 1;
    previous = best;
  }
  return { scores, onsets, frames, logProbs };
}

/** Hängt die Stücke einer langen Aufnahme aneinander. */
export function concatFrames(parts: readonly AcousticFrames[]): AcousticFrames {
  const frames = parts.reduce((n, p) => n + p.frames, 0);
  const scores = new Float32Array(frames * CLASS_COUNT);
  const onsets = new Uint8Array(frames);
  const logProbs = parts.every((p) => p.logProbs) ? new Float32Array(frames * CTC_VOCAB_SIZE) : undefined;
  let at = 0;
  for (const p of parts) {
    scores.set(p.scores, at * CLASS_COUNT);
    onsets.set(p.onsets, at);
    if (logProbs && p.logProbs) logProbs.set(p.logProbs.subarray(0, p.frames * CTC_VOCAB_SIZE), at * CTC_VOCAB_SIZE);
    at += p.frames;
  }
  return { scores, onsets, frames, logProbs };
}

const ISTIADHA =
  '\u0623\u0639\u0648\u0630 \u0628\u0627\u0644\u0644\u0647 \u0645\u0646 \u0627\u0644\u0634\u064a\u0637\u0627\u0646 \u0627\u0644\u0631\u062c\u064a\u0645'.split(' ');
const BASMALA =
  '\u0628\u0633\u0645 \u0627\u0644\u0644\u0647 \u0627\u0644\u0631\u062d\u0645\u0646 \u0627\u0644\u0631\u062d\u064a\u0645'.split(' ');

// Herkunft einer Wortgrenze
const NONE = 0;
const FROM_PAUSE = 1;
const FROM_INSERT = 2;
const FROM_SUBSTITUTE = 3;
const FROM_LETTER = 4;
const FROM_AFTER = 5;
const FROM_START = 6;
const FROM_JUMP = 7;
const FROM_EMPTY = 8;
const OMIT_BASE = 16; // + Anzahl ausgelassener Wörter
// Herkunft eines Zustands
const STAY = 0;
const ENTER = 1; // von der Wortgrenze
const PREV_AFTER = 2; // Leerlauf nach dem vorigen Buchstaben
const PREV_LETTER = 3;

const IMPOSSIBLE = -1e9;
/**
 * Ab 3,2 s Ton ohne einen einzigen Buchstaben hat das Modell ausgesetzt. Gemessen: Fehlt ein Vers wirklich, dauert
 * die Dehnung am Ende des Verses davor bis zu 74 Rahmen, Aussetzer dauern 84 und mehr (je 40 ms).
 */
export const DROPOUT_FRAMES = 80;

/** Rahmen rund um `t`, in denen das Modell keinen neuen Buchstaben gehört hat. */
export function silenceAround(onsets: Uint8Array, t: number): FrameSpan {
  let from = t;
  let to = t;
  while (from > 0 && !onsets[from - 1]) from--;
  while (to < onsets.length && !onsets[to]) to++;
  return { from, to };
}

const enum S {
  Pending,
  Correct,
  Wrong,
  Missing,
  /** Aussetzer des Modells: nicht gehört, also auch kein Fehler */
  Unheard,
}

/** Rahmen-Bereich [from, to) eines Wortes; bei Wiederholungen der letzte Versuch. */
export interface FrameSpan {
  from: number;
  to: number;
}

/** Ein Wort auf dem Weg durch den Ton, in der Reihenfolge, in der es gesagt (oder ausgelassen) wurde. */
export interface PathStep {
  /** bei `extra`: das Wort, vor dem etwas eingeschoben wurde */
  word: number;
  status: 'correct' | 'wrong' | 'missing' | 'extra';
  span: FrameSpan | null;
  /** Gehörte Buchstaben, die zu keinem erwarteten Wort gehören (bei `extra` und überlangen `wrong`) */
  extra?: number;
}

export interface AcousticResult extends AlignmentResult {
  /** Der ganze Weg, auch Wiederholungen: `words` kennt nur den letzten Versuch. */
  path: PathStep[];
  /** Wo im Ton jedes Wort steht; `null`, wenn es dort nicht vorkommt */
  spans: (FrameSpan | null)[];
}

interface Trace {
  status: S[];
  spans: (FrameSpan | null)[];
  /** wo ein zuletzt falsches Wort in einem früheren Durchgang schon richtig war */
  earlier: (FrameSpan | null)[];
  path: PathStep[];
}

/** Rechenstand des Abgleichs: `forward` rechnet Rahmen für Rahmen weiter, `readBack` liest den besten Weg ab. */
interface Lattice {
  audio: AcousticFrames;
  costs: AcousticCosts;
  letters: Uint8Array;
  starts: readonly number[];
  startAt: ReadonlySet<number>;
  firstWord: number;
  jump: { from: number; to: number } | null;
  /** Endet hier ein Vers: die Wortgrenze, an der er anfängt, sonst -1 */
  verseFrom: Int32Array;
  /** nächster zu rechnender Rahmen; fertig, sobald größer als `audio.frames` */
  t: number;
  width: number;
  cur: Float64Array;
  next: Float64Array;
  back: Uint8Array;
  edge: Uint16Array;
  /** > 0: Wortgrenze wurde durch Zurückspringen um so viele Wörter erreicht */
  rewind: Uint8Array;
  /** Werte der Wortgrenzen */
  B: Float64Array;
  D: Float64Array;
  run: Uint16Array;
  reached: Float64Array;
  queue: Uint16Array;
}

function createLattice(
  audio: AcousticFrames,
  letters: readonly number[],
  starts: readonly number[],
  startAt: ReadonlySet<number>,
  firstWord: number,
  jump: { from: number; to: number } | null,
  costs: AcousticCosts,
  verseFrom = new Int32Array(starts.length).fill(-1),
): Lattice {
  const bounds = starts.length;
  const width = 3 * bounds + 2 * letters.length;
  const rows = audio.frames + 1;
  return {
    audio, costs, letters: Uint8Array.from(letters), starts, startAt, firstWord, jump, verseFrom, t: 0, width,
    cur: new Float64Array(width).fill(IMPOSSIBLE),
    next: new Float64Array(width),
    back: new Uint8Array(rows * width),
    edge: new Uint16Array(rows * bounds),
    rewind: new Uint8Array(rows * bounds),
    B: new Float64Array(bounds),
    D: new Float64Array(bounds),
    run: new Uint16Array(bounds),
    reached: new Float64Array(bounds),
    queue: new Uint16Array(bounds),
  };
}

/** Rechnet bis vor Rahmen `until`. Die innerste Schleife der App: läuft auf dem Handy ohne JIT, deshalb ohne Hilfsfunktionen. */
function forward(l: Lattice, until: number): void {
  const { audio, costs, letters, starts, startAt, firstWord, jump, verseFrom, width, back, edge, rewind, B, D, run, reached, queue } = l;
  const { scores, onsets } = audio;
  const T = audio.frames;
  const N = starts.length - 1;
  const oI = N + 1;
  const oG = 2 * (N + 1);
  const oL = 3 * (N + 1);
  let { cur, next, t } = l;

  for (; t <= T && t < until; t++) {
    const edges = t * (N + 1);
    for (let w = 0; w <= N; w++) {
      let best = IMPOSSIBLE;
      let src = NONE;
      if (t === 0) {
        if (startAt.has(w)) {
          best = 0;
          src = FROM_START;
        }
      } else {
        if (cur[w] > best) {
          best = cur[w];
          src = FROM_PAUSE;
        }
        if (cur[oI + w] > best) {
          best = cur[oI + w];
          src = FROM_INSERT;
        }
        if (w > 0) {
          if (cur[oG + w - 1] > best) {
            best = cur[oG + w - 1];
            src = FROM_SUBSTITUTE;
          }
          const last = starts[w] - 1;
          if (last >= starts[w - 1]) {
            const x = oL + 2 * last;
            if (cur[x] > best) {
              best = cur[x];
              src = FROM_LETTER;
            }
            if (cur[x + 1] > best) {
              best = cur[x + 1];
              src = FROM_AFTER;
            }
          }
        }
      }
      D[w] = IMPOSSIBLE;
      if (w > 0) {
        if (starts[w] === starts[w - 1] && B[w - 1] > best) {
          best = B[w - 1];
          src = FROM_EMPTY;
        }
        const first = B[w - 1] - costs.omit;
        const more = D[w - 1] - costs.omitNext;
        D[w] = first > more ? first : more;
        run[w] = first >= more ? 1 : run[w - 1] + 1;
        // Ein ganzer Vers kostet gleich viel, ob er 5 oder 50 Wörter hat: Man überspringt ihn in einem Rutsch.
        const verse = verseFrom[w];
        if (verse >= 0 && B[verse] - costs.omitVerse > D[w]) {
          D[w] = B[verse] - costs.omitVerse;
          run[w] = w - verse;
        }
        if (D[w] > best) {
          best = D[w];
          src = OMIT_BASE + run[w];
        }
        if (jump !== null && w === jump.to && B[jump.from] > best) {
          best = B[jump.from];
          src = FROM_JUMP;
        }
      }
      B[w] = best;
      edge[edges + w] = src;
    }
    // Zurückspringen; Vorlage sind die Werte vor allen Sprüngen (kein Sprung nach einem Sprung).
    // `queue` hält die Kandidaten der nächsten MAX_REPEAT_WORDS Wörter, der beste steht vorn.
    reached.set(B);
    let head = 0;
    let tail = 0;
    for (let w = N - 1; w >= firstWord; w--) {
      const value = reached[w + 1];
      while (tail > head && reached[queue[tail - 1]] <= value) tail--;
      queue[tail++] = w + 1;
      if (queue[head] > w + MAX_REPEAT_WORDS) head++;
      const jumped = reached[queue[head]] - costs.repeat;
      if (jumped > B[w]) {
        B[w] = jumped;
        rewind[edges + w] = queue[head] - w;
      }
    }
    if (t === T) continue;

    const row = (t + 1) * width;
    const q = t * CLASS_COUNT;
    const free = scores[q + FREE_CLASS];
    const insertCost = onsets[t] * costs.insertLetter;
    const substituteCost = onsets[t] * costs.substituteLetter;
    // Nach dem letzten Wort darf noch viel kommen (Amin, die nächste Sure). Wäre das teurer als ein falsches
    // Wort, spränge der Abgleich zurück und ließe ein richtig gesagtes Wort den ganzen Rest schlucken.
    const afterLastCost = insertCost < substituteCost ? insertCost : substituteCost;
    let x = oL;
    for (let w = 0; w <= N; w++) {
      const b = B[w];
      const pause = cur[w];
      next[w] = (b > pause ? b : pause) + free;
      back[row + w] = b > pause ? ENTER : STAY;
      const insert = cur[oI + w];
      const newInsert = b - costs.insert;
      next[oI + w] = (newInsert > insert ? newInsert : insert) - (w === N ? afterLastCost : insertCost);
      back[row + oI + w] = newInsert > insert ? ENTER : STAY;
      if (w === N || starts[w + 1] === starts[w]) {
        next[oG + w] = IMPOSSIBLE;
        continue;
      }
      const other = cur[oG + w];
      const newOther = b - costs.substitute;
      next[oG + w] = (newOther > other ? newOther : other) - substituteCost;
      back[row + oG + w] = newOther > other ? ENTER : STAY;

      const end = starts[w + 1];
      let previous = -1; // Klasse des vorigen Buchstabens
      let previousLetter = 0; // Werte des vorigen Buchstabens und seines Leerlaufs
      let previousAfter = 0;
      for (let i = starts[w]; i < end; i++, x += 2) {
        const cls = letters[i];
        const own = cur[x];
        const after = cur[x + 1];
        let best = own;
        let src = STAY;
        if (previous < 0) {
          if (b > best) {
            best = b;
            src = ENTER;
          }
        } else {
          if (previousAfter > best) {
            best = previousAfter;
            src = PREV_AFTER;
          }
          if (previous !== cls && previousLetter > best) {
            best = previousLetter;
            src = PREV_LETTER;
          }
        }
        next[x] = best + scores[q + cls];
        back[row + x] = src;
        next[x + 1] = (own > after ? own : after) + free;
        back[row + x + 1] = own > after ? ENTER : STAY; // ENTER heißt hier: vom Buchstaben selbst
        previous = cls;
        previousLetter = own;
        previousAfter = after;
      }
    }
    const swap = cur;
    cur = next;
    next = swap;
  }
  l.cur = cur;
  l.next = next;
  l.t = t;
}

/** `end`: freies Ende · bei Gleichstand das letzte Wort · sicher das letzte Wort */
function readBack(l: Lattice, end: 'free' | 'last' | 'forced'): Trace {
  const { audio, starts, jump, width, back, edge, rewind, B } = l;
  const T = audio.frames;
  const N = starts.length - 1;
  const oI = N + 1;
  const oG = 2 * (N + 1);
  const oL = 3 * (N + 1);
  // Freies Ende: die früheste Wortgrenze mit dem besten Wert.
  let w = end === 'free' ? 0 : N;
  if (end !== 'forced') for (let k = 1; k <= N; k++) if (B[k] > B[w] + 1e-4) w = k;
  // Rückwärts ablesen. Bei Wiederholungen zählt der letzte Versuch (kommt hier zuerst). Was dabei
  // übersprungen wurde, aber vorher schon richtig zu hören war, ist nicht ausgelassen.
  const status = new Array<S>(N).fill(S.Pending);
  const spans = new Array<FrameSpan | null>(N).fill(null);
  const earlier = new Array<FrameSpan | null>(N).fill(null);
  const path: PathStep[] = [];
  const mark = (word: number, value: S, span: FrameSpan | null = null): void => {
    path.push({ word, status: value === S.Correct ? 'correct' : value === S.Wrong ? 'wrong' : 'missing', span });
    if (status[word] === S.Wrong && value === S.Correct) earlier[word] ??= span;
    const skipped = status[word] === S.Missing || status[word] === S.Unheard;
    if (status[word] !== S.Pending && !(skipped && value === S.Correct)) return;
    status[word] = value;
    spans[word] = span;
  };
  let t = T;
  let jumped = false;
  for (;;) {
    const at = t * (N + 1) + w;
    if (!jumped && rewind[at] > 0) {
      w += rewind[at];
      jumped = true;
      continue;
    }
    const src = edge[at];
    // Diese Wege bleiben im selben Rahmen und rechnen mit den Werten vor dem Zurückspringen.
    jumped = src === FROM_JUMP || src === FROM_EMPTY || src > OMIT_BASE;
    if (src === FROM_START || src === NONE) break;
    if (src === FROM_JUMP && jump) {
      w = jump.from;
    } else if (src === FROM_EMPTY) {
      mark(--w, S.Correct);
    } else if (src > OMIT_BASE) {
      const count = src - OMIT_BASE;
      for (let k = count; k > 0; k--) mark(--w, S.Missing);
    } else if (src === FROM_PAUSE || src === FROM_INSERT) {
      const x = src === FROM_PAUSE ? w : oI + w;
      const end = t;
      while (back[t-- * width + x] !== ENTER);
      if (src === FROM_INSERT) path.push({ word: w, status: 'extra', span: { from: t, to: end } });
    } else if (src === FROM_SUBSTITUTE) {
      w--;
      const end = t;
      while (back[t-- * width + oG + w] !== ENTER);
      // Ohne einen einzigen Laut wurde das Wort nicht ersetzt, sondern ausgelassen.
      mark(w, audio.onsets.subarray(t, end).includes(1) ? S.Wrong : S.Missing, { from: t, to: end });
    } else {
      w--;
      const end = t;
      let x = oL + 2 * (starts[w + 1] - 1) + (src === FROM_AFTER ? 1 : 0);
      for (;;) {
        const b = back[t-- * width + x];
        const isLetter = (x - oL) % 2 === 0;
        if (isLetter && b === ENTER) break;
        if (b === ENTER || b === PREV_AFTER) x -= 1;
        else if (b === PREV_LETTER) x -= 2;
      }
      mark(w, S.Correct, { from: t, to: end });
    }
  }
  return { status, spans, earlier, path: path.reverse() };
}

const TO_STATUS: Record<S, WordStatus> = {
  [S.Pending]: 'pending',
  [S.Correct]: 'correct',
  [S.Wrong]: 'wrong',
  [S.Missing]: 'missing',
  [S.Unheard]: 'pending',
};

/** So viele Rahmen rechnet `alignAcousticPaced` am Stück, bevor es auf die Uhr schaut. */
const FRAMES_PER_SLICE = 10;

function prepare(reference: readonly RefWord[], audio: AcousticFrames, costs: AcousticCosts): { lattice: Lattice; intro: number } {
  // Vorspann, der nie als Fehler zählt: Isti'adha, Basmala (außer sie ist selbst der Soll-Text).
  const first = reference[0];
  const basmalaIsText = first !== undefined && first.surah === 1 && first.verse === 1;
  const intro = basmalaIsText ? ISTIADHA : [...ISTIADHA, ...BASMALA];
  const letters: number[] = [];
  const starts = [0];
  for (const word of [...intro.map(wordClasses), ...reference.map(expectedLetters)]) {
    letters.push(...word);
    starts.push(letters.length);
  }
  const k = intro.length;
  const verseFrom = new Int32Array(starts.length).fill(-1);
  let from = 0;
  reference.forEach((word, i) => {
    if (i > 0 && reference[i - 1].verse !== word.verse) from = i;
    if (i + 1 < reference.length && reference[i + 1].verse !== word.verse && reference[from].wordIndex === 0) verseFrom[k + i + 1] = k + from;
  });
  const startAt = new Set([0, ISTIADHA.length, k]);
  const jump = basmalaIsText ? null : { from: ISTIADHA.length, to: k };
  return { lattice: createLattice(audio, letters, starts, startAt, k, jump, costs, verseFrom), intro: k };
}

/** So viele Buchstaben mehr als erwartet machen ein falsches Wort verdächtig lang. */
const LONG_WRONG_LETTERS = 6;

function isTooLong(word: string, audio: AcousticFrames, span: FrameSpan): boolean {
  const letters = wordClasses(word).length;
  return letters > 0 && audio.onsets.subarray(span.from, span.to).reduce((a, b) => a + b, 0) >= letters + LONG_WRONG_LETTERS;
}

/** Vor dem Wort darf beliebig viel anderes stehen, gleich dahinter nichts. */
const TAIL_COSTS: AcousticCosts = { substitute: 6, insert: 2, omit: 6, omitNext: 1, omitVerse: 20, insertLetter: 0, substituteLetter: 0, repeat: 6 };

/**
 * Wer einen Vers früher anfängt oder neu ansetzt, sagt vor dem erwarteten Wort noch viel anderes. Ein einziges
 * „falsches Wort“ über diese ganze Strecke ist dann der billigste Weg, auch wenn das Wort am Ende richtig kommt.
 * Liefert, wo es dort steht; `null`, wenn es wirklich fehlt.
 */
function findAtEnd(word: RefWord, audio: AcousticFrames, span: FrameSpan): FrameSpan | null {
  const letters = expectedLetters(word);
  const onsets = audio.onsets.subarray(span.from, span.to);
  const count = (from: number): number => onsets.subarray(from).reduce((a, b) => a + b, 0);
  const part = { scores: audio.scores.subarray(span.from * CLASS_COUNT, span.to * CLASS_COUNT), onsets, frames: onsets.length };
  const lattice = createLattice(part, letters, [0, letters.length], new Set([0]), 1, null, TAIL_COSTS);
  forward(lattice, Infinity);
  const { status, spans } = readBack(lattice, 'forced');
  const found = spans[0];
  if (status[0] !== S.Correct || !found || count(found.to) > 0) return null;
  return { from: span.from + found.from, to: span.from + found.to };
}

/** Fehlen Wörter genau dort, wo das Modell ausgesetzt hat, sind sie nicht ausgelassen, sondern nicht gehört. */
function forgiveDropouts({ status, spans }: Trace, onsets: Uint8Array): void {
  for (let i = 0; i < status.length; i++) {
    if (status[i] !== S.Missing) continue;
    const first = i;
    while (status[i + 1] === S.Missing) i++;
    const from = spans[first - 1]?.to ?? 0;
    const to = spans[i + 1]?.from ?? onsets.length;
    let longest = 0;
    for (let t = Math.min(from, to); t <= Math.max(from, to); t++) {
      const silence = silenceAround(onsets, t);
      longest = Math.max(longest, silence.to - silence.from);
    }
    if (longest >= DROPOUT_FRAMES) status.fill(S.Unheard, first, i + 1);
  }
}

function pathStep({ status, span }: PathStep, word: number, reference: readonly RefWord[], audio: AcousticFrames): PathStep {
  if (!span || (status !== 'extra' && status !== 'wrong')) return { word, status, span };
  const heard = audio.onsets.subarray(span.from, span.to).reduce((a, b) => a + b, 0);
  const expected = status === 'wrong' ? wordClasses(reference[word].display).length : 0;
  return { word, status, span, extra: Math.max(0, heard - expected) };
}

function finish(reference: readonly RefWord[], audio: AcousticFrames, trace: Trace, intro: number): AcousticResult {
  forgiveDropouts(trace, audio.onsets);
  const status = trace.status.slice(intro);
  const spans = trace.spans.slice(intro);
  const earlier = trace.earlier.slice(intro);
  reference.forEach((r, i) => {
    const span = spans[i];
    if (status[i] !== S.Wrong || !span || !isTooLong(r.display, audio, span)) return;
    // Schon richtig gesagt, dann kam viel anderes: kein Fehler.
    const found = findAtEnd(r, audio, span) ?? earlier[i];
    if (!found) return;
    status[i] = S.Correct;
    spans[i] = found;
  });
  const words = reference.map((r, i) => ({ ...r, status: TO_STATUS[status[i]] }));
  return {
    words,
    extraWords: [],
    recitedCount: words.filter((x) => x.status !== 'pending').length,
    correctCount: words.filter((x) => x.status === 'correct').length,
    spans,
    path: trace.path.filter((s) => s.word >= intro).map((s) => pathStep(s, s.word - intro, reference, audio)),
  };
}

/** Vergleicht den Ton mit dem Soll-Text (Uthmani-Wörter, bleiben unverändert). */
export function alignAcoustic(
  reference: readonly RefWord[],
  audio: AcousticFrames,
  costs: AcousticCosts = DEFAULT_ACOUSTIC_COSTS,
  /** Ausschnitt, der sicher bis zum letzten Soll-Wort reicht (zweiter Blick) */
  toEnd = false,
): AcousticResult {
  const { lattice, intro } = prepare(reference, audio, costs);
  forward(lattice, Infinity);
  return finish(reference, audio, readBack(lattice, toEnd ? 'last' : 'free'), intro);
}

/** So viele Wörter mehr muss der strengere Durchgang richtig finden, damit er zählt. */
const MIN_RECOVERED = 2;

/**
 * Bei zwei Fehlern kurz nacheinander ist es manchmal am billigsten, ein einziges „falsches Wort“ alles Weitere
 * schlucken zu lassen, auch richtig Gesagtes. Ist ein falsches Wort verdächtig lang, wird deshalb nochmal
 * abgeglichen, wobei jeder geschluckte Buchstabe doppelt zählt.
 */
export async function alignWithoutSwallowing(reference: readonly RefWord[], audio: AcousticFrames): Promise<AcousticResult> {
  const result = await alignAcousticPaced(reference, audio);
  const swallowed = result.words.some((w, i) => {
    const span = result.spans[i];
    return w.status === 'wrong' && span !== null && isTooLong(w.display, audio, span);
  });
  if (!swallowed) return result;
  const { insertLetter } = DEFAULT_ACOUSTIC_COSTS;
  const strict = await alignAcousticPaced(reference, audio, { ...DEFAULT_ACOUSTIC_COSTS, substituteLetter: insertLetter });
  return strict.correctCount >= result.correctCount + MIN_RECOVERED ? strict : result;
}

/** Wie `alignAcoustic`, gibt die Oberfläche zwischendurch aber immer wieder frei (lange Aufnahmen, Live). */
export async function alignAcousticPaced(
  reference: readonly RefWord[],
  audio: AcousticFrames,
  costs: AcousticCosts = DEFAULT_ACOUSTIC_COSTS,
): Promise<AcousticResult> {
  const { lattice, intro } = prepare(reference, audio, costs);
  while (lattice.t <= audio.frames) {
    forward(lattice, lattice.t + FRAMES_PER_SLICE);
    await breathe();
  }
  return finish(reference, audio, readBack(lattice, 'free'), intro);
}

/**
 * Bis zu welchem Vers wird abgeglichen? Ganze Verse ab `startVerse`, bis 1,5 × so viele Buchstaben wie
 * gehört (`onsets`, + 100 Puffer) abgedeckt sind. `verses[0]` = Wörter von Vers 1.
 */
export function pickVerseWindowByLetters(
  verses: readonly (readonly string[])[],
  startVerse: number,
  heardLetters: number,
): number {
  const last = verses.length;
  if (last === 0) return startVerse;
  const start = Math.min(Math.max(1, startVerse), last);
  const needed = heardLetters * 1.5 + 100;
  let total = 0;
  for (let v = start; v <= last; v++) {
    for (const word of verses[v - 1]) total += wordClasses(word).length;
    if (total >= needed) return v;
  }
  return last;
}

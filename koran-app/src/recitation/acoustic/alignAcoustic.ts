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

import { CLASS_COUNT, CLASS_OF_OUTPUT, CTC_VOCAB_SIZE, FREE_CLASS, wordClasses } from './vocab';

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
  /** je Buchstabe im Einschub */
  insertLetter: number;
  /** je Buchstabe im ersetzten Wort */
  substituteLetter: number;
  /** ein paar Wörter zurückspringen und wiederholen */
  repeat: number;
}

/** So viele Wörter darf man zum Neuansetzen höchstens zurückgehen. */
const MAX_REPEAT_WORDS = 20;

/** An echten Laien-Aufnahmen gewählt, siehe tools/model/acoustic-test/README.md. */
export const DEFAULT_ACOUSTIC_COSTS: AcousticCosts = {
  substitute: 6,
  insert: 3,
  omit: 6,
  omitNext: 1,
  insertLetter: 1,
  substituteLetter: 0.5,
  repeat: 3,
};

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
 * Ab 2 s Ton ohne einen einzigen Buchstaben hat das Modell ausgesetzt. Gemessen: Fehlt ein Wort
 * wirklich, sind es höchstens 36 Rahmen, bei Aussetzern 134 und mehr (je 40 ms).
 */
const DROPOUT_FRAMES = 50;

/** Rahmen rund um `t`, in denen das Modell keinen neuen Buchstaben gehört hat. */
function silentRun(onsets: Uint8Array, t: number): number {
  let from = t;
  let to = t;
  while (from > 0 && !onsets[from - 1]) from--;
  while (to < onsets.length && !onsets[to]) to++;
  return to - from;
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

export interface AcousticResult extends AlignmentResult {
  /** Wo im Ton jedes Wort steht; `null`, wenn es dort nicht vorkommt */
  spans: (FrameSpan | null)[];
}

interface Trace {
  status: S[];
  spans: (FrameSpan | null)[];
}

function viterbi(
  audio: AcousticFrames,
  letters: number[],
  starts: number[],
  startAt: ReadonlySet<number>,
  firstWord: number,
  jump: { from: number; to: number } | null,
  costs: AcousticCosts,
  toEnd: boolean,
): Trace {
  const T = audio.frames;
  const N = starts.length - 1;
  const M = letters.length;
  const width = 3 * (N + 1) + 2 * M;
  const oI = N + 1;
  const oG = 2 * (N + 1);
  const oL = 3 * (N + 1);
  let cur = new Float64Array(width).fill(IMPOSSIBLE);
  let next = new Float64Array(width);
  const back = new Uint8Array((T + 1) * width);
  const edge = new Uint16Array((T + 1) * (N + 1));
  /** > 0: Wortgrenze wurde durch Zurückspringen um so viele Wörter erreicht */
  const rewind = new Uint8Array((T + 1) * (N + 1));
  const reached = new Float64Array(N + 1);
  const B = new Float64Array(N + 1);
  const D = new Float64Array(N + 1);
  const run = new Uint16Array(N + 1);

  for (let t = 0; t <= T; t++) {
    for (let w = 0; w <= N; w++) {
      let best = IMPOSSIBLE;
      let src = NONE;
      const take = (v: number, from: number): void => {
        if (v > best) {
          best = v;
          src = from;
        }
      };
      if (t === 0 && startAt.has(w)) take(0, FROM_START);
      if (t > 0) {
        take(cur[w], FROM_PAUSE);
        take(cur[oI + w], FROM_INSERT);
        if (w > 0) {
          take(cur[oG + w - 1], FROM_SUBSTITUTE);
          const last = starts[w] - 1;
          if (last >= starts[w - 1]) {
            take(cur[oL + 2 * last], FROM_LETTER);
            take(cur[oL + 2 * last + 1], FROM_AFTER);
          }
        }
      }
      D[w] = IMPOSSIBLE;
      if (w > 0) {
        if (starts[w] === starts[w - 1]) take(B[w - 1], FROM_EMPTY);
        const first = B[w - 1] - costs.omit;
        const more = D[w - 1] - costs.omitNext;
        D[w] = Math.max(first, more);
        run[w] = first >= more ? 1 : run[w - 1] + 1;
        take(D[w], OMIT_BASE + run[w]);
        if (jump && w === jump.to) take(B[jump.from], FROM_JUMP);
      }
      B[w] = best;
      edge[t * (N + 1) + w] = src;
    }
    // Zurückspringen; Vorlage sind die Werte vor allen Sprüngen (kein Sprung nach einem Sprung).
    reached.set(B);
    for (let w = firstWord; w < N; w++) {
      const limit = Math.min(N, w + MAX_REPEAT_WORDS);
      for (let from = w + 1; from <= limit; from++) {
        if (reached[from] - costs.repeat > B[w]) {
          B[w] = reached[from] - costs.repeat;
          rewind[t * (N + 1) + w] = from - w;
        }
      }
    }
    if (t === T) break;

    const row = (t + 1) * width;
    const q = t * CLASS_COUNT;
    const free = audio.scores[q + FREE_CLASS];
    const insertCost = audio.onsets[t] * costs.insertLetter;
    const substituteCost = audio.onsets[t] * costs.substituteLetter;
    const step = (x: number, stay: number, enter: number, add: number): void => {
      const entering = enter > stay;
      next[x] = (entering ? enter : stay) + add;
      back[row + x] = entering ? ENTER : STAY;
    };
    for (let w = 0; w <= N; w++) {
      step(w, cur[w], B[w], free);
      step(oI + w, cur[oI + w], B[w] - costs.insert, -insertCost);
      if (w === N || starts[w + 1] === starts[w]) {
        next[oG + w] = IMPOSSIBLE;
        continue;
      }
      step(oG + w, cur[oG + w], B[w] - costs.substitute, -substituteCost);
      for (let i = starts[w]; i < starts[w + 1]; i++) {
        const x = oL + 2 * i;
        let best = cur[x];
        let src = STAY;
        if (i === starts[w]) {
          if (B[w] > best) {
            best = B[w];
            src = ENTER;
          }
        } else {
          if (cur[x - 1] > best) {
            best = cur[x - 1];
            src = PREV_AFTER;
          }
          if (letters[i - 1] !== letters[i] && cur[x - 2] > best) {
            best = cur[x - 2];
            src = PREV_LETTER;
          }
        }
        next[x] = best + audio.scores[q + letters[i]];
        back[row + x] = src;
        step(x + 1, cur[x + 1], cur[x], free); // ENTER heißt hier: vom Buchstaben selbst
      }
    }
    [cur, next] = [next, cur];
  }

  // Freies Ende: die früheste Wortgrenze mit dem besten Wert.
  let w = toEnd ? N : 0;
  for (let k = 1; k <= N; k++) if (B[k] > B[w] + 1e-4) w = k;
  // Rückwärts ablesen. Bei Wiederholungen zählt der letzte Versuch (kommt hier zuerst).
  const status = new Array<S>(N).fill(S.Pending);
  const spans = new Array<FrameSpan | null>(N).fill(null);
  const mark = (word: number, value: S, span: FrameSpan | null = null): void => {
    if (status[word] !== S.Pending) return;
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
      const value = silentRun(audio.onsets, t) >= DROPOUT_FRAMES ? S.Unheard : S.Missing;
      for (let k = count; k > 0; k--) mark(--w, value);
    } else if (src === FROM_PAUSE || src === FROM_INSERT) {
      const x = src === FROM_PAUSE ? w : oI + w;
      while (back[t-- * width + x] !== ENTER);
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
  return { status, spans };
}

const TO_STATUS: Record<S, WordStatus> = {
  [S.Pending]: 'pending',
  [S.Correct]: 'correct',
  [S.Wrong]: 'wrong',
  [S.Missing]: 'missing',
  [S.Unheard]: 'pending',
};

/** Vergleicht den Ton mit dem Soll-Text (Uthmani-Wörter, bleiben unverändert). */
export function alignAcoustic(
  reference: readonly RefWord[],
  audio: AcousticFrames,
  costs: AcousticCosts = DEFAULT_ACOUSTIC_COSTS,
  /** Ausschnitt, der sicher bis zum letzten Soll-Wort reicht (zweiter Blick) */
  toEnd = false,
): AcousticResult {
  // Vorspann, der nie als Fehler zählt: Isti'adha, Basmala (außer sie ist selbst der Soll-Text).
  const first = reference[0];
  const basmalaIsText = first !== undefined && first.surah === 1 && first.verse === 1;
  const intro = basmalaIsText ? ISTIADHA : [...ISTIADHA, ...BASMALA];
  const letters: number[] = [];
  const starts = [0];
  for (const word of [...intro, ...reference.map((r) => r.display)]) {
    letters.push(...wordClasses(word));
    starts.push(letters.length);
  }
  const k = intro.length;
  if (reference.length === 0) return { words: [], extraWords: [], recitedCount: 0, correctCount: 0, spans: [] };
  const trace = viterbi(
    audio,
    letters,
    starts,
    new Set([0, ISTIADHA.length, k]),
    k,
    basmalaIsText ? null : { from: ISTIADHA.length, to: k },
    costs,
    toEnd,
  );
  const status = trace.status.slice(k);
  const spans = trace.spans.slice(k);
  const words = reference.map((r, i) => ({ ...r, status: TO_STATUS[status[i]] }));
  return {
    words,
    extraWords: [],
    recitedCount: words.filter((x) => x.status !== 'pending').length,
    correctCount: words.filter((x) => x.status === 'correct').length,
    spans,
  };
}

/**
 * Bis zu welchem Vers wird abgeglichen? Wie `pickVerseWindow`, aber nach gehörten Buchstaben
 * (`onsets`), weil es hier keine Wortzahl gibt. `verses[0]` = Wörter von Vers 1.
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

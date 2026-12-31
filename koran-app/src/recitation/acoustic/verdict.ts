/**
 * Vier Modelle, ein Urteil: Das Buchstaben-Modell weiß, wo welches Wort steht; Muaalem, Tajweed-v2 und Tilawa hören,
 * welcher Laut wirklich kam. Je möglichem Fehler werden ihre Meinungen gewichtet addiert. Gewichte und Grenze sind an
 * echten Lernenden und an eingesetzten Fehlern bestimmt: tools/model/ears/README.md.
 */
import { getSounds, type WordSounds } from '@/quran/phonemes';
import type { RefWord } from '@/types';

import type { FrameSpan } from './alignAcoustic';
import type { EarHeard } from './ctc';
import { EAR_NAMES, scoreSlips, type EarName, type SlipKind, type SoundSlip } from './ears';
import { freeSound } from './readings';
import { ALIF_WASL } from './soundCheck';

/** Hört die ganze Aufnahme (ohne Stille, 16 kHz mono) einmal an. */
export type Ears = Record<EarName, (pcm: Int16Array) => Promise<EarHeard>>;

/** Meinungen zu einem möglichen Fehler (log, über 0 = der falsche Laut passt besser), `null` = keine Meinung */
export type Opinions = Record<EarName, number | null>;

export interface Judged {
  slip: SoundSlip;
  opinions: Opinions;
  /** letzter Buchstabe vor einer Pause */
  atEnd: boolean;
}

/** So lang (Rahmen des Buchstaben-Modells, 20 s) werden Wörter höchstens am Stück zugeordnet. */
const MAX_PIECE_FRAMES = 500;
/** Ab dieser Länge (10 s) beginnt mit dem nächsten Vers ein neues Stück. */
const LONG_PIECE_FRAMES = 250;
/** So viel Ton kommt davor dazu; das Zuordnen darf ihn überspringen. */
const LEAD_FRAMES = 5;
/**
 * Danach mehr (1 s), höchstens bis kurz in das nächste Stück: Muaalem meldet einen Laut etwas später als das
 * Buchstaben-Modell. Ohne diesen Ton „fehlte“ der letzte Buchstabe (ghuyūb).
 */
const TAIL_FRAMES = 25;
const INTO_NEXT_FRAMES = 8;

const FATHA = '\u064e';
const VOWEL = /[\u064e-\u0650]/;
const FATHATAN = /\u064b/;
const TANWIN = /[\u064b-\u064d]/;
const TA_MARBUTA = '\u0629';
/** n und seine Angleichungen in der Lautschrift */
const NASAL = /[\u0646\u06ba\u06fe]/;

/** Aussprache, wenn nach dem Wort angehalten wird: Endvokal und -un/-in fallen weg, -an wird lang, -at wird -ah. */
export function pausal({ sounds, letters }: WordSounds, display: string): WordSounds {
  const last = letters[letters.length - 1];
  const list = [...sounds].map((sound, i) => ({ sound, letter: letters[i] }));
  const tanwin = TANWIN.test(display);
  while (list.length > 1) {
    const { sound, letter } = list[list.length - 1];
    const ending = VOWEL.test(sound) || (tanwin && NASAL.test(sound) && VOWEL.test(list[list.length - 2].sound));
    if (!ending || letter < last - 1) break;
    list.pop();
  }
  if (FATHATAN.test(display) && !display.includes(TA_MARBUTA)) list.push({ sound: FATHA, letter: last }, { sound: '\u0627', letter: last }, { sound: '\u0627', letter: last });
  const end = list[list.length - 1];
  if (display.includes(TA_MARBUTA) && end.sound === '\u062a') end.sound = '\u0647';
  return { sounds: list.map((x) => x.sound).join(''), letters: list.map((x) => x.letter) };
}

interface Piece {
  words: number[];
  from: number;
  to: number;
}

/** Wörter, die im Ton direkt aufeinander folgen, lange Stellen an Versgrenzen geteilt. */
function piecesOf(reference: readonly RefWord[], spans: readonly (FrameSpan | null)[]): Piece[] {
  const pieces: Piece[] = [];
  let cur: Piece | null = null;
  spans.forEach((span, i) => {
    if (!span) {
      cur = null;
      return;
    }
    const left = spans[i - 1];
    const newVerse = reference[i - 1]?.verse !== reference[i].verse;
    const length = cur ? span.to - cur.from : 0;
    if (!cur || !left || left.to > span.from || (newVerse && length > LONG_PIECE_FRAMES) || length > MAX_PIECE_FRAMES) {
      cur = { words: [], from: span.from, to: span.to };
      pieces.push(cur);
    }
    cur.words.push(i);
    cur.to = span.to;
  });
  return pieces;
}

export interface EvidenceInput {
  reference: readonly RefWord[];
  /** wo jedes richtig gefundene Wort steht (Rahmen des Buchstaben-Modells), `null` = nicht prüfen */
  spans: readonly (FrameSpan | null)[];
  pcm: Int16Array;
  sampleAt: (frame: number) => number;
  frames: number;
  /** wird nach diesem Wort angehalten? */
  stopped: (word: number) => boolean;
  ears: Ears;
}

/** Alle möglichen Lautfehler je Wort mit den Meinungen der drei Aussprache-Modelle. */
export async function gatherOpinions({ reference, spans, pcm, sampleAt, frames, stopped, ears }: EvidenceInput): Promise<Map<number, Judged[]>> {
  const pieces = piecesOf(reference, spans);
  const sounds = reference.map((w, i) => {
    const own = getSounds(w.surah, w.verse)[w.wordIndex];
    return own && spans[i] && stopped(i) && reference[i + 1]?.verse === w.verse ? pausal(own, w.display) : own;
  });
  /** Vers zu Ende, angehalten oder danach nichts Gehörtes mehr */
  const isEnd = (i: number): boolean => stopped(i) || reference[i + 1]?.verse !== reference[i].verse || !spans[i + 1];
  const found = new Map<number, Map<string, Judged>>();
  const at = (word: number, slip: SoundSlip): Judged => {
    const forWord = found.get(word) ?? new Map<string, Judged>();
    found.set(word, forWord);
    const key = `${slip.letter} ${slip.kind} ${slip.from}`;
    const judged = forWord.get(key) ?? { slip: { ...slip, word }, opinions: { muaalem: null, tajweed: null, tilawa: null }, atEnd: slip.letter >= lastLetter(reference[word].display) && isEnd(word) };
    forWord.set(key, judged);
    return judged;
  };
  // Muaalem zuerst: Es hört am genauesten, deshalb zählt sein Laut für „Gehört: …“.
  for (const ear of EAR_NAMES) {
    const heard = await ears[ear](pcm);
    const frameOf = (letterFrame: number): number => {
      const ms = sampleAt(Math.max(0, Math.min(frames, letterFrame))) / 16;
      return Math.max(0, Math.min(heard.frames, Math.round((ms - heard.startMs) / heard.frameMs)));
    };
    for (const [k, piece] of pieces.entries()) {
      const words = piece.words.map((i) => sounds[i]);
      if (words.some((w) => !w)) continue;
      const next = pieces.slice(k + 1).find((p) => p.from >= piece.to)?.from ?? frames;
      const end = Math.min(piece.to + TAIL_FRAMES, next + INTO_NEXT_FRAMES);
      const slips = await scoreSlips(ear, heard, words, frameOf(piece.from - LEAD_FRAMES), piece.to + TAIL_FRAMES >= frames ? heard.frames : frameOf(end));
      for (const { slip, score } of slips) {
        const { opinions } = at(piece.words[slip.word], slip);
        opinions[ear] = Math.max(score, opinions[ear] ?? -Infinity);
      }
    }
  }
  const out = new Map<number, Judged[]>();
  for (const [word, slips] of found) {
    const { display } = reference[word];
    const free = freeSound(reference[word]);
    const isFree = ({ letter, kind }: SoundSlip): boolean => free?.at === letter && (free.kind === 'letter') === (kind === 'letter' || kind === 'gone');
    // Hamzat al-Wasl am Versanfang: Wer durchliest, spricht sie nicht (ahadu-llahu).
    const silentStart = display.startsWith(ALIF_WASL);
    out.set(
      word,
      // Ein Fehler, der sich nicht anders schreibt, ist keiner: z. B. -an, beim Anhalten richtig als langes a gelesen (kufuwa).
      [...slips.values()].filter(({ slip }) => spellSlip(display, slip) !== display && !(silentStart && slip.letter === 0) && !isFree(slip)),
    );
  }
  return out;
}

/** Gewicht je Meinung, je Art ein Grundwert (gelernt: tools/model/ears/learn-weights.py). */
type Weights = Record<EarName, number> & { best: number; least: number };
const WEIGHTS: Weights = { muaalem: 0.88, tajweed: 1.24, tilawa: 0.89, best: -0.15, least: -0.04 };
/** Für typische Fehler (`typical.ts`): Tilawa zählt kaum, weil es fast immer zum richtigen Wort neigt. */
export const TYPICAL_WEIGHTS: Weights = { ...WEIGHTS, muaalem: 0.9, tajweed: 0.8, tilawa: 0.2 };
const BASE = -2.59;
const KIND: Record<SlipKind, number> = { letter: -0.2, gone: -2.17, vowel: 2.14, lost: -0.86, long: 0.22, short: -0.69, other: 2.14 };
/** Ab hier gibt es einen Hinweis. */
export const LIMIT = -0.5;
/** „Anderer Buchstabe“ mitten im Wort: Darunter waren es an echten Lernenden fast nur Verwechslungen des Modells (l wie n, n wie m). */
const LETTER_LIMIT = 0.5;
/** Letzter Buchstabe vor einer Pause: verklingt oft (khawf wie khawm), deshalb strenger, vor allem bei „anderer Buchstabe“. */
const LIMIT_AT_END = 0;
const LETTER_LIMIT_AT_END = 3;
/** Ab hier ist ein falscher oder fehlender Buchstabe ein Fehler und nicht nur ein Hinweis. */
export const SURE = 3;
const CLAMP = 10;

/** Ab welchem Urteil es für diesen Laut einen Hinweis gibt. */
export function limitFor({ slip, atEnd }: Judged): number {
  if (!atEnd) return slip.kind === 'letter' ? LETTER_LIMIT : LIMIT;
  return slip.kind === 'letter' ? LETTER_LIMIT_AT_END : LIMIT_AT_END;
}

/**
 * Über `limitFor` = wahrscheinlich falsch gesagt. Muaalem und mindestens eines der anderen beiden müssen den falschen Laut
 * besser finden als den richtigen: Ein einzelnes Modell kippt manchmal (qul wie qal).
 */
export function judge({ slip, opinions }: Pick<Judged, 'slip' | 'opinions'>, weights: Weights = WEIGHTS): number {
  const { muaalem, tajweed, tilawa } = opinions;
  if (muaalem === null || muaalem <= 0 || Math.max(tajweed ?? -1, tilawa ?? -1) <= 0) return -Infinity;
  // Anderer langer Vokal: nur, wenn alle drei ihn hören. An 807 Aufnahmen kein Fehlalarm bei rund 2.600 langen Vokalen, sonst 7.
  if (slip.kind === 'other' && Math.min(tajweed ?? -1, tilawa ?? -1) <= 0) return -Infinity;
  const scaled = (x: number): number => Math.max(-CLAMP, Math.min(CLAMP, x)) / 5;
  const m = scaled(muaalem);
  const a = scaled(tajweed ?? tilawa ?? 0);
  const b = scaled(tilawa ?? tajweed ?? 0);
  return BASE + KIND[slip.kind] + weights.muaalem * m + weights.tajweed * a + weights.tilawa * b + weights.best * Math.min(m, Math.max(a, b)) + weights.least * Math.min(m, a, b);
}

const LETTER = /[\u0621-\u063a\u0641-\u064a\u0671]/;
const TATWEEL = '\u0640';
const lastLetter = (display: string): number => [...display].filter((ch) => LETTER.test(ch) && ch !== TATWEEL).length - 1;
const TANWIN_OF: Record<string, string> = { '\u064e': '\u064b', '\u064f': '\u064c', '\u0650': '\u064d' };

/** Das Uthmani-Wort mit dem gehörten Laut, für „Gehört: …“. */
export function spellSlip(display: string, slip: SoundSlip): string {
  const { letter, kind, to } = slip;
  if (kind === 'short' || kind === 'long' || kind === 'other') return withLength(display, slip);
  let at = -1;
  return [...display]
    .map((ch) => {
      if (LETTER.test(ch) && ch !== TATWEEL) at++;
      if (at !== letter) return ch;
      if (kind === 'gone') return '';
      if (LETTER.test(ch)) return kind === 'letter' ? to : ch;
      if (kind === 'letter') return ch;
      if (VOWEL.test(ch)) return kind === 'lost' ? '\u0652' : to;
      if (TANWIN.test(ch)) return kind === 'lost' ? '\u0652' : TANWIN_OF[to];
      return ch;
    })
    .join('');
}

const DAGGER_ALIF = '\u0670';
/** Dehnungszeichen im Koran-Text nach a, u, i */
const STRETCH: Record<string, readonly string[]> = {
  '\u064e': ['\u0627', '\u0649', DAGGER_ALIF],
  '\u064f': ['\u0648', '\u06e5'],
  '\u0650': ['\u064a', '\u0649', '\u06e6'],
};

/** Das Wort ohne die Dehnung nach dem Vokal von `letter` (qālu) oder mit einer zusätzlichen (ʿilmā). */
function withLength(display: string, { letter, kind, from, to }: SoundSlip): string {
  const chars = [...display];
  let at = -1;
  const vowel = chars.findIndex((ch) => {
    if (LETTER.test(ch) && ch !== TATWEEL) at++;
    return at === letter && ch === from;
  });
  if (vowel < 0) return display;
  if (kind === 'long') return [...chars.slice(0, vowel + 1), STRETCH[from][0], ...chars.slice(vowel + 1)].join('');
  const stretch = chars.findIndex((ch, i) => i > vowel && STRETCH[from].includes(ch));
  if (stretch < 0 || stretch > vowel + 3) return display;
  // Ein langes a mit Träger zählt als ein Zeichen: \u0649\u0670 (ʿalā) und \u0648\u0670 (ṣalāh).
  const start = chars[stretch] === DAGGER_ALIF && stretch === vowel + 2 && chars[vowel + 1] === '\u0648' ? stretch - 1 : stretch;
  const end = chars[stretch] === '\u0649' && chars[stretch + 1] === DAGGER_ALIF ? stretch + 2 : stretch + 1;
  if (kind === 'other') return [...chars.slice(0, vowel), to, ...chars.slice(vowel + 1, start), STRETCH[to][0], ...chars.slice(end)].join('');
  return [...chars.slice(0, start), ...chars.slice(end)].join('');
}

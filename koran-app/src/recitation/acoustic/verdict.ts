/**
 * Drei Modelle, ein Urteil: Das Buchstaben-Modell weiß, wo welches Wort steht, Tilawa und Tajweed-v2 hören, welcher Laut
 * wirklich kam. Je möglichem Fehler werden die drei Meinungen gewichtet addiert. Gewichte und Grenze sind an eingesetzten
 * Fehlern und richtig gelesenen Laien-Aufnahmen bestimmt: tools/model/ears/README.md.
 */
import { getSounds, type WordSounds } from '@/quran/phonemes';
import type { RefWord } from '@/types';

import type { FrameSpan } from './alignAcoustic';
import type { EarHeard } from './ctc';
import { scoreSlips, type EarName, type SoundSlip } from './ears';
import { freeSound } from './readings';
import { ALIF_WASL } from './soundCheck';

/** Hört die ganze Aufnahme (ohne Stille, 16 kHz mono) einmal an. */
export type Ears = Record<EarName, (pcm: Int16Array) => Promise<EarHeard>>;

/** Meinungen zu einem möglichen Fehler (log, über 0 = der falsche Laut passt besser), `null` = keine Meinung */
export interface Opinions {
  letters: number | null;
  tilawa: number | null;
  tajweed: number | null;
}

export interface Judged {
  slip: SoundSlip;
  opinions: Opinions;
}

/** Was das Buchstaben-Modell zu einem Laut sagt: im einzelnen Wort (`alone`) und im ganzen Vers (`whole`). */
export interface LetterOpinion {
  letter: number;
  sound: string | null;
  alone: number | null;
  whole: number;
}

/** So lang (Rahmen des Buchstaben-Modells, 20 s) werden Wörter höchstens am Stück zugeordnet. */
const MAX_PIECE_FRAMES = 500;
/** Ton davor und danach, den das Zuordnen überspringen darf. */
const MARGIN_FRAMES = 5;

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

/** Wörter, die im Ton direkt aufeinander folgen, in Stücken an Versgrenzen. */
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
    if (!cur || !left || left.to > span.from || newVerse || span.to - cur.from > MAX_PIECE_FRAMES) {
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
  letters: ReadonlyMap<number, readonly LetterOpinion[]>;
  ears: Ears;
}

/** Alle möglichen Lautfehler je Wort mit den drei Meinungen. */
export async function gatherOpinions({ reference, spans, pcm, sampleAt, frames, stopped, letters, ears }: EvidenceInput): Promise<Map<number, Judged[]>> {
  const pieces = piecesOf(reference, spans);
  const sounds = reference.map((w, i) => {
    const own = getSounds(w.surah, w.verse)[w.wordIndex];
    return own && spans[i] && stopped(i) && reference[i + 1]?.verse === w.verse ? pausal(own, w.display) : own;
  });
  const found = new Map<number, Map<string, Judged>>();
  const at = (word: number, slip: SoundSlip): Judged => {
    const forWord = found.get(word) ?? new Map<string, Judged>();
    found.set(word, forWord);
    const key = `${slip.letter} ${slip.from} ${slip.to}`;
    const judged = forWord.get(key) ?? { slip: { ...slip, word }, opinions: { letters: null, tilawa: null, tajweed: null } };
    forWord.set(key, judged);
    return judged;
  };
  for (const ear of ['tilawa', 'tajweed'] as const) {
    const heard = await ears[ear](pcm);
    const frameOf = (letterFrame: number): number => {
      const ms = sampleAt(Math.max(0, Math.min(frames, letterFrame))) / 16;
      return Math.max(0, Math.min(heard.frames, Math.round((ms - heard.startMs) / heard.frameMs)));
    };
    for (const piece of pieces) {
      const words = piece.words.map((i) => sounds[i]);
      if (words.some((w) => !w)) continue;
      const slips = await scoreSlips(ear, heard, words, frameOf(piece.from - MARGIN_FRAMES), frameOf(piece.to + MARGIN_FRAMES));
      for (const { slip, score } of slips) {
        const { opinions } = at(piece.words[slip.word], slip);
        opinions[ear] = Math.max(score, opinions[ear] ?? -Infinity);
      }
    }
  }
  const out = new Map<number, Judged[]>();
  for (const [word, slips] of found) {
    const own = letters.get(word) ?? [];
    const free = freeSound(reference[word]);
    // Hamzat al-Wasl am Versanfang: Wer durchliest, spricht sie nicht (ahadu-llahu).
    const silentStart = reference[word].display.startsWith(ALIF_WASL);
    const { display } = reference[word];
    // Ein Fehler, der sich nicht anders schreibt, ist keiner: z. B. -an, beim Anhalten richtig als langes a gelesen (kufuwa).
    const list = [...slips.values()].filter(({ slip }) => spellSlip(display, slip) !== display && !(silentStart && slip.letter === 0) && !(free && free.at === slip.letter && (free.kind === 'letter') === (slip.kind === 'letter')));
    for (const { slip, opinions } of list) {
      const same = own.find((x) => x.letter === slip.letter && x.sound === slip.to);
      if (same) opinions.letters = letterValue(same);
    }
    out.set(word, list);
  }
  return out;
}

/** Nicht einzeln gehört = im ganzen Vers war die Abweichung aussichtslos. */
const NOT_HEARD_ALONE = -8;
const WHOLE_SHARE = 0.2;
export const letterValue = ({ alone, whole }: LetterOpinion): number => (alone ?? NOT_HEARD_ALONE) + WHOLE_SHARE * Math.max(-20, Math.min(20, whole));

/** Gewichte für [Buchstaben-Modell, Tilawa, Tajweed-v2] und Grundwert, je Art; Summe über `LIMIT` = Hinweis. */
type Weighed = Exclude<SoundSlip['kind'], 'short' | 'long'>;

export const WEIGHTS: Record<Weighed, { weights: readonly [number, number, number]; base: number }> = {
  vowel: { weights: [0.11, 1.03, 1.18], base: 0.97 },
  letter: { weights: [1.49, 0.9, 0.69], base: -0.52 },
  // Dafür gab es keine eingesetzten Fehler: Es zählt nur, wo beide Aussprache-Modelle deutlich dafür sind.
  lost: { weights: [0, 1.03, 1.18], base: -2 },
};
export const LIMIT = -0.5;
/**
 * Widerspricht eines der beiden Aussprache-Modelle so deutlich oder hat es keine Meinung, gibt es keinen Hinweis. Am Rand einer
 * Aufnahme kippt ein einzelnes Modell manchmal (qul wie qal).
 */
const AGAINST = -4;
/** Vokallänge: Beide Aussprache-Modelle müssen so deutlich dafür sein (bestimmt an echten Lernenden, README). */
const LENGTH_SURE = 1;
const CLAMP = 12;
/** Wert ohne Meinung */
const NO_OPINION = -2;
const scaled = (x: number | null): number => (x === null ? NO_OPINION : Math.max(-CLAMP, Math.min(CLAMP, x)) / 5);

export function judge({ slip, opinions }: Judged): number {
  if (Math.min(opinions.tilawa ?? -Infinity, opinions.tajweed ?? -Infinity) <= AGAINST) return -Infinity;
  if (slip.kind === 'short' || slip.kind === 'long') {
    const least = Math.min(opinions.tilawa ?? -Infinity, opinions.tajweed ?? -Infinity);
    return least > LENGTH_SURE ? least - LENGTH_SURE : -Infinity;
  }
  const { weights, base } = WEIGHTS[slip.kind];
  return base + weights[0] * scaled(opinions.letters) + weights[1] * scaled(opinions.tilawa) + weights[2] * scaled(opinions.tajweed);
}

const LETTER = /[\u0621-\u063a\u0641-\u064a\u0671]/;
const TATWEEL = '\u0640';
const TANWIN_OF: Record<string, string> = { '\u064e': '\u064b', '\u064f': '\u064c', '\u0650': '\u064d' };

/** Das Uthmani-Wort mit dem gehörten Laut, für „Gehört: …“. */
export function spellSlip(display: string, slip: SoundSlip): string {
  const { letter, kind, to } = slip;
  if (kind === 'short' || kind === 'long') return withLength(display, slip);
  let at = -1;
  return [...display]
    .map((ch) => {
      if (LETTER.test(ch) && ch !== TATWEEL) {
        at++;
        return at === letter && kind === 'letter' ? to : ch;
      }
      if (at !== letter || kind === 'letter') return ch;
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
function withLength(display: string, { letter, kind, from }: SoundSlip): string {
  const chars = [...display];
  let at = -1;
  const vowel = chars.findIndex((ch) => {
    if (LETTER.test(ch) && ch !== TATWEEL) at++;
    return at === letter && ch === from;
  });
  if (vowel < 0) return display;
  if (kind === 'long') return [...chars.slice(0, vowel + 1), STRETCH[from][0], ...chars.slice(vowel + 1)].join('');
  const stretch = chars.findIndex((ch, i) => i > vowel && STRETCH[from].includes(ch));
  return stretch < 0 || stretch > vowel + 3 ? display : [...chars.slice(0, stretch), ...chars.slice(stretch + 1)].join('');
}

/**
 * Die Seite wie im gedruckten Madina-Mushaf: 15 Zeilen, jede mit genau den Wörtern, die dort stehen.
 *
 * Text und Schrift: König-Fahd-Komplex, „KFGQPC Hafs Smart“ 0.8 (`assets/fonts`), unverändert. Jedes Zeichen ist ein fertiges Stück Schrift
 * samt Vokalen, deshalb sieht es überall gleich aus. (Die Unicode-Schrift des Komplexes verliert in Safaris Technik Vokalzeichen.) Lesbar
 * ist der Text nur mit dieser Schrift: Vorlesen, Suchen und Abgleich nehmen immer den Tanzil-Text aus `index.ts`.
 * Zeilen, Zeilenbreiten und Prüfung: tools/mushaf/README.md.
 */
import { MP3QURAN_WORDS } from '@/audio/wordMap';

import data from './data/mushaf.json';
import { getVerseWords } from './index';
import { pageParts } from './pages';

const { text, lines } = data as unknown as {
  /** [Sure][Vers], Wörter mit Leerzeichen getrennt, zuletzt die Versnummer */
  text: string[][];
  /** [Seite][Zeile]: Zeilennummer 1–15, Zahl der Wörter, Breite aller Wörter und Versnummern in em */
  lines: [number, number, number][][];
};

export const LINES_PER_PAGE = 15;
/** Kleinster Abstand zwischen zwei Wörtern in em */
export const MIN_GAP = 0.11;

export interface MushafWord {
  surah: number;
  verse: number;
  /** Wort-Nummern in unserem Text; fast immer dieselbe, nur 15:7 schreibt „law mā“ zusammen */
  from: number;
  to: number;
  /** Nur mit der Mushaf-Schrift lesbar */
  glyphs: string;
  /** Dasselbe Wort als normaler Text, für die Vorlesefunktion */
  label: string;
  /** Letztes Wort des Verses: danach kommt die Versnummer */
  last: boolean;
}

export type MushafLine =
  | { kind: 'name'; line: number; surah: number }
  | { kind: 'basmala'; line: number; surah: number }
  | { kind: 'text'; line: number; em: number; words: MushafWord[] };

/** Diese Zeichen gelten sonst als Schrift von links nach rechts. */
const rtl = (glyphs: string): string => [...glyphs].map((g) => `\u200F${g}`).join('');

/** Wörter eines Verses, wie sie gedruckt werden. */
export function mushafWords(surah: number, verse: number): MushafWord[] {
  const printed = text[surah - 1][verse - 1].split(' ').slice(0, -1);
  const ours = getVerseWords(surah)[verse - 1];
  // Dieselbe Wortzählung wie bei mp3quran.
  const map = MP3QURAN_WORDS[`${surah}:${verse}`]?.map;
  return printed.map((glyphs, i) => {
    const [from, to] = map ? map[i] : [i, i];
    return { surah, verse, from, to, glyphs: rtl(glyphs), label: ours.slice(from, to + 1).join(' '), last: i === printed.length - 1 };
  });
}

export const MUSHAF_BASMALA = mushafWords(1, 1)
  .map((w) => w.glyphs)
  .join(' ');

/** Versnummer im Kreis, ein Zeichen der Mushaf-Schrift. */
export function verseSign(surah: number, verse: number): string {
  const verseText = text[surah - 1][verse - 1];
  return rtl(verseText.slice(verseText.lastIndexOf(' ') + 1));
}

const cache = new Map<number, MushafLine[]>();

export function pageLines(page: number): MushafLine[] {
  const known = cache.get(page);
  if (known) return known;
  const out: MushafLine[] = [];
  const words = pageParts(page).flatMap(({ surah, from, to }) => Array.from({ length: to - from + 1 }, (_, i) => mushafWords(surah, from + i)).flat());
  let at = 0;
  for (const [line, count, em] of lines[page - 1]) {
    const row = words.slice(at, at + count);
    at += count;
    const { surah, verse, from } = row[0];
    if (verse === 1 && from === 0) {
      const basmala = surah !== 1 && surah !== 9;
      out.push({ kind: 'name', line: line - (basmala ? 2 : 1), surah });
      if (basmala) out.push({ kind: 'basmala', line: line - 1, surah });
    }
    out.push({ kind: 'text', line, em, words: row });
  }
  cache.set(page, out);
  return out;
}

/** Breite der längsten Zeile in em; danach richtet sich die Schriftgröße der Seite. */
export function pageEm(page: number): number {
  return Math.max(...pageLines(page).map((l) => (l.kind === 'text' ? l.em + MIN_GAP * (l.words.length + l.words.filter((w) => w.last).length - 1) : 0)));
}

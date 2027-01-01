/// <reference types="jest" />
import { getSurahs, getVerses, getVerseWords } from '../index';
import { LINES_PER_PAGE, mushafWords, pageLines, verseSign } from '../mushaf';
import { juzOf, PAGE_COUNT } from '../pages';

/** Nur die Buchstaben, in einer Schreibweise für beide Kodierungen. */
const letters = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[^\u0621-\u063a\u0641-\u064a\u0671]/g, '')
    .replace(/[\u0671\u0621]/g, (c) => (c === '\u0671' ? '\u0627' : ''))
    .replace(/\u0649/g, '\u064a')
    .replace(/\u0627/g, '');

describe('printed mushaf', () => {
  it('prints every word of our text once, and the same print always means the same word', () => {
    const meaning = new Map<string, string>();
    for (const { number: surah } of getSurahs()) {
      const ours = getVerseWords(surah);
      getVerses(surah).forEach((_, i) => {
        const printed = mushafWords(surah, i + 1);
        expect(printed.flatMap((w) => Array.from({ length: w.to - w.from + 1 }, (_x, k) => w.from + k))).toEqual(ours[i].map((_w, k) => k));
        for (const w of printed) {
          const word = letters(w.label);
          if (!meaning.has(w.glyphs)) meaning.set(w.glyphs, word);
          expect([surah, i + 1, w.glyphs, meaning.get(w.glyphs)]).toEqual([surah, i + 1, w.glyphs, word]);
        }
      });
    }
    expect(meaning.size).toBeGreaterThan(20000);
  });

  it('puts every word of the Quran on exactly one line, in order', () => {
    const seen: string[] = [];
    for (let page = 1; page <= PAGE_COUNT; page++) {
      for (const line of pageLines(page)) if (line.kind === 'text') for (const w of line.words) seen.push(`${w.surah}:${w.verse}:${w.from}`);
    }
    const all = getSurahs().flatMap(({ number, verseCount }) => Array.from({ length: verseCount }, (_, i) => mushafWords(number, i + 1)).flat());
    expect(seen).toEqual(all.map((w) => `${w.surah}:${w.verse}:${w.from}`));
  });

  it('fills 15 lines on every page after the opening, with a name and basmala before each surah', () => {
    const names: number[] = [];
    for (let page = 1; page <= PAGE_COUNT; page++) {
      const lines = pageLines(page);
      const numbers = lines.map((l) => l.line);
      if (page > 2) expect(numbers).toEqual(Array.from({ length: LINES_PER_PAGE }, (_, i) => i + 1));
      else expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      lines.forEach((l, i) => {
        if (l.kind !== 'name') return;
        names.push(l.surah);
        expect(lines[i + 1].kind).toBe(l.surah === 1 || l.surah === 9 ? 'text' : 'basmala');
      });
    }
    expect(names).toEqual(getSurahs().map((s) => s.number));
  });

  it('matches the printed page 301 (Al-Kahf 62 to 74) line by line', () => {
    const lines = pageLines(301).map((l) => (l.kind === 'text' ? l.words : []));
    expect(lines).toHaveLength(15);
    expect([lines[0][0].verse, lines[0].length, lines[1][0].from]).toEqual([62, 10, 10]);
    // Zeile 8 endet mit „qāla“ aus Vers 69, Zeile 15 mit Vers 74
    expect([lines[7].at(-1)?.verse, lines[7].at(-1)?.from]).toEqual([69, 0]);
    expect([lines[14].at(-1)?.verse, lines[14].at(-1)?.last]).toEqual([74, true]);
  });

  it('knows verse signs and juz', () => {
    // Gleiche Nummer, gleiches Zeichen, in jeder Sure
    expect(verseSign(2, 7)).toBe(verseSign(1, 7));
    expect(new Set(Array.from({ length: 286 }, (_, i) => verseSign(2, i + 1))).size).toBe(286);
    expect([juzOf(1, 1), juzOf(18, 74), juzOf(18, 75), juzOf(114, 6)]).toEqual([1, 15, 16, 30]);
  });
});

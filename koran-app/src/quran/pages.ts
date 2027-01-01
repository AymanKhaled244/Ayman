/**
 * Seiten des Madina-Mushaf (604 Seiten, 15 Zeilen), wie ihn die meisten zum Auswendiglernen benutzen.
 * Seitenanfänge: Tanzil-Projekt, Quran Metadata 1.0 (CC BY 3.0). Jede Seite beginnt mit einem neuen Vers.
 * Die Zeilen innerhalb einer Seite brechen je nach Bildschirm anders um als im gedruckten Mushaf.
 */
import { getSurah } from './index';
import starts from './data/pages.json';

const STARTS = starts as [number, number][];

export const PAGE_COUNT = STARTS.length;

export interface PagePart {
  surah: number;
  /** erster und letzter Vers dieser Sure auf der Seite */
  from: number;
  to: number;
}

function before(a: readonly [number, number], surah: number, verse: number): boolean {
  return a[0] < surah || (a[0] === surah && a[1] <= verse);
}

/** Seite (1–604), auf der ein Vers steht. */
export function pageOf(surah: number, verse: number): number {
  let lo = 0;
  let hi = STARTS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (before(STARTS[mid], surah, verse)) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/** Was auf einer Seite steht, der Reihe nach (kurze Suren teilen sich eine Seite). */
export function pageParts(page: number): PagePart[] {
  if (!Number.isInteger(page) || page < 1 || page > PAGE_COUNT) throw new RangeError(`Seite ${page} gibt es nicht (1 bis ${PAGE_COUNT}).`);
  const [firstSurah, firstVerse] = STARTS[page - 1];
  const next = STARTS[page];
  const parts: PagePart[] = [];
  for (let surah = firstSurah; surah <= 114; surah++) {
    const from = surah === firstSurah ? firstVerse : 1;
    if (next && before(next, surah, from)) break;
    const to = next && next[0] === surah ? next[1] - 1 : getSurah(surah).verseCount;
    parts.push({ surah, from, to });
    if (next && next[0] === surah) break;
  }
  return parts;
}

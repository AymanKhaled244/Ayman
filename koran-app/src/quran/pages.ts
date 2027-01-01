/**
 * Seiten des Madina-Mushaf (604 Seiten, 15 Zeilen), wie ihn die meisten zum Auswendiglernen benutzen. Jede Seite beginnt mit einem neuen Vers.
 * Seitenanfänge: heutige Ausgabe des König-Fahd-Komplexes (kfgqpc_hafs_v30). In 25 Seiten, meist am Ende, weicht sie um wenige Verse von der
 * älteren Ausgabe ab, die Tanzil beschreibt. Juz-Anfänge: Tanzil-Projekt, Quran Metadata 1.0 (CC BY 3.0).
 */
import { getSurah } from './index';
import juzStarts from './data/juz.json';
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

/** Was von `list[index]` bis zum nächsten Anfang steht, je Sure ein Teil. */
function partsFrom(list: readonly [number, number][], index: number): PagePart[] {
  const [firstSurah, firstVerse] = list[index];
  const next = list[index + 1];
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

/** Was auf einer Seite steht, der Reihe nach (kurze Suren teilen sich eine Seite). */
export function pageParts(page: number): PagePart[] {
  if (!Number.isInteger(page) || page < 1 || page > PAGE_COUNT) throw new RangeError(`Seite ${page} gibt es nicht (1 bis ${PAGE_COUNT}).`);
  return partsFrom(STARTS, page - 1);
}

const JUZ = juzStarts as [number, number][];

export const JUZ_COUNT = JUZ.length;

/** Suren (oder Teile davon) in einem Juz (1 bis 30). */
export function juzParts(juz: number): PagePart[] {
  if (!Number.isInteger(juz) || juz < 1 || juz > JUZ_COUNT) throw new RangeError(`Juz ${juz} gibt es nicht (1 bis ${JUZ_COUNT}).`);
  return partsFrom(JUZ, juz - 1);
}

/** Juz, in dem ein Vers steht. */
export function juzOf(surah: number, verse: number): number {
  return JUZ.findLastIndex((start) => before(start, surah, verse)) + 1;
}

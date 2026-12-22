/**
 * Koran-Daten: Sure-Infos, Verse (Tanzil Uthmani) und Soll-Wörter für den Abgleich.
 *
 * Daten werden von `tools/build-quran-data.mjs` erzeugt (nicht von Hand ändern).
 * Der Text wird nie verändert; nur die Tanzil-Konvention „Basmala vor Vers 1“ ist entfernt,
 * die Basmala gibt es separat als `BISMILLAH`.
 *
 * Alle zurückgegebenen Arrays/Objekte sind eingefroren und werden geteilt (stabile Identität
 * für React) – nicht verändern, bei Bedarf kopieren.
 */
import type { RefWord, SurahInfo } from '@/types';

import quranData from './data/quran-uthmani.json';
import surahData from './data/surahs.json';

const SURAH_COUNT = 114;

const QURAN: readonly (readonly string[])[] = Object.freeze(
  (quranData as string[][]).map((verses) => Object.freeze(verses)),
);

const SURAHS: readonly SurahInfo[] = Object.freeze(
  (surahData as SurahInfo[]).map((s) => Object.freeze({ ...s })),
);

/** Uthmani-Text von 1:1 („Im Namen Allahs, des Allerbarmers, des Barmherzigen“). */
export const BISMILLAH: string = QURAN[0][0];

/** Quellenangabe für „Über die App“ (CC BY 3.0 verlangt Quelle + Link). */
export const TANZIL_ATTRIBUTION =
  'Der Koran-Text (Uthmani) stammt vom Tanzil-Projekt, steht unter der Lizenz CC BY 3.0 und wird unverändert angezeigt: https://tanzil.net';

/**
 * Ein Token ohne Buchstaben ist nur ein Koran-Zeichen (Pausenzeichen ۖ ۗ ۚ …, Rub-el-Hizb ۞,
 * Sajda ۩ …) und kein eigenes Wort. Bewusst als explizite Zeichenklasse statt \p{L}, damit es
 * in jeder JS-Engine (Hermes, JSC, V8) gleich funktioniert.
 */
const LETTER =
  /[A-Za-z0-9\u0621-\u063A\u0641-\u064A\u0660-\u0669\u066E\u066F\u0671-\u06D3\u06D5\u06EE-\u06FC\u06FF\u0750-\u077F\u08A0-\u08C9]/;

function isMarkOnly(token: string): boolean {
  return !LETTER.test(token);
}

/**
 * Zerlegt einen Vers an Leerzeichen in Anzeige-Wörter. Reine Zeichen-Tokens werden mit
 * Leerzeichen an das vorige Wort gehängt (am Versanfang, z. B. ۞, vor das nächste Wort gesetzt).
 * Invariante: `words.join(' ') === verseText`.
 */
function splitVerse(verseText: string): readonly string[] {
  const words: string[] = [];
  let prefix = '';
  for (const token of verseText.split(' ')) {
    if (isMarkOnly(token)) {
      if (words.length > 0) words[words.length - 1] += ' ' + token;
      else prefix = prefix ? `${prefix} ${token}` : token;
    } else {
      words.push(prefix ? `${prefix} ${token}` : token);
      prefix = '';
    }
  }
  // Nur theoretisch (Vers ganz ohne Buchstaben): Text trotzdem nicht verlieren.
  if (prefix) words.push(prefix);
  return Object.freeze(words);
}

/** Wörter je Vers, pro Sure erst bei Bedarf berechnet. */
const wordCache = new Map<number, readonly (readonly string[])[]>();

function versesAsWords(surah: number): readonly (readonly string[])[] {
  let cached = wordCache.get(surah);
  if (!cached) {
    cached = Object.freeze(QURAN[surah - 1].map(splitVerse));
    wordCache.set(surah, cached);
  }
  return cached;
}

/** Alle 114 Suren, Reihenfolge 1..114. */
export function getSurahs(): SurahInfo[] {
  return SURAHS as SurahInfo[];
}

/** Infos zu Sure `n` (1..114). Wirft `RangeError` außerhalb des Bereichs. */
export function getSurah(n: number): SurahInfo {
  if (!Number.isInteger(n) || n < 1 || n > SURAH_COUNT) {
    throw new RangeError(`Sure ${n} gibt es nicht (erlaubt: 1–${SURAH_COUNT}).`);
  }
  return SURAHS[n - 1];
}

/** Verse einer Sure als Uthmani-Text, Index 0 = Vers 1 (ohne vorangestellte Basmala). */
export function getVerses(surah: number): string[] {
  getSurah(surah);
  return QURAN[surah - 1] as string[];
}

/**
 * Anzeige-Wörter je Vers, Index 0 = Vers 1. Dieselbe Zählung wie `getRefWords`: freistehende
 * Pausenzeichen hängen am Nachbarwort. Verse nie selbst an Leerzeichen trennen, sonst verrutschen
 * Markierungen, Wort-Ton und Mitlesen.
 */
export function getVerseWords(surah: number): readonly (readonly string[])[] {
  getSurah(surah);
  return versesAsWords(surah);
}

/**
 * Soll-Wörter für den Abgleich, Verse `fromVerse`..`toVerse` (1-basiert, inklusive).
 * `toVerse` wird auf die Versanzahl begrenzt (auch `Infinity` ist erlaubt).
 * `display` ist der Original-Text des Wortes; Koran-Zeichen hängen am Nachbarwort.
 * `wordIndex` zählt nur echte Wörter, 0-basiert je Vers.
 *
 * Wirft `RangeError` bei ungültiger Sure oder ungültigem `fromVerse`.
 * Liefert `[]`, wenn `toVerse < fromVerse`.
 */
export function getRefWords(surah: number, fromVerse: number, toVerse: number): RefWord[] {
  const info = getSurah(surah);
  if (!Number.isInteger(fromVerse) || fromVerse < 1 || fromVerse > info.verseCount) {
    throw new RangeError(
      `Vers ${fromVerse} gibt es in Sure ${surah} nicht (erlaubt: 1–${info.verseCount}).`,
    );
  }
  if (!(Number.isInteger(toVerse) || toVerse === Infinity)) {
    throw new RangeError(`Ungültiger Endvers: ${toVerse}`);
  }
  const last = Math.min(toVerse, info.verseCount);
  const verses = versesAsWords(surah);
  const result: RefWord[] = [];
  for (let verse = fromVerse; verse <= last; verse++) {
    verses[verse - 1].forEach((display, wordIndex) => {
      result.push({ surah, verse, wordIndex, display });
    });
  }
  return result;
}

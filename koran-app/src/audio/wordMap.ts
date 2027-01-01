/**
 * Zuordnung zwischen unseren Wörtern (Tanzil, `RefWord.wordIndex`, 0-basiert) und der
 * Wort-Zählung von quran.com (`position`, 1-basiert) – Quelle der Wort-Audios und Zeitmarken.
 *
 * In 6232 von 6236 Versen passen beide 1:1 (Position = wordIndex + 1). Ausnahmen stehen in
 * `data/wordMapExceptions.json`, erzeugt von `tools/audio/compare-word-counts.mjs`
 * (z. B. schreibt quran.com „بَعْدَ مَا“ als ein Wort, Tanzil als zwei).
 *
 * Grundsatz: lieber nur den Vers hervorheben als ein falsches Wort. Alles, was nicht sicher
 * zuzuordnen ist, liefert `null`.
 */
import { getVerses } from '@/quran';

import exceptionsData from './data/wordMapExceptions.json';

/** [erster, letzter] wordIndex (inklusive). */
export type WordRange = readonly [number, number];

interface VerseException {
  ours: number;
  source: number;
  /** map[position-1] = Bereich unserer Wörter; fehlt = 1:1 */
  map?: readonly (readonly number[])[];
  /** Zuordnung nur ungefähr → nie ein einzelnes Wort hervorheben */
  approx?: boolean;
}

/** Verse, in denen eine Quelle anders zählt als unser Text, z. B. "8:6". */
export type WordMap = Readonly<Record<string, VerseException>>;

export const QURAN_COM_WORDS: WordMap = (exceptionsData as { verses: Record<string, VerseException> }).verses;

/** mp3quran (API v4, am ganzen Text verglichen am 01.01.2027): nur 15:7, dort ist „law mā“ ein Wort. */
export const MP3QURAN_WORDS: WordMap = {
  '15:7': { ours: 8, source: 7, map: [[0, 1], [2, 2], [3, 3], [4, 4], [5, 5], [6, 6], [7, 7]] },
};

function key(surah: number, verse: number): string {
  return `${surah}:${verse}`;
}

/** Ausnahme-Eintrag eines Verses (für Tests/Werkzeuge). */
export function verseException(surah: number, verse: number): VerseException | undefined {
  return QURAN_COM_WORDS[key(surah, verse)];
}

/** Alle Verse mit Ausnahmen, z. B. "8:6". */
export function exceptionKeys(): string[] {
  return Object.keys(QURAN_COM_WORDS);
}

/** Wie viele Wörter die Quelle in diesem Vers zählt (bei uns: `ourWordCount`). */
export function sourceWordCount(surah: number, verse: number, ourWordCount: number, words: WordMap = QURAN_COM_WORDS): number {
  return words[key(surah, verse)]?.source ?? ourWordCount;
}

/**
 * Quell-Position (1-basiert) → Bereich unserer Wörter. `null`, wenn die Position nicht
 * existiert oder die Zuordnung für diesen Vers nicht sicher ist.
 *
 * `ourWordCount` = Anzahl unserer Wörter im Vers (aus `getRefWords`). Passt sie nicht zur
 * Ausnahmeliste (Text geändert?), wird nichts zugeordnet.
 */
export function sourceToOurRange(
  surah: number,
  verse: number,
  position: number,
  ourWordCount: number,
  words: WordMap = QURAN_COM_WORDS,
): WordRange | null {
  if (!Number.isInteger(position) || position < 1) return null;
  const ex = words[key(surah, verse)];
  if (!ex) {
    return position <= ourWordCount ? [position - 1, position - 1] : null;
  }
  if (ex.approx || ex.ours !== ourWordCount || position > ex.source) return null;
  if (!ex.map) return [position - 1, position - 1];
  const r = ex.map[position - 1];
  if (!r || r.length !== 2) return null;
  const [a, b] = r;
  if (a < 0 || b < a || b >= ourWordCount) return null;
  return [a, b];
}

/** Unser Wort → Quell-Position (1-basiert), z. B. für den Wort-Abschnitt einer Rezitation. */
export function ourToSourcePosition(
  surah: number,
  verse: number,
  wordIndex: number,
  ourWordCount: number,
): number | null {
  if (!Number.isInteger(wordIndex) || wordIndex < 0 || wordIndex >= ourWordCount) return null;
  const ex = QURAN_COM_WORDS[key(surah, verse)];
  if (!ex) return wordIndex + 1;
  if (ex.approx || ex.ours !== ourWordCount) return null;
  if (!ex.map) return wordIndex + 1;
  const idx = ex.map.findIndex((r) => r[0] <= wordIndex && wordIndex <= r[1]);
  return idx >= 0 ? idx + 1 : null;
}

// Buchstaben-Klasse wie in src/quran/index.ts (Token ohne Buchstaben = reines Koran-Zeichen).
const LETTER =
  /[A-Za-z0-9\u0621-\u063A\u0641-\u064A\u0660-\u0669\u066E\u066F\u0671-\u06D3\u06D5\u06EE-\u06FC\u06FF\u0750-\u077F\u08A0-\u08C9]/;

/** Anzahl unserer Wörter im Vers (wie `getRefWords`, ohne Objekte zu bauen). `0` = Vers gibt es nicht. */
export function ourWordCount(surah: number, verse: number): number {
  let verses: string[];
  try {
    verses = getVerses(surah);
  } catch {
    return 0;
  }
  const text = verses[verse - 1];
  if (text === undefined) return 0;
  let n = 0;
  for (const token of text.split(' ')) if (LETTER.test(token)) n++;
  return n;
}

/**
 * Nummer der Wort-Audio-Datei (audio.qurancdn.com/wbw/SSS_VVV_NNN.mp3) für unser Wort.
 *
 * Auf dem CDN liegen je Vers fortlaufend 001…N (N = Wortzahl bei quran.com), d. h.
 * Nummer = Quell-Position. Geprüft für alle 6236 Verse mit tools/audio/check-wbw-files.mjs.
 * Achtung: Die `audio_url` in der quran.com-API zählt Pausenzeichen mit und führt in vielen
 * Versen ins Leere (404) – deshalb wird sie nicht benutzt.
 * `null` = Wort gibt es nicht / Zuordnung unsicher.
 */
export function wordAudioNumber(surah: number, verse: number, wordIndex: number): number | null {
  const count = ourWordCount(surah, verse);
  if (count === 0) return null;
  return ourToSourcePosition(surah, verse, wordIndex, count);
}

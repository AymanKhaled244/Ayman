/** Adressen für die Aussprache einzelner Wörter (quran.com). Ganze Suren und Wortzeiten: `sources.ts`. */
import { wordAudioNumber } from './wordMap';

/** Wort-für-Wort-Audio (quran.com). */
export const WORD_AUDIO_BASE = 'https://audio.qurancdn.com/wbw';

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

function assertSurah(surah: number): void {
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) {
    throw new RangeError(`Sure ${surah} gibt es nicht (erlaubt: 1–114).`);
  }
}

/** Wort-Audio aus Datei-Nummer, z. B. 1, 1, 1 → …/wbw/001_001_001.mp3 */
export function wordAudioUrlFromNumber(surah: number, verse: number, fileNumber: number): string {
  assertSurah(surah);
  return `${WORD_AUDIO_BASE}/${pad3(surah)}_${pad3(verse)}_${pad3(fileNumber)}.mp3`;
}

/**
 * Wort-Audio für unser Wort (RefWord). `null`, wenn es keine Einzel-Aufnahme gibt
 * (dann z. B. den Abschnitt aus der Rezitation spielen oder einen Hinweis zeigen).
 */
export function wordAudioUrl(surah: number, verse: number, wordIndex: number): string | null {
  const n = wordAudioNumber(surah, verse, wordIndex);
  return n === null ? null : wordAudioUrlFromNumber(surah, verse, n);
}

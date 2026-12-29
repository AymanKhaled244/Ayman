/**
 * Lautschrift des ganzen Korans (Hafs), wie die beiden Aussprache-Modelle sie schreiben. Erzeugt mit
 * quran-transcript 0.13.0 (MIT, github.com/obadx/quran-transcript), siehe tools/model/ears/README.md.
 * Vor einem Versende wird angehalten (Waqf). Nur zum Prüfen, nie zum Anzeigen.
 */
import data from './data/phonemes.json';

export interface WordSounds {
  /** Laute des Wortes, lange Laute mehrfach (llaaah) */
  sounds: string;
  /** je Laut: zu welchem Buchstaben des Uthmani-Wortes er gehört (0 = erster) */
  letters: number[];
}

const FIRST = 97; // 'a' = Buchstabe 0

/** Laute je Wort eines Verses, gleiche Zählung wie `getRefWords`. */
export function getSounds(surah: number, verse: number): WordSounds[] {
  const text = (data as string[][])[surah - 1]?.[verse - 1];
  if (text === undefined) return [];
  return text.split('|').map((word) => {
    const [sounds, letters] = word.split(' ');
    return { sounds, letters: Array.from(letters, (c) => c.charCodeAt(0) - FIRST) };
  });
}

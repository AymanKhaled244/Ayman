/**
 * Stellen, an denen in Hafs zwei Aussprachen richtig sind. Dort wird der betroffene Laut nicht geprüft.
 */
import type { RefWord } from '@/types';

/** `at` = Buchstabe im Wort; 'letter' = ص oder س, 'vowel' = Fatha oder Damma */
export interface FreeSound {
  at: number;
  kind: 'letter' | 'vowel';
}

const LETTER = /[\u0621-\u063a\u0641-\u064a\u0671]/g;
/** Sad mit kleinem Sin (2:245, 7:69, 52:37); in 88:22 (bimusaytir) steht das Zeichen im Text nicht. */
const SAD_OR_SIN = /\u0635[\u064b-\u0652]*[\u06dc\u06e3]/;
const MUSAYTIR = /\u0635(?=\u064e\u064a\u0652\u0637\u0650\u0631)/;
/** daʿf oder duʿf, nur in 30:54 */
const DAF = /^\u0636\u064e\u0639\u0652\u0641/;

export function freeSound({ surah, verse, display }: Pick<RefWord, 'surah' | 'verse' | 'display'>): FreeSound | null {
  const sad = display.search(surah === 88 && verse === 22 ? MUSAYTIR : SAD_OR_SIN);
  if (sad >= 0) return { at: display.slice(0, sad).match(LETTER)?.length ?? 0, kind: 'letter' };
  if (surah === 30 && verse === 54 && DAF.test(display)) return { at: 0, kind: 'vowel' };
  return null;
}

import type { WordResult } from '@/types';

/**
 * Die einzelnen Buchstaben am Anfang mancher Suren (الٓمٓ, يسٓ, قٓ …) werden als Buchstabennamen gelesen
 * („Alif Lam Mim“). Die Modelle schreiben dort oft Bruchstücke der Basmala oder raten.
 * Kennzeichen: Es sind die einzigen 30 Wörter des Korans ganz ohne Vokalzeichen.
 */
export function isMuqattaat(display: string): boolean {
  return !/[\u064b-\u0650\u0652]/.test(display);
}

/** Muqatta'at sind nie „falsch“ oder „ausgelassen“, höchstens „nicht sicher erkannt“. */
export function softenMuqattaat(words: readonly WordResult[]): WordResult[] {
  return words.map((w) => {
    if ((w.status !== 'wrong' && w.status !== 'missing') || !isMuqattaat(w.display)) return w;
    const { heard: _heard, ...rest } = w;
    return { ...rest, status: 'unsure' };
  });
}

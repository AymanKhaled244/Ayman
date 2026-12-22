import type { WordResult } from '@/types';

/** Zählt für die Überschrift „x von y Wörtern richtig“. 'unsure' zählt nirgends mit. */
export function countWords(words: readonly WordResult[]): { recitedCount: number; correctCount: number } {
  return {
    recitedCount: words.filter((w) => w.status !== 'pending' && w.status !== 'unsure').length,
    correctCount: words.filter((w) => w.status === 'correct').length,
  };
}

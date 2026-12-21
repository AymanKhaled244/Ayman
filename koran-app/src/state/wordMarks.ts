import type { WordStatus } from '@/types';
import { wordKey } from './recitationSession';

/**
 * Wie ein einzelnes Wort gezeichnet wird.
 * - plain: normal (auch für 'pending')
 * - correct / wrong / missing: Ergebnis im Üben-Modus
 * - hidden: verdeckt (Auswendig)
 * - hiddenWrong: verdeckt, aber gerade falsch gesagt (blinkt kurz rot)
 */
export type WordMark = 'plain' | 'correct' | 'wrong' | 'missing' | 'hidden' | 'hiddenWrong';

function statusToMark(status: WordStatus | undefined): WordMark {
  switch (status) {
    case 'correct':
      return 'correct';
    case 'wrong':
      return 'wrong';
    case 'missing':
      return 'missing';
    default:
      return 'plain';
  }
}

/** Üben: Markierung je Wort aus dem Abgleich. `null` = Vers ohne Markierung. */
export function practiceMarks(statuses: readonly WordStatus[] | undefined, wordCount: number): WordMark[] | null {
  if (!statuses) return null;
  const marks: WordMark[] = new Array(wordCount);
  let any = false;
  for (let i = 0; i < wordCount; i++) {
    marks[i] = statusToMark(statuses[i]);
    if (marks[i] !== 'plain') any = true;
  }
  return any ? marks : null;
}

/** Auswendig: ab dem Startvers verdeckt, aufgedeckte Wörter normal. `null` = ganz sichtbar. */
export function memorizeMarks(
  verse: number,
  wordCount: number,
  startVerse: number,
  revealed: ReadonlySet<string>,
  flash: ReadonlySet<string>,
  /** Reine Pausenzeichen etc. – bleiben immer sichtbar. */
  alwaysVisible?: readonly boolean[],
): WordMark[] | null {
  if (verse < startVerse) return null;
  const marks: WordMark[] = new Array(wordCount);
  let anyHidden = false;
  for (let i = 0; i < wordCount; i++) {
    const key = wordKey(verse, i);
    if (alwaysVisible?.[i] || revealed.has(key)) {
      marks[i] = 'plain';
    } else {
      marks[i] = flash.has(key) ? 'hiddenWrong' : 'hidden';
      anyHidden = true;
    }
  }
  return anyHidden ? marks : null;
}

/** Vergleicht zwei Markierungslisten inhaltlich (für React.memo). */
export function sameMarks(a: readonly WordMark[] | null, b: readonly WordMark[] | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

import type { WordStatus } from '@/types';
import { wordKey } from './recitationSession';

/**
 * Wie ein einzelnes Wort gezeichnet wird.
 * - plain: normal (auch für 'pending')
 * - correct / wrong / vowel / missing / unsure: Ergebnis im Üben-Modus
 * - hidden: verdeckt (Auswendig)
 * - hiddenWrong / hiddenMissing: verdeckt, aber falsch gesagt oder mit dem ganzen Vers übersprungen
 */
export type WordMark = 'plain' | 'correct' | 'wrong' | 'vowel' | 'missing' | 'unsure' | 'hidden' | 'hiddenWrong' | 'hiddenMissing';

export const isHiddenMark = (mark: WordMark | undefined): mark is 'hidden' | 'hiddenWrong' | 'hiddenMissing' =>
  mark === 'hidden' || mark === 'hiddenWrong' || mark === 'hiddenMissing';

function statusToMark(status: WordStatus | undefined): WordMark {
  switch (status) {
    case 'correct':
    case 'wrong':
    case 'vowel':
    case 'missing':
    case 'unsure':
      return status;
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

/**
 * Auswendig: ab dem Startvers verdeckt, aufgedeckte Wörter normal. `notes`: was beim letzten Aufsagen nicht stimmte.
 * `null` = ganz sichtbar und ohne Markierung.
 */
export function memorizeMarks(
  verse: number,
  wordCount: number,
  startVerse: number,
  revealed: ReadonlySet<string>,
  notes: ReadonlyMap<string, WordStatus>,
): WordMark[] | null {
  if (verse < startVerse) return null;
  const marks: WordMark[] = new Array(wordCount);
  let any = false;
  for (let i = 0; i < wordCount; i++) {
    const key = wordKey(verse, i);
    const note = notes.get(key);
    if (revealed.has(key)) marks[i] = statusToMark(note);
    else marks[i] = note === 'wrong' ? 'hiddenWrong' : note === 'missing' ? 'hiddenMissing' : 'hidden';
    if (marks[i] !== 'plain') any = true;
  }
  return any ? marks : null;
}

/** Vergleicht zwei Markierungslisten inhaltlich (für React.memo). */
export function sameMarks(a: readonly WordMark[] | null, b: readonly WordMark[] | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

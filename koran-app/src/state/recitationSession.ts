/**
 * Reine Zustandsmaschine + Hilfsfunktionen für das Rezitieren (Üben & Auswendig).
 * Keine React-/Native-Abhängigkeiten – vollständig mit Jest testbar.
 */
import type { AlignmentResult, WordStatus } from '@/types';

// ---------------------------------------------------------------------------
// Zustandsmaschine: idle → starting → recording → transcribing → result|empty|error
// ---------------------------------------------------------------------------

export type SessionState =
  | { phase: 'idle' }
  | { phase: 'starting' }
  | { phase: 'recording'; live?: LiveView }
  | { phase: 'transcribing'; live?: LiveView }
  | { phase: 'result'; result: AlignmentResult; transcript: string; startVerse: number }
  | { phase: 'empty' }
  | { phase: 'permission' }
  | { phase: 'error'; message: string };

export type SessionPhase = SessionState['phase'];

/** Zwischenstand der Live-Rückmeldung während der Aufnahme. */
export interface LiveView {
  /** Anzeige: richtige Wörter, bestätigte Fehler, Rest neutral. */
  display: AlignmentResult;
  /** Startvers der Runde. */
  startVerse: number;
}

export type SessionAction =
  | { type: 'START' }
  | { type: 'RECORDING' }
  | { type: 'PERMISSION_DENIED' }
  | { type: 'STOP' }
  | { type: 'LIVE'; live: LiveView }
  | { type: 'RESULT'; result: AlignmentResult; transcript: string; startVerse: number }
  | { type: 'EMPTY' }
  | { type: 'FAIL'; message: string }
  | { type: 'RESET' };

export const INITIAL_SESSION: SessionState = { phase: 'idle' };

const RESTARTABLE: ReadonlySet<SessionPhase> = new Set(['idle', 'result', 'empty', 'error', 'permission']);

export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'START':
      return RESTARTABLE.has(state.phase) ? { phase: 'starting' } : state;
    case 'RECORDING':
      return state.phase === 'starting' ? { phase: 'recording' } : state;
    case 'PERMISSION_DENIED':
      return state.phase === 'starting' || state.phase === 'recording' ? { phase: 'permission' } : state;
    case 'STOP':
      if (state.phase === 'recording') return state.live ? { phase: 'transcribing', live: state.live } : { phase: 'transcribing' };
      return state.phase === 'starting' ? { phase: 'transcribing' } : state;
    case 'LIVE':
      return state.phase === 'recording' ? { phase: 'recording', live: action.live } : state;
    case 'RESULT':
      if (state.phase !== 'transcribing') return state;
      if (action.result.recitedCount === 0) return { phase: 'empty' };
      return {
        phase: 'result',
        result: action.result,
        transcript: action.transcript,
        startVerse: action.startVerse,
      };
    case 'EMPTY':
      return state.phase === 'transcribing' ? { phase: 'empty' } : state;
    case 'FAIL':
      return state.phase === 'starting' || state.phase === 'recording' || state.phase === 'transcribing'
        ? { phase: 'error', message: action.message }
        : state;
    case 'RESET':
      return state.phase === 'idle' ? state : INITIAL_SESSION;
    default:
      return state;
  }
}

/** Läuft gerade eine Aufnahme oder Auswertung? Dann keine Modus-/Verswechsel. */
export function isSessionBusy(state: SessionState): boolean {
  return state.phase === 'starting' || state.phase === 'recording' || state.phase === 'transcribing';
}

// ---------------------------------------------------------------------------
// Auswertung
// ---------------------------------------------------------------------------

export interface Mistake {
  /** 'vowel' = Vokal prüfen, 'verse' = ganzer Vers ausgelassen (`wordIndex` 0, `expected` = erstes Wort) */
  kind: 'wrong' | 'vowel' | 'missing' | 'verse';
  verse: number;
  wordIndex: number;
  expected: string;
  heard?: string;
}

export interface ResultSummaryData {
  correct: number;
  recited: number;
  mistakes: Mistake[];
  /** Nicht sicher erkannte Wörter: weder richtig noch falsch */
  unsure: { verse: number; wordIndex: number; expected: string }[];
}

/** Verse, von denen kein einziges Wort gesagt wurde, obwohl danach weiterrezitiert wurde. */
function omittedVerses(result: AlignmentResult): Set<number> {
  const said = new Set<number>();
  const missing = new Set<number>();
  for (const w of result.words) (w.status === 'missing' ? missing : said).add(w.verse);
  return new Set([...missing].filter((v) => !said.has(v)));
}

export function summarizeResult(result: AlignmentResult): ResultSummaryData {
  const mistakes: Mistake[] = [];
  const unsure: ResultSummaryData['unsure'] = [];
  const skipped = omittedVerses(result);
  for (const w of result.words) {
    if (w.status === 'unsure') unsure.push({ verse: w.verse, wordIndex: w.wordIndex, expected: w.display });
    if (skipped.has(w.verse)) {
      if (w.wordIndex === 0) mistakes.push({ kind: 'verse', verse: w.verse, wordIndex: 0, expected: w.display });
    } else if (w.status === 'wrong' || w.status === 'vowel' || w.status === 'missing') {
      mistakes.push({
        kind: w.status,
        verse: w.verse,
        wordIndex: w.wordIndex,
        expected: w.display,
        heard: w.status === 'missing' ? undefined : w.heard,
      });
    }
  }
  return { correct: result.correctCount, recited: result.recitedCount, mistakes, unsure };
}

/** Status je Vers, Index = wordIndex. Verse ohne Ergebnis fehlen in der Map. */
export function statusesByVerse(result: AlignmentResult): Map<number, WordStatus[]> {
  const map = new Map<number, WordStatus[]>();
  for (const w of result.words) {
    let list = map.get(w.verse);
    if (!list) {
      list = [];
      map.set(w.verse, list);
    }
    list[w.wordIndex] = w.status;
  }
  return map;
}

/**
 * Wo geht es weiter? Erster Vers mit Fehler (falsch/fehlt), sonst erster Vers mit
 * noch nicht erreichten Wörtern, sonst der Vers nach dem ausgewerteten Bereich.
 * `null`, wenn die Sure zu Ende ist.
 */
export function nextStartVerse(result: AlignmentResult, lastVerseOfSurah: number): number | null {
  let firstMistake: number | null = null;
  let firstPending: number | null = null;
  let maxVerse = 0;
  for (const w of result.words) {
    if (w.verse > maxVerse) maxVerse = w.verse;
    if ((w.status === 'wrong' || w.status === 'vowel' || w.status === 'missing') && (firstMistake === null || w.verse < firstMistake)) {
      firstMistake = w.verse;
    }
    if (w.status === 'pending' && (firstPending === null || w.verse < firstPending)) {
      firstPending = w.verse;
    }
  }
  if (firstMistake !== null) return firstMistake;
  if (firstPending !== null) return firstPending;
  if (maxVerse === 0) return null;
  return maxVerse < lastVerseOfSurah ? maxVerse + 1 : null;
}

/**
 * Bis zu welchem Vers wird abgeglichen? Ganze Verse ab `startVerse`, bis mindestens
 * 1,5 × so viele Soll-Wörter wie gehört (+30 Puffer) abgedeckt sind. Hält den Abgleich
 * bei langen Suren schnell, ohne den rezitierten Bereich abzuschneiden.
 * `verseWordCounts[0]` = Wortanzahl von Vers 1.
 */
export function pickVerseWindow(
  verseWordCounts: readonly number[],
  startVerse: number,
  hypothesisWordCount: number,
): number {
  const last = verseWordCounts.length;
  if (last === 0) return startVerse;
  const start = Math.min(Math.max(1, startVerse), last);
  const needed = Math.ceil(Math.max(0, hypothesisWordCount) * 1.5) + 30;
  let total = 0;
  for (let v = start; v <= last; v++) {
    total += verseWordCounts[v - 1] ?? 0;
    if (total >= needed) return v;
  }
  return last;
}

// ---------------------------------------------------------------------------
// Auswendig-Modus
// ---------------------------------------------------------------------------

export function wordKey(verse: number, wordIndex: number): string {
  return `${verse}:${wordIndex}`;
}

/** Arabische Buchstaben (ohne Tashkeel, Tatweel und Koran-Zeichen). */
const ARABIC_LETTER = /[\u0621-\u063A\u0641-\u064A\u066E\u066F\u0671-\u06D3\u06D5\u06EE\u06EF\u06FA-\u06FC\u06FF]/;

/**
 * Besteht das „Wort“ nur aus Zeichen ohne Buchstaben, z. B. ein einzelnes Pausenzeichen
 * „ۛ“ oder „۞“? Solche Tokens werden im Auswendig-Modus nie verdeckt und nicht als Tipp gezählt.
 */
export function isMarkOnly(word: string): boolean {
  return !ARABIC_LETTER.test(word);
}

/** Optional: welche Wörter übersprungen werden (z. B. reine Pausenzeichen). */
export type SkipWord = (verse: number, wordIndex: number) => boolean;

export interface MemorizeAttempt {
  /** Alle aufgedeckten Wörter nach diesem Versuch (alte + neue). */
  revealed: Set<string>;
  /** Verse, in denen in diesem Versuch jedes Wort richtig war. */
  completedVerses: number[];
  /** Falsch gesagte Wörter, die verdeckt bleiben (kurz rot aufblinken). */
  wrongKeys: string[];
  /** Anzahl neu aufgedeckter Wörter. */
  newlyRevealed: number;
}

export function applyMemorizeAttempt(revealed: ReadonlySet<string>, result: AlignmentResult): MemorizeAttempt {
  const next = new Set(revealed);
  const wrongKeys: string[] = [];
  const verseAllCorrect = new Map<number, boolean>();
  let newlyRevealed = 0;

  for (const w of result.words) {
    const key = wordKey(w.verse, w.wordIndex);
    const prev = verseAllCorrect.get(w.verse);
    verseAllCorrect.set(w.verse, (prev ?? true) && w.status === 'correct');
    if (w.status === 'correct') {
      if (!next.has(key)) {
        next.add(key);
        newlyRevealed++;
      }
    } else if (w.status === 'wrong' && !next.has(key)) {
      wrongKeys.push(key);
    }
  }

  const completedVerses: number[] = [];
  for (const [verse, ok] of verseAllCorrect) {
    if (ok) completedVerses.push(verse);
  }
  completedVerses.sort((a, b) => a - b);
  return { revealed: next, completedVerses, wrongKeys, newlyRevealed };
}

/** Deckt einen ganzen Vers auf. */
export function revealVerse(revealed: ReadonlySet<string>, verse: number, wordCount: number): Set<string> {
  const next = new Set(revealed);
  for (let i = 0; i < wordCount; i++) next.add(wordKey(verse, i));
  return next;
}

/** Verdeckt einen ganzen Vers wieder. */
export function hideVerse(revealed: ReadonlySet<string>, verse: number, wordCount: number): Set<string> {
  const next = new Set(revealed);
  for (let i = 0; i < wordCount; i++) next.delete(wordKey(verse, i));
  return next;
}

/** Nächstes verdecktes Wort ab `startVerse` (für den „Tipp“-Knopf), sonst `null`. */
export function nextHiddenWord(
  verseWordCounts: readonly number[],
  startVerse: number,
  revealed: ReadonlySet<string>,
  skip?: SkipWord,
): { verse: number; wordIndex: number } | null {
  for (let v = Math.max(1, startVerse); v <= verseWordCounts.length; v++) {
    const count = verseWordCounts[v - 1] ?? 0;
    for (let i = 0; i < count; i++) {
      if (skip?.(v, i)) continue;
      if (!revealed.has(wordKey(v, i))) return { verse: v, wordIndex: i };
    }
  }
  return null;
}

/** Ist jedes Wort dieses Verses aufgedeckt? */
export function isVerseRevealed(
  revealed: ReadonlySet<string>,
  verse: number,
  wordCount: number,
  skip?: SkipWord,
): boolean {
  for (let i = 0; i < wordCount; i++) {
    if (skip?.(verse, i)) continue;
    if (!revealed.has(wordKey(verse, i))) return false;
  }
  return true;
}

/** Erster Vers ab `startVerse`, der noch nicht ganz aufgedeckt ist, sonst `null`. */
export function firstHiddenVerse(
  verseWordCounts: readonly number[],
  startVerse: number,
  revealed: ReadonlySet<string>,
  skip?: SkipWord,
): number | null {
  const next = nextHiddenWord(verseWordCounts, startVerse, revealed, skip);
  return next ? next.verse : null;
}

/**
 * Reine Zustandsmaschine + Hilfsfunktionen für das Rezitieren (Üben & Auswendig).
 * Keine React-/Native-Abhängigkeiten – vollständig mit Jest testbar.
 */
import type { AlignmentResult, TimeSpan, WordStatus } from '@/types';

import { STUCK_TRIES } from '@/recitation/tries';

import { clipFor } from './ownClips';

// ---------------------------------------------------------------------------
// Zustandsmaschine: idle → starting → recording → transcribing → result|empty|error
// ---------------------------------------------------------------------------

/** Warum es kein Ergebnis gibt: zu kurz, zu leise oder kein Wort passte zum Text. */
export type EmptyReason = 'short' | 'quiet' | 'noMatch';

export type SessionState =
  | { phase: 'idle' }
  | { phase: 'starting' }
  | { phase: 'recording'; live?: LiveView }
  | { phase: 'transcribing'; live?: LiveView }
  | { phase: 'result'; result: AlignmentResult; startVerse: number }
  | { phase: 'empty'; reason: EmptyReason }
  | { phase: 'permission' }
  /** `canRetry`: Die Aufnahme ist noch da und lässt sich nochmal auswerten. */
  | { phase: 'error'; message: string; canRetry?: boolean };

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
  | { type: 'RESULT'; result: AlignmentResult; startVerse: number }
  | { type: 'EMPTY'; reason: EmptyReason }
  | { type: 'FAIL'; message: string; canRetry?: boolean }
  | { type: 'RETRY' }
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
      if (action.result.recitedCount === 0) return { phase: 'empty', reason: 'noMatch' };
      return { phase: 'result', result: action.result, startVerse: action.startVerse };
    case 'EMPTY':
      return state.phase === 'transcribing' ? { phase: 'empty', reason: action.reason } : state;
    case 'FAIL':
      return state.phase === 'starting' || state.phase === 'recording' || state.phase === 'transcribing'
        ? { phase: 'error', message: action.message, ...(action.canRetry ? { canRetry: true } : null) }
        : state;
    case 'RETRY':
      return state.phase === 'error' && state.canRetry ? { phase: 'transcribing' } : state;
    case 'RESET':
      return state.phase === 'idle' ? state : INITIAL_SESSION;
    default:
      return state;
  }
}

/** Was die App sagt, wenn es kein Ergebnis gibt (auch auf der Testseite). */
export function emptyMessage(reason: EmptyReason, startVerse: number): { title: string; text: string } {
  switch (reason) {
    case 'noMatch':
      return {
        title: `Das passte nicht zu Vers ${startVerse}`,
        text: 'Hast du woanders angefangen? Tippe den Vers an, mit dem du beginnst.',
      };
    case 'short':
      return { title: 'Das war sehr kurz', text: 'Tippe auf das Mikrofon und rezitiere mindestens ein paar Wörter.' };
    case 'quiet':
      return { title: 'Ich konnte dich kaum hören', text: 'Sprich etwas lauter und näher am Handy.' };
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
  /** 'vowel' = Aussprache prüfen, 'stuck' = zweimal nicht weitergekommen, 'verse' = ganzer Vers ausgelassen (`wordIndex` 0, `expected` = erstes Wort) */
  kind: 'wrong' | 'vowel' | 'missing' | 'stuck' | 'verse';
  verse: number;
  wordIndex: number;
  expected: string;
  heard?: string;
  /** Danach richtig gesagt */
  slip?: boolean;
  /** Diese Stelle in der eigenen Aufnahme, mit etwas Umgebung */
  clip?: TimeSpan;
}

export interface ResultSummaryData {
  correct: number;
  recited: number;
  mistakes: Mistake[];
  /** Nicht sicher erkannte Wörter: weder richtig noch falsch */
  unsure: Omit<Mistake, 'kind' | 'heard'>[];
  /** Lücken mitten im Rezitierten: nicht gehört, deshalb unmarkiert */
  unheard: number;
}

/** Verse, von denen kein einziges Wort gesagt wurde, obwohl danach weiterrezitiert wurde. */
function omittedVerses(result: AlignmentResult): Set<number> {
  const said = new Set<number>();
  const missing = new Set<number>();
  for (const w of result.words) (w.status === 'missing' ? missing : said).add(w.verse);
  return new Set([...missing].filter((v) => !said.has(v)));
}

/** Hinweis während der Aufnahme zum zuletzt ausgelassenen Vers; verschwindet, sobald er nachgeholt ist. */
export function omittedHint(live: LiveView | undefined): string | null {
  const omitted = live ? [...omittedVerses(live.display)] : [];
  return omitted.length > 0 ? `Vers ${Math.max(...omitted)} ausgelassen` : null;
}

export function summarizeResult(result: AlignmentResult): ResultSummaryData {
  const mistakes: Mistake[] = [];
  const unsure: ResultSummaryData['unsure'] = [];
  const skipped = omittedVerses(result);
  result.words.forEach((w, i) => {
    const marked = w.status !== 'correct' && w.status !== 'pending';
    const found = marked ? clipFor(result.times, i) : null;
    const clip = found ? { clip: found } : null;
    if (w.status === 'unsure') unsure.push({ verse: w.verse, wordIndex: w.wordIndex, expected: w.display, ...clip });
    if (skipped.has(w.verse)) {
      if (w.wordIndex === 0) mistakes.push({ kind: 'verse', verse: w.verse, wordIndex: 0, expected: w.display, ...clip });
    } else if (w.status === 'wrong' || w.status === 'vowel' || w.status === 'missing') {
      mistakes.push({
        kind: w.status === 'wrong' && (w.tries ?? 0) >= STUCK_TRIES ? 'stuck' : w.status,
        verse: w.verse,
        wordIndex: w.wordIndex,
        expected: w.display,
        heard: w.status === 'missing' ? undefined : w.heard,
        ...(w.slip ? { slip: true } : null),
        ...clip,
      });
    }
  });
  const heardUntil = result.words.reduce((last, w, i) => (w.status === 'pending' ? last : i), 0);
  const unheard = result.words.slice(0, heardUntil).filter((w) => w.status === 'pending').length;
  return { correct: result.correctCount, recited: result.recitedCount, mistakes, unsure, unheard };
}

/** Überschrift zum Ergebnis (App und Testseite). „Alle richtig“ nur, wenn wirklich jedes Wort gehört wurde. */
export function headline(s: ResultSummaryData): { title: string; note: string } {
  if (s.correct === s.recited) {
    if (s.unsure.length + s.unheard === 0) return { title: `Alle ${s.recited} Wörter richtig`, note: 'Mashallah – weiter so.' };
    return { title: `${s.correct} ${s.correct === 1 ? 'Wort' : 'Wörter'} richtig`, note: 'Den Rest habe ich nicht sicher gehört.' };
  }
  return {
    title: `${s.correct} von ${s.recited} Wörtern richtig`,
    note:
      s.correct / Math.max(1, s.recited) >= 0.8
        ? 'Fast geschafft. Schau dir die markierten Wörter an.'
        : 'Lies die markierten Stellen in Ruhe nach und versuch es nochmal.',
  };
}

export function unheardText(count: number): string {
  return count === 1
    ? '1 Wort habe ich nicht sicher gehört. Es bleibt unmarkiert.'
    : `${count} Wörter habe ich nicht sicher gehört. Sie bleiben unmarkiert.`;
}

/** Steht unter jedem Ergebnis: Die App darf nicht sicherer klingen, als sie ist. */
export const RESULT_CAVEAT = 'Kann sich irren. Prüft Tadschwid und die genaue Länge der Dehnung nicht.';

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
 * `null`, wenn die Sure zu Ende ist. `after`: Verse bis hier nicht mehr beachten („trotzdem weiter“).
 */
export function nextStartVerse(result: AlignmentResult, lastVerseOfSurah: number, after = 0): number | null {
  let firstMistake: number | null = null;
  let firstPending: number | null = null;
  let maxVerse = after;
  for (const w of result.words) {
    if (w.verse <= after) continue;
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

// ---------------------------------------------------------------------------
// Auswendig-Modus
// ---------------------------------------------------------------------------

export function wordKey(verse: number, wordIndex: number): string {
  return `${verse}:${wordIndex}`;
}

export interface MemorizeAttempt {
  /** Alle aufgedeckten Wörter nach diesem Versuch (alte + neue). */
  revealed: Set<string>;
  /** Verse, in denen in diesem Versuch jedes Wort richtig war. */
  completedVerses: number[];
  /** Was nicht stimmte oder nicht sicher zu hören war, je Wort: bleibt als Markierung stehen. */
  notes: Map<string, WordStatus>;
  /** Anzahl neu aufgedeckter Wörter. */
  newlyRevealed: number;
}

/**
 * Deckt alles auf, woran man schon vorbei ist: Gesagtes ohne Markierung, Fehler farbig. Ein Strich ohne Erklärung sähe aus, als hätte
 * die App das Wort überhört. Nur ein ganz übersprungener Vers bleibt verdeckt, den kann man noch aufsagen.
 */
export function applyMemorizeAttempt(revealed: ReadonlySet<string>, result: AlignmentResult): MemorizeAttempt {
  const next = new Set(revealed);
  const notes = new Map<string, WordStatus>();
  const verses = new Map<number, { correct: number; known: number; words: number }>();
  const skipped = omittedVerses(result);
  const until = result.words.findLastIndex((w) => w.status !== 'pending');
  let newlyRevealed = 0;

  result.words.forEach((w, i) => {
    const key = wordKey(w.verse, w.wordIndex);
    const verse = verses.get(w.verse) ?? { correct: 0, known: 0, words: 0 };
    verses.set(w.verse, verse);
    verse.words++;
    if (w.status === 'correct') verse.correct++;
    if (i > until) return;
    // Überhört mitten im Rezitierten: weder richtig noch falsch.
    const status = w.status === 'pending' ? 'unsure' : w.status;
    if (status === 'correct' || status === 'vowel' || status === 'unsure') verse.known++;
    if (status !== 'correct') notes.set(key, status);
    if (skipped.has(w.verse) || next.has(key)) return;
    next.add(key);
    newlyRevealed++;
  });

  // Auswendig heißt: Die Wörter saßen. Ein unsicherer Vokal ändert daran nichts, zu viel Ungehörtes schon.
  const completedVerses = [...verses].filter(([, v]) => v.known === v.words && v.correct * 2 > v.words).map(([verse]) => verse);
  completedVerses.sort((x, y) => x - y);
  return { revealed: next, completedVerses, notes, newlyRevealed };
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
): { verse: number; wordIndex: number } | null {
  for (let v = Math.max(1, startVerse); v <= verseWordCounts.length; v++) {
    const count = verseWordCounts[v - 1] ?? 0;
    for (let i = 0; i < count; i++) {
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
): boolean {
  for (let i = 0; i < wordCount; i++) {
    if (!revealed.has(wordKey(verse, i))) return false;
  }
  return true;
}

/** Erster Vers ab `startVerse`, der noch nicht ganz aufgedeckt ist, sonst `null`. */
export function firstHiddenVerse(
  verseWordCounts: readonly number[],
  startVerse: number,
  revealed: ReadonlySet<string>,
): number | null {
  const next = nextHiddenWord(verseWordCounts, startVerse, revealed);
  return next ? next.verse : null;
}

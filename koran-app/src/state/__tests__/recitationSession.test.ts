/// <reference types="jest" />
import type { AlignmentResult, WordResult, WordStatus } from '@/types';
import {
  INITIAL_SESSION,
  applyMemorizeAttempt,
  firstHiddenVerse,
  headline,
  hideVerse,
  isSessionBusy,
  isVerseRevealed,
  nextHiddenWord,
  omittedHint,
  emptyMessage,
  nextStartVerse,
  revealVerse,
  sessionReducer,
  statusesByVerse,
  summarizeResult,
  wordKey,
  type SessionAction,
  type SessionState,
} from '../recitationSession';

/** Baut ein Ergebnis aus [vers, status, heard?]-Tupeln; wordIndex zählt je Vers hoch. */
function makeResult(spec: [number, WordStatus, string?][]): AlignmentResult {
  const perVerse = new Map<number, number>();
  const words: WordResult[] = spec.map(([verse, status, heard]) => {
    const wordIndex = perVerse.get(verse) ?? 0;
    perVerse.set(verse, wordIndex + 1);
    return { surah: 1, verse, wordIndex, display: `w${verse}.${wordIndex}`, status, heard };
  });
  const recitedCount = words.filter((w) => w.status !== 'pending').length;
  const correctCount = words.filter((w) => w.status === 'correct').length;
  return { words, extraWords: [], recitedCount, correctCount };
}

const run = (actions: SessionAction[], from: SessionState = INITIAL_SESSION) =>
  actions.reduce(sessionReducer, from);

describe('sessionReducer', () => {
  const good = makeResult([
    [1, 'correct'],
    [1, 'wrong', 'x'],
  ]);

  it('walks the happy path idle → starting → recording → transcribing → result', () => {
    let s = run([{ type: 'START' }]);
    expect(s.phase).toBe('starting');
    expect(isSessionBusy(s)).toBe(true);
    s = run([{ type: 'RECORDING' }], s);
    expect(s.phase).toBe('recording');
    s = run([{ type: 'STOP' }], s);
    expect(s.phase).toBe('transcribing');
    s = run([{ type: 'RESULT', result: good, startVerse: 1 }], s);
    expect(s).toEqual({ phase: 'result', result: good, startVerse: 1 });
    expect(isSessionBusy(s)).toBe(false);
  });

  it('treats a result without any recited word as "nothing understood"', () => {
    const empty = makeResult([[1, 'pending']]);
    const s = run([
      { type: 'START' },
      { type: 'RECORDING' },
      { type: 'STOP' },
      { type: 'RESULT', result: empty, startVerse: 1 },
    ]);
    expect(s.phase).toBe('empty');
  });

  it('handles empty results, errors and permission denial', () => {
    expect(run([{ type: 'START' }, { type: 'RECORDING' }, { type: 'STOP' }, { type: 'EMPTY', reason: 'quiet' }])).toEqual({
      phase: 'empty',
      reason: 'quiet',
    });
    expect(run([{ type: 'START' }, { type: 'FAIL', message: 'kaputt' }])).toEqual({ phase: 'error', message: 'kaputt' });
    expect(run([{ type: 'START' }, { type: 'PERMISSION_DENIED' }]).phase).toBe('permission');
  });

  it('ignores actions that do not fit the current phase', () => {
    expect(run([{ type: 'STOP' }])).toBe(INITIAL_SESSION);
    expect(run([{ type: 'RECORDING' }])).toBe(INITIAL_SESSION);
    expect(run([{ type: 'RESULT', result: good, startVerse: 1 }])).toBe(INITIAL_SESSION);
    const recording = run([{ type: 'START' }, { type: 'RECORDING' }]);
    expect(sessionReducer(recording, { type: 'START' })).toBe(recording);
    const transcribing = run([{ type: 'STOP' }], recording);
    expect(sessionReducer(transcribing, { type: 'EMPTY', reason: 'short' }).phase).toBe('empty');
    // A late result after a reset must not resurrect the session.
    const reset = sessionReducer(transcribing, { type: 'RESET' });
    expect(sessionReducer(reset, { type: 'RESULT', result: good, startVerse: 1 })).toBe(reset);
  });

  it('allows starting again from result, empty, error and permission', () => {
    for (const from of [
      { phase: 'result', result: good, startVerse: 1 } as SessionState,
      { phase: 'empty' } as SessionState,
      { phase: 'error', message: 'x' } as SessionState,
      { phase: 'permission' } as SessionState,
    ]) {
      expect(sessionReducer(from, { type: 'START' }).phase).toBe('starting');
    }
  });

  it('can stop while still starting (very short tap)', () => {
    expect(run([{ type: 'START' }, { type: 'STOP' }]).phase).toBe('transcribing');
  });
});

describe('sessionReducer – live view', () => {
  const live = { display: makeResult([[1, 'correct']]), startVerse: 1 };

  it('accepts LIVE only while recording and keeps it into transcribing', () => {
    expect(run([{ type: 'LIVE', live }])).toEqual(INITIAL_SESSION);
    expect(run([{ type: 'START' }, { type: 'LIVE', live }]).phase).toBe('starting');
    let s = run([{ type: 'START' }, { type: 'RECORDING' }, { type: 'LIVE', live }]);
    expect(s).toEqual({ phase: 'recording', live });
    s = run([{ type: 'STOP' }], s);
    expect(s).toEqual({ phase: 'transcribing', live });
    // Späte Live-Zwischenstände nach dem Stopp werden ignoriert.
    expect(run([{ type: 'LIVE', live: { ...live, startVerse: 2 } }], s)).toBe(s);
  });

  it('drops the live view on result, reset and errors', () => {
    const s = run([{ type: 'START' }, { type: 'RECORDING' }, { type: 'LIVE', live }, { type: 'STOP' }]);
    const result = makeResult([[1, 'correct']]);
    expect(run([{ type: 'RESULT', result, startVerse: 1 }], s)).toEqual({
      phase: 'result',
      result,
     
      startVerse: 1,
    });
    expect(run([{ type: 'RESET' }], s)).toEqual(INITIAL_SESSION);
    expect(run([{ type: 'FAIL', message: 'x' }], s)).toEqual({ phase: 'error', message: 'x' });
  });
});

describe('summarizeResult / statusesByVerse', () => {
  const r = makeResult([
    [1, 'correct'],
    [1, 'wrong', 'قال'],
    [2, 'missing'],
    [2, 'correct'],
    [3, 'pending'],
  ]);

  it('lists mistakes with what was heard', () => {
    const sum = summarizeResult(r);
    expect(sum.correct).toBe(2);
    expect(sum.recited).toBe(4);
    expect(sum.mistakes).toEqual([
      { kind: 'wrong', verse: 1, wordIndex: 1, expected: 'w1.1', heard: 'قال' },
      { kind: 'missing', verse: 2, wordIndex: 0, expected: 'w2.0', heard: undefined },
    ]);
  });

  it('groups statuses per verse by word index', () => {
    const map = statusesByVerse(r);
    expect(map.get(1)).toEqual(['correct', 'wrong']);
    expect(map.get(2)).toEqual(['missing', 'correct']);
    expect(map.get(3)).toEqual(['pending']);
    expect(map.has(4)).toBe(false);
  });
});

describe('headline', () => {
  const summary = (spec: [number, WordStatus][]) => summarizeResult(makeResult(spec));

  it('says "Alle richtig" only when every word was heard', () => {
    expect(headline(summary([[1, 'correct'], [1, 'correct'], [2, 'pending']])).title).toBe('Alle 2 Wörter richtig');
    const gap = summary([[1, 'correct'], [1, 'pending'], [1, 'correct']]);
    expect(gap.unheard).toBe(1);
    expect(headline(gap).title).toBe('2 Wörter richtig');
  });

  it('counts mistakes', () => {
    expect(headline(summary([[1, 'correct'], [1, 'wrong']])).title).toBe('1 von 2 Wörtern richtig');
  });
});

describe('emptyMessage', () => {
  it('names the real reason', () => {
    expect(emptyMessage('noMatch', 12).title).toContain('Vers 12');
    expect(emptyMessage('short', 1).title).toContain('kurz');
    expect(emptyMessage('quiet', 1).title).toContain('hören');
  });
});

describe('nextStartVerse', () => {
  it('prefers the first verse with a mistake', () => {
    const r = makeResult([
      [3, 'correct'],
      [4, 'correct'],
      [4, 'missing'],
      [5, 'wrong'],
      [6, 'pending'],
    ]);
    expect(nextStartVerse(r, 10)).toBe(4);
  });

  it('otherwise continues at the first verse with pending words', () => {
    const r = makeResult([
      [3, 'correct'],
      [4, 'correct'],
      [4, 'pending'],
      [5, 'pending'],
    ]);
    expect(nextStartVerse(r, 10)).toBe(4);
  });

  it('continues after the window when everything was right', () => {
    const r = makeResult([
      [3, 'correct'],
      [4, 'correct'],
    ]);
    expect(nextStartVerse(r, 10)).toBe(5);
    expect(nextStartVerse(r, 4)).toBeNull();
  });

  it('returns null for an empty result', () => {
    expect(nextStartVerse(makeResult([]), 7)).toBeNull();
  });

  it('skips the start verse when continuing anyway', () => {
    const r = makeResult([
      [3, 'wrong'],
      [4, 'correct'],
      [5, 'missing'],
    ]);
    expect(nextStartVerse(r, 10, 3)).toBe(5);
    expect(nextStartVerse(makeResult([[3, 'wrong']]), 10, 3)).toBe(4);
    expect(nextStartVerse(makeResult([[10, 'wrong']]), 10, 10)).toBeNull();
  });
});

describe('memorize helpers', () => {
  const counts = [2, 3, 1];

  it('reveals everything that was recited and notes what was not right', () => {
    const r = makeResult([
      [1, 'correct'],
      [1, 'correct'],
      [2, 'correct'],
      [2, 'wrong', 'x'],
      [2, 'missing'],
      [3, 'pending'],
    ]);
    const a = applyMemorizeAttempt(new Set(), r);
    expect([...a.revealed].sort()).toEqual(['1:0', '1:1', '2:0', '2:1', '2:2']);
    expect(a.completedVerses).toEqual([1]);
    expect([...a.notes]).toEqual([['2:1', 'wrong'], ['2:2', 'missing']]);
    expect(a.newlyRevealed).toBe(5);
  });

  it('does not leave a gap for words that were said but not heard for sure', () => {
    const r = makeResult([[1, 'correct'], [1, 'vowel'], [1, 'correct'], [2, 'unsure'], [2, 'pending'], [2, 'correct'], [2, 'correct'], [2, 'correct'], [3, 'pending']]);
    const a = applyMemorizeAttempt(new Set(), r);
    expect(a.revealed.has('3:0')).toBe(false);
    expect(a.revealed.size).toBe(8);
    expect([...a.notes]).toEqual([['1:1', 'vowel'], ['2:0', 'unsure'], ['2:1', 'unsure']]);
    expect(a.completedVerses).toEqual([1, 2]);
  });

  it('keeps a skipped verse hidden, so it can still be recited', () => {
    const a = applyMemorizeAttempt(new Set(), makeResult([[1, 'correct'], [2, 'missing'], [2, 'missing'], [3, 'correct']]));
    expect([...a.revealed]).toEqual(['1:0', '3:0']);
    expect([...a.notes.keys()]).toEqual(['2:0', '2:1']);
  });

  it('accumulates over attempts', () => {
    const first = applyMemorizeAttempt(new Set(), makeResult([[1, 'correct'], [1, 'wrong']]));
    const second = applyMemorizeAttempt(first.revealed, makeResult([[1, 'wrong'], [1, 'correct']]));
    expect([...second.revealed].sort()).toEqual(['1:0', '1:1']);
    expect(second.newlyRevealed).toBe(0);
    // Not completed: no single attempt had every word right.
    expect(second.completedVerses).toEqual([]);
  });

  it('finds the next hidden word for a hint', () => {
    let revealed = new Set<string>([wordKey(1, 0)]);
    expect(nextHiddenWord(counts, 1, revealed)).toEqual({ verse: 1, wordIndex: 1 });
    revealed = revealVerse(revealed, 1, 2);
    expect(nextHiddenWord(counts, 1, revealed)).toEqual({ verse: 2, wordIndex: 0 });
    expect(nextHiddenWord(counts, 3, revealed)).toEqual({ verse: 3, wordIndex: 0 });
    revealed = revealVerse(revealVerse(revealed, 2, 3), 3, 1);
    expect(nextHiddenWord(counts, 1, revealed)).toBeNull();
    expect(firstHiddenVerse(counts, 1, revealed)).toBeNull();
  });

  it('reveals and hides whole verses', () => {
    let revealed = revealVerse(new Set(), 2, 3);
    expect(isVerseRevealed(revealed, 2, 3)).toBe(true);
    expect(firstHiddenVerse(counts, 1, revealed)).toBe(1);
    expect(firstHiddenVerse(counts, 2, revealed)).toBe(3);
    revealed = hideVerse(revealed, 2, 3);
    expect(isVerseRevealed(revealed, 2, 3)).toBe(false);
    expect(revealed.size).toBe(0);
  });
});

describe('omittedHint', () => {
  const live = (...verses: [number, WordStatus][]) => ({
    startVerse: 1,
    display: {
      words: verses.map(([verse, status]) => ({ surah: 1, verse, wordIndex: 0, display: 'w', status })),
      extraWords: [],
      recitedCount: 0,
      correctCount: 0,
    },
  });

  it('nennt den zuletzt ausgelassenen Vers, bis er nachgeholt ist', () => {
    expect(omittedHint(undefined)).toBeNull();
    expect(omittedHint(live([1, 'correct'], [2, 'missing'], [3, 'correct']))).toBe('Vers 2 ausgelassen');
    expect(omittedHint(live([1, 'correct'], [2, 'correct'], [3, 'correct']))).toBeNull();
    expect(omittedHint(live([1, 'correct'], [2, 'missing'], [2, 'correct'], [3, 'correct']))).toBeNull();
  });
});

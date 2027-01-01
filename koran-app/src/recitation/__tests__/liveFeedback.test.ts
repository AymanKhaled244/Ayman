/// <reference types="jest" />
import type { AlignmentResult, WordResult, WordStatus } from '@/types';

import {
  INITIAL_LIVE_FEEDBACK,
  uncompletedCleanVerses,
  uncuedMistakes,
  updateLiveFeedback,
  type LiveFeedbackState,
  type LiveFeedbackUpdate,
} from '../liveFeedback';

/** Ergebnis aus [vers, status]-Paaren; wordIndex zählt je Vers hoch. */
function result(spec: [number, WordStatus][]): AlignmentResult {
  const perVerse = new Map<number, number>();
  const words: WordResult[] = spec.map(([verse, status]) => {
    const wordIndex = perVerse.get(verse) ?? 0;
    perVerse.set(verse, wordIndex + 1);
    const w: WordResult = { surah: 1, verse, wordIndex, display: `w${verse}.${wordIndex}`, status };
    if (status === 'wrong') w.heard = 'x';
    return w;
  });
  return {
    words,
    extraWords: [],
    recitedCount: words.filter((w) => w.status !== 'pending').length,
    correctCount: words.filter((w) => w.status === 'correct').length,
  };
}

/** Wendet mehrere Zwischenstände nacheinander an und sammelt alle Rückmeldungen. */
function run(steps: AlignmentResult[]): { updates: LiveFeedbackUpdate[]; state: LiveFeedbackState } {
  let state = INITIAL_LIVE_FEEDBACK;
  const updates: LiveFeedbackUpdate[] = [];
  for (const r of steps) {
    const u = updateLiveFeedback(state, r, state.at + 2500);
    state = u.state;
    updates.push(u);
  }
  return { updates, state };
}

const shownStatus = (u: LiveFeedbackUpdate) => u.display.words.map((w) => w.status);

describe('viele Zwischenstände pro Sekunde', () => {
  it('bestätigt einen Fehler nach Zeit, nicht nach der Zahl der Zwischenstände', () => {
    const r = result([[1, 'correct'], [1, 'wrong'], [1, 'correct'], [1, 'correct']]);
    let state = INITIAL_LIVE_FEEDBACK;
    const red: number[] = [];
    for (let at = 1000; at <= 4000; at += 300) {
      const u = updateLiveFeedback(state, r, at);
      state = u.state;
      if (shownStatus(u)[1] === 'wrong') red.push(at);
    }
    expect(red[0]).toBe(3700);
  });
});

describe('updateLiveFeedback – keine vorschnellen Fehler', () => {
  it('the word just spoken (last word, wrong) is never flagged', () => {
    const { updates } = run([
      result([[1, 'correct'], [1, 'correct'], [1, 'wrong']]),
      result([[1, 'correct'], [1, 'correct'], [1, 'wrong']]),
      result([[1, 'correct'], [1, 'correct'], [1, 'wrong']]),
    ]);
    for (const u of updates) {
      expect(u.newMistakes).toEqual([]);
      expect(shownStatus(u)[2]).toBe('pending');
    }
  });

  it('one correct word after the error is not enough', () => {
    const { updates } = run([
      result([[1, 'correct'], [1, 'wrong'], [1, 'correct']]),
      result([[1, 'correct'], [1, 'wrong'], [1, 'correct']]),
    ]);
    expect(updates.every((u) => u.newMistakes.length === 0)).toBe(true);
    expect(shownStatus(updates[1])[1]).toBe('pending');
  });

  it('two correct words after it, but seen only once → not yet', () => {
    const { updates } = run([result([[1, 'correct'], [1, 'wrong'], [1, 'correct'], [1, 'correct']])]);
    expect(updates[0].newMistakes).toEqual([]);
    expect(shownStatus(updates[0])).toEqual(['correct', 'pending', 'correct', 'correct']);
  });

  it('confirmed in the second consecutive update with two correct words after it', () => {
    const { updates } = run([
      result([[1, 'correct'], [1, 'wrong'], [1, 'correct'], [1, 'pending']]),
      result([[1, 'correct'], [1, 'wrong'], [1, 'correct'], [1, 'correct']]),
    ]);
    expect(updates[0].newMistakes).toEqual([]);
    expect(updates[1].newMistakes).toEqual([{ key: '1:1', verse: 1, wordIndex: 1, kind: 'wrong' }]);
    expect(shownStatus(updates[1])[1]).toBe('wrong');
    expect(updates[1].display.words[1].heard).toBe('x');
  });

  it('four correct words after it confirm immediately (one update)', () => {
    const { updates } = run([
      result([[1, 'missing'], [1, 'correct'], [1, 'correct'], [2, 'correct'], [2, 'correct']]),
    ]);
    expect(updates[0].newMistakes.map((m) => [m.key, m.kind])).toEqual([['1:0', 'missing']]);
  });

  it('a whole skipped verse is reported at once, a few missing words of a verse are not', () => {
    const next: [number, WordStatus][] = [[3, 'correct'], [3, 'correct']];
    const whole = run([result([[1, 'correct'], [2, 'missing'], [2, 'missing'], ...next])]);
    expect(whole.updates[0].newMistakes.map((m) => m.key)).toEqual(['2:0', '2:1']);
    const part = run([result([[1, 'correct'], [2, 'correct'], [2, 'missing'], ...next])]);
    expect(part.updates[0].newMistakes).toEqual([]);
  });

  it('a flicker (error in one update, correct in the next) never cues', () => {
    const { updates } = run([
      result([[1, 'correct'], [1, 'wrong'], [1, 'correct'], [1, 'correct']]),
      result([[1, 'correct'], [1, 'correct'], [1, 'correct'], [1, 'correct']]),
      result([[1, 'correct'], [1, 'wrong'], [1, 'correct'], [1, 'correct']]),
    ]);
    expect(updates.flatMap((u) => u.newMistakes)).toEqual([]);
  });

  it('unconfirmed errors are shown neutral, without "heard"', () => {
    const { updates } = run([result([[1, 'wrong'], [1, 'correct']])]);
    expect(updates[0].display.words[0]).toEqual({ surah: 1, verse: 1, wordIndex: 0, display: 'w1.0', status: 'pending' });
    expect(updates[0].display.recitedCount).toBe(1);
    expect(updates[0].display.correctCount).toBe(1);
  });
});

describe('updateLiveFeedback – eben noch richtig', () => {
  const good = result([[1, 'correct'], [1, 'correct'], [1, 'correct'], [1, 'correct'], [1, 'correct']]);
  const bad = result([[1, 'missing'], [1, 'correct'], [1, 'correct'], [1, 'correct'], [1, 'correct']]);

  it('a word that flips once stays silent, even with many correct words after it', () => {
    const { updates } = run([good, bad, good]);
    expect(updates.flatMap((u) => u.newMistakes)).toEqual([]);
    expect(shownStatus(updates[1])[0]).toBe('pending');
  });

  it('a word that stays wrong is reported in the second step', () => {
    const { updates } = run([good, bad, bad]);
    expect(updates.map((u) => u.newMistakes.length)).toEqual([0, 0, 1]);
  });
});

describe('updateLiveFeedback – was erst die Auswertung entscheidet', () => {
  it.each<WordStatus>(['unsure', 'vowel'])('%s is shown neutral and never cues', (status) => {
    const r = result([[1, 'correct'], [1, status], [1, 'correct'], [1, 'correct'], [1, 'correct'], [1, 'correct']]);
    const { updates } = run([r, r, r]);
    expect(updates.flatMap((u) => u.newMistakes)).toEqual([]);
    expect(shownStatus(updates[2])[1]).toBe('pending');
    expect(updates[2].display.recitedCount).toBe(5);
  });
});

describe('updateLiveFeedback – jeder Fehler nur einmal', () => {
  it('cues a confirmed word exactly once over many updates', () => {
    const r = result([[1, 'correct'], [1, 'wrong'], [1, 'correct'], [1, 'correct'], [1, 'correct']]);
    const { updates, state } = run([r, r, r, r, r]);
    expect(updates.flatMap((u) => u.newMistakes).map((m) => m.key)).toEqual(['1:1']);
    expect(state.cued.has('1:1')).toBe(true);
  });

  it('a cued word that later turns correct shows green, and coming back does not cue again', () => {
    // 4 richtige Wörter danach → schon im ersten Zwischenstand bestätigt.
    const bad = result([[1, 'correct'], [1, 'wrong'], [1, 'correct'], [1, 'correct'], [1, 'correct'], [1, 'correct']]);
    const good = result([[1, 'correct'], [1, 'correct'], [1, 'correct'], [1, 'correct'], [1, 'correct'], [1, 'correct']]);
    const { updates } = run([bad, good, bad, bad]);
    expect(updates[0].newMistakes).toHaveLength(1);
    expect(shownStatus(updates[1])[1]).toBe('correct');
    expect(shownStatus(updates[2])[1]).toBe('wrong'); // bleibt bestätigt, sofort sichtbar
    expect(updates.slice(1).flatMap((u) => u.newMistakes)).toEqual([]);
  });

  it('several errors confirmed at once come in one update (caller plays one sound)', () => {
    const r = result([[1, 'missing'], [1, 'missing'], [1, 'missing'], [2, 'correct'], [2, 'correct'], [2, 'correct'], [2, 'correct']]);
    const { updates } = run([r]);
    expect(updates[0].newMistakes.map((m) => m.key)).toEqual(['1:0', '1:1', '1:2']);
  });
});

describe('updateLiveFeedback – fertige Verse und Mitscrollen', () => {
  it('a fully correct verse completes once the next verse has started', () => {
    const { updates } = run([
      result([[1, 'correct'], [1, 'correct'], [2, 'pending']]),
      result([[1, 'correct'], [1, 'correct'], [2, 'correct']]),
      result([[1, 'correct'], [1, 'correct'], [2, 'correct']]),
    ]);
    expect(updates.map((u) => u.newCompletedVerses)).toEqual([[], [1], []]);
  });

  it('a verse with a confirmed error never completes', () => {
    const bad = result([[1, 'missing'], [1, 'correct'], [2, 'correct'], [2, 'correct'], [2, 'correct'], [3, 'correct']]);
    const good = result([[1, 'correct'], [1, 'correct'], [2, 'correct'], [2, 'correct'], [2, 'correct'], [3, 'correct']]);
    const { updates } = run([bad, good]);
    expect(updates[0].newCompletedVerses).toEqual([2]);
    expect(updates[1].newCompletedVerses).toEqual([]);
  });

  it('reports the verse of the last correct word', () => {
    const { updates } = run([result([[1, 'correct'], [2, 'correct'], [2, 'wrong'], [3, 'pending']])]);
    expect(updates[0].currentVerse).toBe(2);
    expect(run([result([[1, 'pending']])]).updates[0].currentVerse).toBeNull();
  });
});

describe('after stop', () => {
  it('uncuedMistakes lists only errors without a live cue', () => {
    const live = result([[1, 'correct'], [1, 'wrong'], [1, 'correct'], [1, 'correct'], [1, 'correct']]);
    const { state } = run([live, live]);
    const final = result([[1, 'correct'], [1, 'wrong'], [1, 'correct'], [1, 'correct'], [1, 'missing']]);
    expect(uncuedMistakes(state, final).map((m) => m.key)).toEqual(['1:4']);
    expect(uncuedMistakes(INITIAL_LIVE_FEEDBACK, final).map((m) => m.key)).toEqual(['1:1', '1:4']);
  });

  it('uncompletedCleanVerses: only fully recited, fully correct verses without a chime yet', () => {
    const final = result([[1, 'correct'], [1, 'correct'], [2, 'correct'], [2, 'wrong'], [3, 'correct'], [3, 'pending']]);
    expect(uncompletedCleanVerses(INITIAL_LIVE_FEEDBACK, final)).toEqual([1]);
    const chimed: LiveFeedbackState = { ...INITIAL_LIVE_FEEDBACK, completed: new Set([1]) };
    expect(uncompletedCleanVerses(chimed, final)).toEqual([]);
  });
});

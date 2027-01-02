/// <reference types="jest" />
import { getRefWords } from '@/quran';
import type { AlignmentResult, WordResult } from '@/types';

import type { PathStep } from '../acoustic/alignAcoustic';
import { INITIAL_LIVE_FEEDBACK, updateLiveFeedback } from '../liveFeedback';
import { countTries, markStuck } from '../tries';

const ref = getRefWords(2, 2, 5);
const c = (...words: number[]): PathStep[] => words.map((word) => ({ word, status: 'correct', span: { from: 0, to: 1 } }));
const wrong = (word: number): PathStep => ({ word, status: 'wrong', span: { from: 0, to: 1 } });
const extra = (word: number, letters: number): PathStep => ({ word, status: 'extra', span: { from: 0, to: 1 }, extra: letters });
const failed = (path: PathStep[]) => Object.fromEntries(countTries(path, ref).failed);

describe('countTries', () => {
  it('einmal neu ansetzen ist Luftholen, zweimal an derselben Stelle ist hängen bleiben', () => {
    expect(failed(c(0, 1, 2, 3, 4, 5))).toEqual({});
    expect(failed(c(0, 1, 2, 3, 1, 2, 3, 4, 5))).toEqual({ 4: 1 });
    expect(failed(c(0, 1, 2, 3, 2, 3, 1, 2, 3, 4, 5))).toEqual({ 4: 2 });
    expect(failed(c(0, 1, 2, 3, 2, 3, 4, 3, 4, 5))).toEqual({ 4: 1, 5: 1 });
  });

  it('zählt falsche Wörter mit, ob als falsch erkannt oder als Einschub', () => {
    expect(failed([...c(0, 1, 2), wrong(3), ...c(1, 2), wrong(3), ...c(1, 2, 3, 4)])).toEqual({ 3: 2 });
    expect(failed([...c(0, 1, 2), extra(3, 6), ...c(1, 2), extra(3, 6), ...c(3, 4)])).toEqual({ 3: 2 });
    expect(failed([...c(0, 1, 2), extra(3, 6), ...c(1, 2, 3, 4)])).toEqual({ 3: 1 });
    expect(failed([...c(0, 1, 2), extra(3, 20), ...c(3, 4)])).toEqual({ 3: 2 });
    expect(failed([...c(0, 1, 2), extra(3, 2), ...c(3, 4)])).toEqual({});
  });

  it('fertige Stellen üben zählt nicht, auch nicht ein Vers von vorn', () => {
    const end = ref.findLastIndex((w) => w.verse === 2);
    const verse = Array.from({ length: end + 1 }, (_, i) => i);
    expect(failed(c(...verse, ...verse, ...verse, end + 1))).toEqual({});
    expect(failed(c(0, 1, 2, 3, 4, 5, 2, 3, 2, 3, 4, 5, 6))).toEqual({ 6: 1 });
  });

  it('was vor dem ersten Wort kommt, ist kein Anlauf', () => {
    expect(failed([extra(0, 30), ...c(0, 1)])).toEqual({});
  });

  it('weiß, wo es gerade steht', () => {
    expect(countTries(c(0, 1, 2), ref).here).toEqual({ word: 3, wrong: false });
    expect(countTries([...c(0, 1, 2), wrong(3)], ref).here).toEqual({ word: 3, wrong: true });
    expect(countTries(c(0, 1, 2, 3, 1, 2), ref).here).toBeNull();
  });
});

describe('hängen geblieben', () => {
  const words = (n: number, change: Record<number, Partial<WordResult>> = {}): WordResult[] =>
    ref.map((w, i) => ({ ...w, status: i < n ? ('correct' as const) : ('pending' as const), ...change[i] }));
  const result = (list: WordResult[], here: AlignmentResult['here'] = null): AlignmentResult => ({ words: list, extraWords: [], recitedCount: 0, correctCount: 1, here });

  it('wird live beim zweiten Anlauf rot, mit einem Ton, und bleibt rot', () => {
    let u = updateLiveFeedback(INITIAL_LIVE_FEEDBACK, result(words(4, { 4: { tries: 1 } })), 0);
    expect(u.newMistakes).toEqual([]);
    u = updateLiveFeedback(u.state, result(words(4, { 4: { tries: 2 } })), 1000);
    u = updateLiveFeedback(u.state, result(words(4, { 4: { tries: 2 } })), 2000);
    expect(u.newMistakes).toMatchObject([{ wordIndex: 4, stuck: true }]);
    expect(u.display.words[4].status).toBe('wrong');
    u = updateLiveFeedback(u.state, result(words(8, { 4: { tries: 2 } })), 3000);
    expect(u.newMistakes).toEqual([]);
    expect(u.display.words[4].status).toBe('wrong');
    expect(u.newCompletedVerses).toEqual([]);
  });

  it('nach einem falschen Wort und drei Sekunden Stille kommt der Fehler, ohne dass es weitergeht', () => {
    const now = result(words(4), { word: 4, wrong: true });
    const early = updateLiveFeedback(INITIAL_LIVE_FEEDBACK, now, 0, {}, 2000);
    expect(early.newMistakes).toEqual([]);
    const late = updateLiveFeedback(early.state, now, 1000, {}, 3000);
    expect(late.newMistakes).toMatchObject([{ wordIndex: 4, kind: 'wrong' }]);
    expect(late.display.words[4].status).toBe('wrong');
  });

  it('bloßes Innehalten ist kein Fehler, nach einem vergeblichen Anlauf schon', () => {
    const calm = updateLiveFeedback(INITIAL_LIVE_FEEDBACK, result(words(4), { word: 4, wrong: false }), 0, {}, 20_000);
    expect(calm.newMistakes).toEqual([]);
    const again = updateLiveFeedback(INITIAL_LIVE_FEEDBACK, result(words(4, { 4: { tries: 1 } }), { word: 4, wrong: false }), 0, {}, 3500);
    expect(again.newMistakes).toMatchObject([{ wordIndex: 4, stuck: true }]);
  });

  it('steht auch im Ergebnis nach dem Stopp, obwohl das Wort am Ende richtig war', () => {
    const path = c(0, 1, 2, 3, 2, 3, 1, 2, 3, 4, 5, 6, 7);
    const marked = markStuck({ ...result(words(8)), path });
    expect(marked.words[4]).toMatchObject({ status: 'wrong', tries: 2 });
    expect([marked.correctCount, marked.recitedCount]).toEqual([7, 8]);
  });
});

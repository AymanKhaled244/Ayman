/// <reference types="jest" />
import { getRefWords } from '@/quran';
import type { AlignmentResult, WordResult } from '@/types';

import type { PathStep } from '../acoustic/alignAcoustic';
import { INITIAL_LIVE_FEEDBACK, updateLiveFeedback } from '../liveFeedback';
import { countTries, keepMistakes, markMistakes } from '../tries';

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
    const marked = markMistakes({ ...result(words(8)), path, spans: ref.map(() => null) });
    expect(marked.words[4]).toMatchObject({ status: 'wrong', tries: 2 });
    expect([marked.correctCount, marked.recitedCount]).toEqual([7, 8]);
  });

  it('zuerst falsch, dann richtig: bleibt ein Fehler, und „Du“ spielt den falschen Versuch', () => {
    const at = { from: 40, to: 60 };
    const path: PathStep[] = [...c(0, 1, 2), { word: 3, status: 'extra', span: at, extra: 6 }, ...c(1, 2, 3, 4, 5)];
    const marked = markMistakes({ ...result(words(6)), path, spans: ref.map(() => ({ from: 100, to: 110 })) });
    expect(marked.words.filter((w) => w.status === 'wrong')).toMatchObject([{ slip: true }]);
    expect(marked.words[3].status).toBe('wrong');
    expect(marked.spans[3]).toEqual(at);
    expect(marked.words[3].tries).toBeUndefined();
  });

  it('was live rot war oder gezeigt wurde, ist es auch im Ergebnis', () => {
    const key = (i: number) => `${ref[i].verse}:${ref[i].wordIndex}`;
    const kept = keepMistakes(result(words(6)), new Map([[key(2), 'wrong'], [key(7), 'missing']]));
    expect([kept.words[2].status, kept.words[7].status, kept.words[3].status]).toEqual(['wrong', 'missing', 'correct']);
    expect([kept.correctCount, kept.recitedCount]).toEqual([5, 7]);
  });

  it('einmal rot bleibt live rot', () => {
    let u = updateLiveFeedback(INITIAL_LIVE_FEEDBACK, result(words(8, { 3: { status: 'wrong' } })), 0);
    expect(u.newMistakes).toHaveLength(1);
    u = updateLiveFeedback(u.state, result(words(10)), 3000);
    expect(u.display.words[3].status).toBe('wrong');
    expect(u.newMistakes).toHaveLength(0);
  });

  it('verdeckt: nach dem Hängenbleiben und fünf Sekunden Stille kommen die nächsten zwei Wörter, einmal je Pause', () => {
    const hint = { hintMs: 5000 };
    const stuck = result(words(3, { 3: { tries: 2 } }), { word: 3, wrong: false });
    let u = updateLiveFeedback(INITIAL_LIVE_FEEDBACK, stuck, 0, hint, 0);
    u = updateLiveFeedback(u.state, stuck, 1000, hint, 1000);
    expect(u.newMistakes.map((m) => m.wordIndex)).toEqual([3]);
    expect(u.here).toEqual({ verse: 2, wordIndex: 3 });
    // Ohne Verdecken sieht man den Text ja.
    expect(updateLiveFeedback(u.state, stuck, 6000, {}, 6000).newMistakes).toEqual([]);
    u = updateLiveFeedback(u.state, stuck, 6000, hint, 5000);
    expect(u.newMistakes.map((m) => m.wordIndex)).toEqual([4, 5]);
    expect(u.display.words.slice(3, 7).map((w) => w.status)).toEqual(['wrong', 'missing', 'missing', 'pending']);
    u = updateLiveFeedback(u.state, stuck, 12_000, hint, 11_000);
    expect(u.newMistakes).toEqual([]);
    // Gelesen, dann wieder Stille: die nächsten, aber nie über das Versende hinaus.
    const on = result(words(6, { 3: { tries: 2, status: 'correct' } }), { word: 6, wrong: false });
    u = updateLiveFeedback(u.state, on, 14_000, hint, 0);
    u = updateLiveFeedback(u.state, on, 19_000, hint, 5000);
    expect(u.newMistakes.map((m) => [m.verse, m.wordIndex])).toEqual([[2, 6]]);
  });
});

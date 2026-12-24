import { getRefWords, getVerses } from '@/quran';
import type { RefWord } from '@/types';

import { alignAcoustic, concatFrames, foldPosteriors, pickVerseWindowByLetters, type AcousticFrames } from '../alignAcoustic';
import { CLASS_COUNT, CTC_BLANK, CTC_VOCAB_SIZE, wordClasses } from '../vocab';

const ISTIADHA = '\u0623\u0639\u0648\u0630 \u0628\u0627\u0644\u0644\u0647 \u0645\u0646 \u0627\u0644\u0634\u064a\u0637\u0627\u0646 \u0627\u0644\u0631\u062c\u064a\u0645'.split(' ');
const words = (s: number, from: number, to: number): string[] => getRefWords(s, from, to).map((w) => w.display);

/** Künstlicher Ton: jeder Buchstabe 2 Rahmen klar, danach 2 Rahmen Leerlauf. */
function speak(spoken: readonly string[]): AcousticFrames {
  const seq: number[] = [0, 0, 0];
  for (const w of spoken) {
    for (const c of wordClasses(w)) seq.push(c, c, 0, 0);
    seq.push(0, 0);
  }
  const scores = new Float32Array(seq.length * CLASS_COUNT).fill(-9);
  seq.forEach((c, t) => (scores[t * CLASS_COUNT + c] = 0));
  const onsets = Uint8Array.from(seq, (c, t) => (c !== 0 && c !== (seq[t - 1] ?? 0) ? 1 : 0));
  return { scores, onsets, frames: seq.length };
}
function silence(frames: number): AcousticFrames {
  const scores = new Float32Array(frames * CLASS_COUNT).fill(-9);
  for (let t = 0; t < frames; t++) scores[t * CLASS_COUNT] = 0;
  return { scores, onsets: new Uint8Array(frames), frames };
}
const statuses = (ref: RefWord[], spoken: string[]) => alignAcoustic(ref, speak(spoken)).words.map((w) => w.status);

describe('alignAcoustic', () => {
  const ref = getRefWords(67, 1, 3);
  const all = ref.map((w) => w.display);

  it('markiert eine fehlerfreie Rezitation komplett richtig', () => {
    const r = alignAcoustic(ref, speak(all));
    expect(new Set(r.words.map((w) => w.status))).toEqual(new Set(['correct']));
    expect(r.correctCount).toBe(ref.length);
    expect(r.recitedCount).toBe(ref.length);
  });

  it('lässt Wörter nach dem Ende der Rezitation offen', () => {
    const s = statuses(ref, all.slice(0, 7));
    expect(s.slice(0, 7)).toEqual(Array(7).fill('correct'));
    expect(s.slice(7)).toEqual(Array(ref.length - 7).fill('pending'));
  });

  it('erkennt ein ausgelassenes Wort und nur dieses', () => {
    const s = statuses(ref, all.filter((_, i) => i !== 8));
    expect(s[8]).toBe('missing');
    expect(s.filter((x) => x !== 'correct')).toHaveLength(1);
  });

  it('erkennt ein falsches Wort und nur dieses', () => {
    const spoken = [...all];
    spoken[8] = '\u0645\u0633\u062a\u0642\u064a\u0645'; // mustaqim statt qadir
    const s = statuses(ref, spoken);
    expect(['wrong', 'missing']).toContain(s[8]);
    expect(s.filter((x) => x !== 'correct')).toHaveLength(1);
  });

  it('verzeiht Wiederholungen beim Neuansetzen', () => {
    const s = statuses(ref, [...all.slice(0, 9), ...all.slice(6, 9), ...all.slice(9)]);
    expect(new Set(s)).toEqual(new Set(['correct']));
  });

  it('Vers nach der Wiederholung übersprungen, weil er schon richtig gesagt war: nicht ausgelassen', () => {
    const luqman = getRefWords(31, 4, 6);
    const [four, five, six] = [4, 5, 6].map((v) => words(31, v, v));
    expect(new Set(statuses(luqman, [...four, ...five, ...four, ...six]))).toEqual(new Set(['correct']));
    // Nie gesagt bleibt ausgelassen, auch wenn der Vers davor zweimal kam.
    const s = statuses(luqman, [...four, ...four, ...six]);
    expect(s.slice(four.length, four.length + five.length)).toEqual(Array(five.length).fill('missing'));
  });

  it('über das Ende der Sure hinaus weitergelesen: kein Wort wird dadurch falsch', () => {
    for (const [surah, next] of [[1, 2], [93, 94], [112, 113], [108, 109]]) {
      const all = getRefWords(surah, 1, getVerses(surah).length);
      const said = all.map((w) => w.display);
      const more = [...words(1, 1, 1), ...words(next, 1, 5)];
      expect(new Set(statuses(all, [...said, ...more]))).toEqual(new Set(['correct']));
      // Ein falsches letztes Wort bleibt falsch.
      const wrong = [...said.slice(0, -1), words(2, 7, 7)[0], ...more];
      expect(['wrong', 'missing']).toContain(statuses(all, wrong).at(-1));
    }
  });

  it('einen oder zwei Verse früher angefangen: das erste Wort ist trotzdem richtig', () => {
    const ten = getRefWords(31, 10, 10);
    const said = ten.map((w) => w.display);
    expect(new Set(statuses(ten, [...words(31, 9, 9), ...said]))).toEqual(new Set(['correct']));
    expect(new Set(statuses(ten, [...words(31, 8, 9), ...said]))).toEqual(new Set(['correct']));
    // Fehlt das erste Wort wirklich, wird es nicht grün.
    expect(statuses(ten, [...words(31, 8, 9), ...said.slice(1)])[0]).not.toBe('correct');
  });

  it.each([
    ['Basmala', words(1, 1, 1)],
    ['Istiadha', ISTIADHA],
    ['Istiadha und Basmala', [...ISTIADHA, ...words(1, 1, 1)]],
  ])('zählt den Vorspann nicht als Fehler: %s', (_name, intro) => {
    expect(new Set(statuses(ref, [...intro, ...all]))).toEqual(new Set(['correct']));
  });

  it('prüft die Basmala, wenn sie selbst der Soll-Text ist (1:1)', () => {
    const fatiha = getRefWords(1, 1, 2);
    const f = fatiha.map((w) => w.display);
    expect(new Set(statuses(fatiha, [...ISTIADHA, ...f]))).toEqual(new Set(['correct']));
    expect(statuses(fatiha, f.filter((_, i) => i !== 2))[2]).toBe('missing');
  });

  it('lässt Wörter neutral, wenn das Modell sekundenlang aussetzt, statt „ausgelassen“ zu melden', () => {
    const parts = [speak(all.slice(0, 9)), silence(120), speak(all.slice(13))];
    const s = alignAcoustic(ref, concatFrames(parts)).words.map((w) => w.status);
    expect(s.slice(9, 13)).toEqual(Array(4).fill('pending'));
    expect(s.filter((x) => x !== 'correct')).toHaveLength(4);
    // Eine normale Pause reicht dafür nicht: das bleibt „ausgelassen“.
    const short = alignAcoustic(ref, concatFrames([speak(all.slice(0, 9)), silence(15), speak(all.slice(13))])).words;
    expect(short.slice(9, 13).map((w) => w.status)).toEqual(Array(4).fill('missing'));
    // Auch eine lange Dehnung am Versende (knapp 3 s) nicht.
    const held = alignAcoustic(ref, concatFrames([speak(all.slice(0, 9)), silence(65), speak(all.slice(13))])).words;
    expect(held.slice(9, 13).map((w) => w.status)).toEqual(Array(4).fill('missing'));
  });

  it('meldet bei Stille nichts', () => {
    const r = alignAcoustic(ref, speak([]));
    expect(r.recitedCount).toBe(0);
    expect(r.words.every((w) => w.status === 'pending')).toBe(true);
  });

  it('kommt mit leerem Soll-Text und leerem Ton zurecht', () => {
    expect(alignAcoustic([], speak(all)).words).toEqual([]);
    expect(alignAcoustic(ref, { scores: new Float32Array(0), onsets: new Uint8Array(0), frames: 0 }).recitedCount).toBe(0);
  });
});

describe('pickVerseWindowByLetters', () => {
  const verses = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(() => ['\u0628'.repeat(50)]);
  it('nimmt genug Verse für das Gehörte und endet spätestens mit der Sure', () => {
    expect(pickVerseWindowByLetters(verses, 2, 0)).toBe(3);
    expect(pickVerseWindowByLetters(verses, 2, 100)).toBe(6);
    expect(pickVerseWindowByLetters(verses, 9, 1000)).toBe(10);
    expect(pickVerseWindowByLetters([], 3, 10)).toBe(3);
  });
});

describe('foldPosteriors', () => {
  it('fasst Leerlauf und Vokalzeichen zusammen und setzt das Beste je Rahmen auf 0', () => {
    const lp = new Float32Array(CTC_VOCAB_SIZE * 2).fill(Math.log(1e-8));
    lp[CTC_BLANK] = Math.log(0.4);
    lp[40] = Math.log(0.3); // Fatha
    lp[7] = Math.log(0.3); // Ba
    lp[CTC_VOCAB_SIZE + 7] = Math.log(0.99);
    const f = foldPosteriors(lp, 2);
    expect(f.scores[0]).toBeCloseTo(0);
    const ba = wordClasses('\u0628')[0];
    expect(f.scores[ba]).toBeCloseTo(Math.log(0.3 / 0.7), 3);
    expect(f.scores[CLASS_COUNT + ba]).toBeCloseTo(0);
    expect([...f.onsets]).toEqual([0, 1]);
  });
});

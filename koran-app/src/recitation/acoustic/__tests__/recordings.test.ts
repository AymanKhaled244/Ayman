/**
 * Zwei echte Aufnahmen von Luqman (31) 1–11 als Test. Gespeichert ist nur, welche Buchstaben das Modell
 * gehört hat (tools/model/acoustic-test/record-fixture.mjs), kein Ton.
 */
import { nextStartVerse, summarizeResult, type Mistake } from '@/state/recitationSession';

import { play, RECORDINGS, type Recording } from '../__testutils__/recordings';
import type { AcousticResult } from '../alignAcoustic';
import { recognizeRecitation } from '../recognize';

async function evaluate(r: Recording): Promise<AcousticResult> {
  const outcome = await recognizeRecitation({ ...play(r), surah: r.surah, startVerse: r.from });
  if (outcome.kind !== 'result') throw new Error(outcome.kind);
  return outcome.result;
}

const at = (r: AcousticResult, verse: number, wordIndex: number) => r.words.find((w) => w.verse === verse && w.wordIndex === wordIndex);
const places = (mistakes: Mistake[]): string[] => mistakes.map((m) => `${m.verse}:${m.wordIndex} ${m.kind}`);

describe('Aufnahme 1: Luqman 1–11 ohne Absicht falsch', () => {
  let result: AcousticResult;
  beforeAll(async () => {
    result = await evaluate(RECORDINGS.correct);
  });

  it('meldet nur den einen echten Versprecher und sonst keinen Fehlalarm', () => {
    const summary = summarizeResult(result);
    expect(places(summary.mistakes)).toEqual(['7:13 wrong']);
    expect(summary.correct).toBe(114);
    expect(summary.recited).toBe(115);
  });

  it('7:13 hört -hum statt -hu', () => {
    expect(at(result, 7, 13)?.heard).toBe('\u0641\u064e\u0628\u064e\u0634\u0651\u0650\u0631\u0652\u0647\u064f\u0645\u0652');
  });

  it('1:0 Alif-Lam-Mim ist „nicht sicher erkannt“ statt falsch', () => {
    expect(at(result, 1, 0)?.status).toBe('unsure');
  });

  it('zweimal neu ansetzen in Vers 6 ist kein Fehler', () => {
    expect(new Set(result.words.filter((w) => w.verse === 6).map((w) => w.status))).toEqual(new Set(['correct']));
  });
});

describe.each([
  ['Datei', RECORDINGS.mistakes, ['2:1 vowel']],
  // Dieselbe Aufnahme über das Mikrofon der Testseite: der Rauschfilter des Browsers verändert den Ton.
  ['Browser', RECORDINGS.mistakesInBrowser, []],
])('Aufnahme 2: Luqman 1–10 mit absichtlichen Fehlern (%s)', (_source, recording, alsoVowel) => {
  let result: AcousticResult;
  beforeAll(async () => {
    result = await evaluate(recording);
  });

  it.each([
    ['2:0 tulka statt tilka', 2, 0, 'vowel'],
    ['4:1 yuminuna statt yuqimuna', 4, 1, 'wrong'],
    ['4:2 bis-salati statt as-salata', 4, 2, 'wrong'],
    ['4:8 yuninuna statt yuqinuna', 4, 8, 'wrong'],
    ['7:13 bashshirhum statt bashshirhu', 7, 13, 'wrong'],
    ['1:0 Alif-Lam-Mim', 1, 0, 'unsure'],
  ])('%s', (_name, verse, wordIndex, status) => {
    expect(at(result, verse, wordIndex)?.status).toBe(status);
  });

  // 7:11 klingt in beiden Fassungen nach udhnayhi, 2:1 nur in der Datei nach ayati: Hinweise, keine Fehler.
  it('meldet außerdem nur Vers 6, die zwei Stellen in 31:10, die auch im zweiten Blick anders klingen, und Vokal-Hinweise', () => {
    expect(places(summarizeResult(result).mistakes)).toEqual([
      '2:0 vowel', ...alsoVowel, '4:1 wrong', '4:2 wrong', '4:8 wrong', '6:0 verse', '7:11 vowel', '7:13 wrong', '10:9 wrong', '10:11 wrong',
    ]);
  });

  it('nicht gelesener Vers 11 bleibt offen, Wiederholung beginnt beim ersten Fehler', () => {
    expect(new Set(result.words.filter((w) => w.verse >= 11).map((w) => w.status))).toEqual(new Set(['pending']));
    expect(nextStartVerse(result, 34)).toBe(2);
  });
});

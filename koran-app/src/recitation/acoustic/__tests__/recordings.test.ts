/**
 * Zwei echte Aufnahmen von Luqman (31) 1–11 als Test. Gespeichert ist nur, welche Buchstaben das Modell
 * gehört hat (tools/model/acoustic-test/record-fixture.mjs), kein Ton.
 */
import { getRefWords } from '@/quran';
import { nextStartVerse, summarizeResult, type Mistake } from '@/state/recitationSession';

import { foldPosteriors, type AcousticFrames, type AcousticResult } from '../alignAcoustic';
import { decodeFrames } from '../fixtureCodec';
import { alignStrict } from '../recheck';
import { CTC_VOCAB_SIZE } from '../vocab';
import withMistakesInBrowser from './recordings/luqman-1-11-fehler-browser.json';
import withMistakes from './recordings/luqman-1-11-fehler.json';
import withoutMistakes from './recordings/luqman-1-11-richtig.json';

interface Recording {
  surah: number;
  from: number;
  to: number;
  parts: { samples: number; heard: string }[];
  looks: Record<string, string>;
}

function frames(base64: string): AcousticFrames {
  const logProbs = decodeFrames(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
  return foldPosteriors(logProbs, logProbs.length / CTC_VOCAB_SIZE);
}

function evaluate(r: Recording): Promise<AcousticResult> {
  return alignStrict(
    getRefWords(r.surah, r.from, r.to),
    r.parts.map((p) => ({ audio: frames(p.heard), samples: p.samples })),
    async (from, to) => {
      const heard = r.looks[`${from}-${to}`];
      if (heard === undefined) throw new Error(`Ausschnitt ${from}-${to} fehlt: Test mit record-fixture.mjs neu aufnehmen`);
      return frames(heard);
    },
  );
}

const at = (r: AcousticResult, verse: number, wordIndex: number) => r.words.find((w) => w.verse === verse && w.wordIndex === wordIndex);
const places = (mistakes: Mistake[]): string[] => mistakes.map((m) => `${m.verse}:${m.wordIndex} ${m.kind}`);

describe('Aufnahme 1: Luqman 1–11 ohne Absicht falsch', () => {
  let result: AcousticResult;
  beforeAll(async () => {
    result = await evaluate(withoutMistakes as Recording);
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
  ['Datei', withMistakes],
  // Dieselbe Aufnahme über das Mikrofon der Testseite: der Rauschfilter des Browsers verändert den Ton.
  ['Browser', withMistakesInBrowser],
])('Aufnahme 2: Luqman 1–10 mit absichtlichen Fehlern (%s)', (_source, recording) => {
  let result: AcousticResult;
  beforeAll(async () => {
    result = await evaluate(recording as Recording);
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

  it('meldet außerdem nur Vers 6 und die zwei Stellen in 31:10, die auch im zweiten Blick anders klingen', () => {
    expect(places(summarizeResult(result).mistakes)).toEqual([
      '2:0 vowel', '4:1 wrong', '4:2 wrong', '4:8 wrong', '6:0 verse', '7:13 wrong', '10:9 wrong', '10:11 wrong',
    ]);
  });

  it('nicht gelesener Vers 11 bleibt offen, Wiederholung beginnt beim ersten Fehler', () => {
    expect(new Set(result.words.filter((w) => w.verse >= 11).map((w) => w.status))).toEqual(new Set(['pending']));
    expect(nextStartVerse(result, 34)).toBe(2);
  });
});

/**
 * Echte Aufnahmen als Test: zweimal Luqman (31) 1–11, einmal Al-Ikhlas (112). Gespeichert ist nur, welche Buchstaben das Modell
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

  // 6:13 (huzuwan) klingt im einzelnen Ausschnitt nach hazuwan: ein Hinweis zu viel, kein Fehler.
  it('meldet nur den einen echten Versprecher und höchstens einen falschen Vokal-Hinweis', () => {
    const summary = summarizeResult(result);
    expect(places(summary.mistakes)).toEqual(['6:13 vowel', '7:13 wrong']);
    expect(summary.correct).toBe(113);
    expect(summary.recited).toBe(115);
  });

  it('7:13 hört -hum statt -hu', () => {
    expect(at(result, 7, 13)?.heard).toBe('\u0641\u064e\u0628\u064e\u0634\u0651\u0650\u0631\u0652\u0647\u064f\u0645\u0652');
  });

  it('1:0 Alif-Lam-Mim ist „nicht sicher erkannt“ statt falsch', () => {
    expect(at(result, 1, 0)?.status).toBe('unsure');
  });

  it('zweimal neu ansetzen in Vers 6 ist kein Fehler', () => {
    expect(result.words.filter((w) => w.verse === 6 && w.status !== 'correct' && w.status !== 'vowel')).toEqual([]);
  });
});

describe('Aufnahme 2: Luqman 1–10 mit absichtlichen Fehlern', () => {
  let result: AcousticResult;
  beforeAll(async () => {
    result = await evaluate(RECORDINGS.mistakes);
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

  // 2:1 klingt nach ayati, 5:2 meldet nur die strenge Grenze: Hinweise, keine Fehler.
  it('meldet außerdem nur Vers 6, die zwei Stellen in 31:10, die auch im zweiten Blick anders klingen, und Vokal-Hinweise', () => {
    expect(places(summarizeResult(result).mistakes)).toEqual([
      '2:0 vowel', '2:1 vowel', '4:1 wrong', '4:2 wrong', '4:8 wrong', '5:2 vowel', '6:0 verse', '7:13 wrong', '10:9 wrong', '10:11 wrong',
    ]);
  });

  it('nicht gelesener Vers 11 bleibt offen, Wiederholung beginnt beim ersten Fehler', () => {
    expect(new Set(result.words.filter((w) => w.verse >= 11).map((w) => w.status))).toEqual(new Set(['pending']));
    expect(nextStartVerse(result, 34)).toBe(2);
  });
});

// Das Modell schrieb „yūlid“ schon im ganzen Vers hin, einzeln gehört war das Wort aber undeutlich: Es blieb grün.
describe('Aufnahme 3: Al-Ikhlas mit yulid statt yalid und yūlid statt yūlad', () => {
  it('findet beide falschen Vokale und sonst nichts', async () => {
    const result = await evaluate(RECORDINGS.ikhlas);
    expect(places(summarizeResult(result).mistakes)).toEqual(['3:1 vowel', '3:3 vowel']);
    expect(at(result, 3, 3)?.heard).toBe('\u064a\u064f\u0648\u0644\u0650\u062f\u0652');
  });
});

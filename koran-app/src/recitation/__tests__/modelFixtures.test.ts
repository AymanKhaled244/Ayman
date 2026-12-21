/**
 * Echte Transkripte des gewählten Sprachmodells (Stufe A, whisper-turbo-quran),
 * erzeugt in tools/model/make_fixtures.py. Prüft, dass die Auswertung richtige
 * Rezitationen fast fehlerfrei bewertet und falsche Verse/Stille erkennt.
 */
import { getRefWords } from '@/quran';
import { evaluateRecitation } from '@/recitation';

import fixtures from './fixtures.json';

interface Fixture {
  id: string;
  surah: number;
  fromVerse: number;
  toVerse: number;
  hypothesis: string;
  kind: string;
  expectMostlyWrong?: boolean;
  expectNothingRecognized?: boolean;
}

const all = fixtures as Fixture[];

function evaluate(f: Fixture) {
  return evaluateRecitation(getRefWords(f.surah, f.fromVerse, f.toVerse), f.hypothesis);
}

describe('echte Modell-Transkripte', () => {
  const good = all.filter((f) => !f.expectMostlyWrong);
  it.each(good.map((f) => [f.id, f] as const))('%s wird als richtig erkannt', (_id, f) => {
    const r = evaluate(f);
    expect(r.nothingRecognized).toBe(false);
    const flagged = r.words.filter((w) => w.status === 'wrong' || w.status === 'missing');
    // Höchstens 1 falscher Alarm, bei langen Versen höchstens 3 %.
    expect(flagged.length).toBeLessThanOrEqual(Math.max(1, Math.floor(r.words.length * 0.03)));
  });

  const wrong = all.filter((f) => f.expectMostlyWrong && !f.expectNothingRecognized);
  it.each(wrong.map((f) => [f.id, f] as const))('%s (falscher Vers) wird nicht als richtig gewertet', (_id, f) => {
    const r = evaluate(f);
    const correct = r.words.filter((w) => w.status === 'correct').length;
    expect(correct / r.words.length).toBeLessThan(0.5);
  });

  const silent = all.filter((f) => f.expectNothingRecognized);
  it.each(silent.map((f) => [f.id, f] as const))('%s ergibt „Nichts erkannt“', (_id, f) => {
    const r = evaluate(f);
    expect(r.nothingRecognized).toBe(true);
    expect(r.words.every((w) => w.status !== 'wrong')).toBe(true);
  });
});

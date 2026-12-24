import type { AlignmentResult, TimeSpan, WordStatus } from '@/types';

import { clipFor } from '../ownClips';
import { summarizeResult } from '../recitationSession';

const t = (startMs: number, endMs: number): TimeSpan => ({ startMs, endMs });

describe('clipFor', () => {
  it('nimmt das Wort davor und danach mit, dazu etwas Luft', () => {
    const times = [t(1000, 1500), t(1600, 2000), t(2100, 2600), t(2700, 3000)];
    expect(clipFor(times, 2)).toEqual(t(1450, 3250));
  });

  it('am Anfang und Ende reicht die Luft', () => {
    expect(clipFor([t(100, 500), t(600, 900)], 0)).toEqual(t(0, 1150));
    expect(clipFor([t(1000, 1500)], 0)).toEqual(t(400, 2100));
  });

  it('Nachbarn hinter einer langen Pause oder aus einem anderen Versuch bleiben draußen', () => {
    expect(clipFor([t(0, 500), t(6000, 6500), t(12000, 12500)], 1)).toEqual(t(5400, 7100));
    // Danach wiederholt: Das nächste Wort liegt früher in der Aufnahme.
    expect(clipFor([t(1000, 1500), t(9000, 9500), t(2000, 2400)], 1)).toEqual(t(8400, 10100));
  });

  it('sehr lang gezogene Nachbarn kommen nur zum Teil mit', () => {
    expect(clipFor([t(0, 6000), t(6100, 6500), t(6600, 12000)], 1)).toEqual(t(3850, 8850));
  });

  it('ausgelassen: die Stelle zwischen den Nachbarn, auch bei mehreren Wörtern am Stück', () => {
    const times = [t(1000, 1500), null, null, t(1700, 2200)];
    expect(clipFor(times, 1)).toEqual(t(850, 2450));
    expect(clipFor(times, 2)).toEqual(t(850, 2450));
  });

  it('ausgelassen am Rand oder vor einer Wiederholung: rund um den einen Nachbarn', () => {
    expect(clipFor([null, t(4000, 4500)], 0)).toEqual(t(1000, 4750));
    expect(clipFor([t(4000, 4500), null], 1)).toEqual(t(3850, 7500));
    expect(clipFor([t(9000, 9500), null, t(2000, 2400)], 1)).toEqual(t(8850, 12500));
  });

  it('große Lücke zwischen den Nachbarn: höchstens 12 s', () => {
    expect(clipFor([t(0, 1000), null, t(60_000, 61_000)], 1)).toEqual(t(0, 12_000));
  });

  it('ohne jede Zeit gibt es nichts zu hören', () => {
    expect(clipFor([null, null], 0)).toBeNull();
    expect(clipFor(undefined, 0)).toBeNull();
    expect(clipFor([], 3)).toBeNull();
  });
});

describe('summarizeResult mit Zeiten', () => {
  const result = (statuses: WordStatus[], times?: (TimeSpan | null)[]): AlignmentResult => ({
    words: statuses.map((status, i) => ({ surah: 112, verse: 1, wordIndex: i, display: `w${i}`, status })),
    extraWords: [],
    recitedCount: 3,
    correctCount: 1,
    times,
  });
  const statuses: WordStatus[] = ['correct', 'wrong', 'unsure', 'missing'];

  it('hängt an jede markierte Stelle den Ausschnitt der eigenen Aufnahme', () => {
    const s = summarizeResult(result(statuses, [t(1000, 1400), t(1500, 1900), t(2000, 2400), null]));
    expect(s.mistakes.map((m) => [m.wordIndex, m.clip])).toEqual([[1, t(850, 2650)], [3, t(1850, 5400)]]);
    expect(s.unsure.map((w) => w.clip)).toEqual([t(1350, 3000)]);
  });

  it('ohne Zeiten bleibt alles wie bisher', () => {
    const s = summarizeResult(result(statuses));
    expect([...s.mistakes, ...s.unsure].some((m) => 'clip' in m)).toBe(false);
  });
});

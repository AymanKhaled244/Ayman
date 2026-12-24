import { FRAME_SAMPLES } from '@/speech/pcm';

import { originalTimes, type HeardFrom } from '../originalTime';
import { cutSilenceKeeping } from '../silence';

/** Stück mit `kept` als Muster je 20 ms ('x' = blieb stehen, '.' = Stille weg), Modell-Rahmen je 40 ms. */
const part = (startMs: number, pattern: string): HeardFrom => {
  const kept = Uint8Array.from(pattern, (c) => (c === 'x' ? 1 : 0));
  return { start: startMs * 16, kept, audio: { frames: Math.ceil(kept.reduce((a, b) => a + b, 0) / 2) } };
};
const ms = (startMs: number, endMs: number) => ({ startMs, endMs });

describe('originalTimes', () => {
  it('ohne Kürzung: ein Rahmen sind 40 ms, ab dem Anfang des Stücks', () => {
    expect(originalTimes([{ from: 0, to: 2 }, null, { from: 2, to: 5 }], [part(0, 'x'.repeat(10))])).toEqual([ms(0, 80), null, ms(80, 200)]);
    expect(originalTimes([{ from: 1, to: 2 }], [part(1000, 'xxxxxx')])).toEqual([ms(1040, 1080)]);
  });

  it('weggekürzte Stille zählt mit: davor, mittendrin und genau an der Wortgrenze', () => {
    const p = part(0, '.....xxxx..........xxxx');
    // Erstes Wort endet vor der Pause, das zweite beginnt danach. Eines über beide Teile hinweg enthält die Pause.
    expect(originalTimes([{ from: 0, to: 2 }, { from: 2, to: 4 }, { from: 1, to: 3 }], [p])).toEqual([ms(100, 180), ms(380, 460), ms(140, 420)]);
  });

  it('mehrere Stücke; ein Wort über die Schnittstelle', () => {
    const parts = [part(0, 'xxxx'), part(5000, '..xxxx')];
    expect(originalTimes([{ from: 0, to: 2 }, { from: 2, to: 4 }, { from: 1, to: 3 }], parts)).toEqual([ms(0, 80), ms(5040, 5120), ms(40, 5080)]);
  });

  it('liefert das Modell am Ende einen Rahmen mehr, als Ton da ist, bleibt die Zeit in der Aufnahme', () => {
    const p = { ...part(0, 'xxxx..'), audio: { frames: 3 } };
    expect(originalTimes([{ from: 1, to: 3 }, { from: 2, to: 3 }, { from: 2, to: 9 }], [p])).toEqual([ms(40, 80), ms(60, 80), ms(60, 80)]);
    expect(originalTimes([{ from: 0, to: 1 }], [])).toEqual([null]);
  });

  it('passt zu cutSilence: dieselbe Stelle im gekürzten und im ganzen Ton', () => {
    const samples = new Int16Array(100 * FRAME_SAMPLES);
    samples.fill(5000, 20 * FRAME_SAMPLES, 40 * FRAME_SAMPLES);
    samples.fill(4000, 70 * FRAME_SAMPLES, 90 * FRAME_SAMPLES);
    const { pcm, kept } = cutSilenceKeeping(samples);
    const from = Math.ceil(pcm.indexOf(4000) / 640);
    const [time] = originalTimes([{ from, to: from + 5 }], [{ start: 0, kept, audio: { frames: pcm.length / 640 } }]);
    expect(samples[(time?.startMs ?? 0) * 16]).toBe(4000);
    expect(time?.startMs).toBeLessThanOrEqual(70 * 20 + 40);
  });
});

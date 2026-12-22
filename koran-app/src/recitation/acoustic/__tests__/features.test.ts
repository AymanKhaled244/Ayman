import { MEL_BANDS, melFeatures, melFilterbank } from '../features';

const tone = (hz: number, seconds: number, amp = 8000): Int16Array =>
  Int16Array.from({ length: Math.round(16000 * seconds) }, (_, i) => Math.round(amp * Math.sin((2 * Math.PI * hz * i) / 16000)));

describe('melFeatures', () => {
  it('liefert 80 Bänder und einen Rahmen je 10 ms (letzter leer, wie NeMo)', () => {
    const m = melFeatures(tone(440, 1));
    expect(m).toMatchObject({ frames: 101, length: 100 });
    expect(m.data).toHaveLength(MEL_BANDS * 101);
    for (let b = 0; b < MEL_BANDS; b++) expect(m.data[b * 101 + 100]).toBe(0);
  });

  it('normiert jedes Band auf Mittelwert 0 und Streuung 1', () => {
    const x = Int16Array.from([...tone(300, 0.5), ...tone(2500, 0.5)]);
    const { data, frames, length } = melFeatures(x);
    for (const b of [5, 40]) {
      const row = Array.from(data.subarray(b * frames, b * frames + length));
      const mean = row.reduce((a, v) => a + v, 0) / length;
      expect(mean).toBeCloseTo(0, 4);
      expect(Math.sqrt(row.reduce((a, v) => a + (v - mean) ** 2, 0) / (length - 1))).toBeCloseTo(1, 3);
    }
  });

  it('hängt nicht von der Lautstärke ab', () => {
    // Rauschen in allen Bändern; reine Töne lägen in vielen Bändern nur im Rundungsfehler.
    let seed = 1;
    const noise = Array.from({ length: 16000 }, () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647 - 0.5;
    });
    const loud = Int16Array.from(noise, (v) => Math.round(v * 32000));
    const quiet = Int16Array.from(noise, (v) => Math.round(v * 12800));
    const [a, b] = [melFeatures(loud).data, melFeatures(quiet).data];
    let max = 0;
    a.forEach((v, i) => (max = Math.max(max, Math.abs(v - b[i]))));
    expect(max).toBeLessThan(0.05);
  });

  it('hat eine Slaney-Filterbank mit Fläche 1 je Band', () => {
    const fb = melFilterbank();
    const area = (m: number) => fb.subarray(m * 257, (m + 1) * 257).reduce((a, v) => a + v, 0) * (16000 / 512);
    expect(area(79)).toBeCloseTo(1, 1);
    expect(area(50)).toBeCloseTo(1, 1);
  });
});

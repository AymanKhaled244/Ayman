import { from48k } from '../resample';

const tone = (hz: number, seconds = 0.5): Float32Array => Float32Array.from({ length: 48000 * seconds }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / 48000));
/** Lautstärke ohne die Ränder, 1 = unverändert */
const level = (out: Int16Array): number => {
  const mid = out.subarray(200, out.length - 200);
  return Math.sqrt(mid.reduce((n, v) => n + v * v, 0) / mid.length) / (0.5 * 32767 * Math.SQRT1_2);
};

describe('48 kHz auf 16 kHz', () => {
  it('ein Drittel der Werte, Sprache bleibt unverändert', () => {
    expect(from48k([tone(1000)])).toHaveLength(8000);
    for (const hz of [150, 1000, 3000, 5000, 6000]) expect(level(from48k([tone(hz)]))).toBeCloseTo(1, 1);
  });

  it('Töne über 8 kHz verschwinden, statt als tiefere Störung aufzutauchen', () => {
    for (const hz of [8500, 9000, 11000, 14000, 20000]) expect(level(from48k([tone(hz)]))).toBeLessThan(0.01);
  });

  it('mischt Stereo, begrenzt zu laute Werte und verträgt leeren Ton', () => {
    expect(level(from48k([tone(1000), new Float32Array(24000)]))).toBeCloseTo(0.5, 2);
    expect(Math.max(...from48k([new Float32Array(600).fill(2)]))).toBe(32767);
    expect(from48k([new Float32Array(0)])).toHaveLength(1);
  });
});

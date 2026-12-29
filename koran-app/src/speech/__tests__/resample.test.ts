import { to16k } from '../resample';

const tone = (hz: number, rate = 48000, seconds = 0.5): Float32Array => Float32Array.from({ length: rate * seconds }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate));
/** Lautstärke ohne die Ränder, 1 = unverändert */
const level = (out: Int16Array): number => {
  const mid = out.subarray(200, out.length - 200);
  return Math.sqrt(mid.reduce((n, v) => n + v * v, 0) / mid.length) / (0.5 * 32767 * Math.SQRT1_2);
};

describe.each([48000, 44100, 96000])('%i Hz auf 16 kHz', (rate) => {
  it('Länge stimmt, Sprache bleibt unverändert', () => {
    expect(to16k([tone(1000, rate)], rate)).toHaveLength(8000);
    for (const hz of [150, 1000, 3000, 5000, 6000]) expect(level(to16k([tone(hz, rate)], rate))).toBeCloseTo(1, 1);
  });

  it('Töne über 8 kHz verschwinden, statt als tiefere Störung aufzutauchen', () => {
    for (const hz of [8500, 9000, 11000, 14000, 20000]) expect(level(to16k([tone(hz, rate)], rate))).toBeLessThan(0.01);
  });

  it('die Zeit verschiebt sich nicht', () => {
    const out = to16k([tone(1000, rate)], rate);
    const expected = tone(1000, 16000);
    for (let i = 200; i < 7800; i += 97) expect(Math.abs(out[i] / 32767 - expected[i])).toBeLessThan(0.02);
  });
});

it('mischt Stereo, begrenzt zu laute Werte, verträgt leeren Ton und lässt 16 kHz, wie es ist', () => {
  expect(level(to16k([tone(1000), new Float32Array(24000)], 48000))).toBeCloseTo(0.5, 2);
  expect(Math.max(...to16k([new Float32Array(600).fill(2)], 48000))).toBe(32767);
  expect(to16k([new Float32Array(0)], 48000)).toHaveLength(1);
  expect(to16k([Float32Array.of(0, 0.5, -0.5)], 16000)).toEqual(Int16Array.of(0, 16384, -16384));
});

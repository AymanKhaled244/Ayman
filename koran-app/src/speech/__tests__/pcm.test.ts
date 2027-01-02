/// <reference types="jest" />
import {
  muteStart,
  bytesToSamples,
  concatSamples,
  findSplitPoint,
  findWavDataOffset,
  FRAME_SAMPLES,
  frameRms,
  isQuiet,
  msToSamples,
  planChunks,
  silenceThreshold,
  SILENCE_RMS_MIN,
  trailingSilenceMs,
} from '../pcm';

/** Synthetisches Signal: Abschnitte aus [ms, Amplitude] (Sinus 200 Hz bzw. Stille). */
function signal(parts: [number, number][]): Int16Array {
  const total = parts.reduce((n, [ms]) => n + msToSamples(ms), 0);
  const out = new Int16Array(total);
  let at = 0;
  for (const [ms, amp] of parts) {
    const n = msToSamples(ms);
    for (let i = 0; i < n; i++) out[at + i] = Math.round(amp * Math.sin((2 * Math.PI * 200 * (at + i)) / 16000));
    at += n;
  }
  return out;
}

function wavHeader(chunks: [string, number][]): Uint8Array {
  const parts: number[] = [];
  const pushStr = (s: string) => {
    for (const ch of s) parts.push(ch.charCodeAt(0));
  };
  const pushU32 = (v: number) => parts.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255);
  pushStr('RIFF');
  pushU32(0);
  pushStr('WAVE');
  for (const [id, size] of chunks) {
    pushStr(id);
    pushU32(size);
    if (id !== 'data') for (let i = 0; i < size + (size & 1); i++) parts.push(0);
  }
  return Uint8Array.from(parts);
}

describe('findWavDataOffset', () => {
  it('finds data right after a plain fmt chunk (44-byte header)', () => {
    expect(findWavDataOffset(wavHeader([['fmt ', 16], ['data', 0]]))).toBe(44);
  });

  it('skips the iOS FLLR padding chunk (data at 4096)', () => {
    const h = wavHeader([['fmt ', 16], ['FLLR', 4096 - 44 - 8], ['data', 0]]);
    expect(findWavDataOffset(h)).toBe(4096);
  });

  it('handles odd chunk sizes (padding byte)', () => {
    expect(findWavDataOffset(wavHeader([['fmt ', 16], ['LIST', 3], ['data', 0]]))).toBe(44 + 12);
  });

  it('returns null for an incomplete or foreign header', () => {
    expect(findWavDataOffset(new Uint8Array(8))).toBeNull();
    expect(findWavDataOffset(wavHeader([['fmt ', 16]]))).toBeNull();
    const notWav = wavHeader([['data', 0]]);
    notWav[8] = 'X'.charCodeAt(0);
    expect(findWavDataOffset(notWav)).toBeNull();
  });
});

describe('sample helpers', () => {
  it('bytesToSamples reads little-endian signed 16 bit and ignores an odd last byte', () => {
    expect(Array.from(bytesToSamples(Uint8Array.from([0x01, 0x00, 0xff, 0xff, 0x00, 0x80, 0x7f])))).toEqual([
      1, -1, -32768,
    ]);
  });

  it('bytesToSamples reads a view into a larger buffer', () => {
    const file = Uint8Array.from([9, 9, 9, 0x05, 0x00, 0xfb, 0xff]);
    expect(Array.from(bytesToSamples(file.subarray(3)))).toEqual([5, -5]);
  });

  it('concatSamples keeps the data', () => {
    const a = Int16Array.from([1, 2]);
    const b = Int16Array.from([3]);
    expect(Array.from(concatSamples(a, b))).toEqual([1, 2, 3]);
  });
});

describe('silence detection', () => {
  it('frameRms has one value per 20 ms frame', () => {
    expect(frameRms(new Int16Array(FRAME_SAMPLES * 3 + 10)).length).toBe(4);
  });

  it('threshold adapts to the noise floor but stays within bounds', () => {
    expect(silenceThreshold(frameRms(signal([[1000, 0]])))).toBe(SILENCE_RMS_MIN);
    const noisy = signal([[300, 400], [700, 8000]]);
    const thr = silenceThreshold(frameRms(noisy));
    expect(thr).toBeGreaterThan(400);
    expect(thr).toBeLessThan(8000 / Math.SQRT2);
  });

  it('trailing silence and quiet passages', () => {
    const s = frameRms(signal([[1000, 6000], [600, 0]]));
    expect(trailingSilenceMs(s, 300)).toBeCloseTo(600, -2);
    expect(trailingSilenceMs(frameRms(signal([[500, 6000]])), 300)).toBe(0);
    expect(isQuiet(frameRms(signal([[800, 50]])), 300)).toBe(true);
    expect(isQuiet(s, 300)).toBe(false);
  });

  it('findSplitPoint cuts in the middle of the latest pause', () => {
    const s = signal([[2000, 6000], [400, 0], [3000, 6000], [400, 0], [3000, 6000]]);
    const split = findSplitPoint(frameRms(s), msToSamples(1000), s.length - msToSamples(1000), 300);
    // Zweite Pause: 5400–5800 ms → Mitte bei ~5600 ms
    expect(split / 16).toBeGreaterThan(5400);
    expect(split / 16).toBeLessThan(5800);
    expect(split % FRAME_SAMPLES).toBe(0);
  });

  it('findSplitPoint falls back to the quietest frame without a pause', () => {
    const s = signal([[3000, 6000], [100, 1500], [3000, 6000]]);
    const split = findSplitPoint(frameRms(s), msToSamples(1000), s.length - msToSamples(1000), 300);
    expect(split / 16).toBeGreaterThanOrEqual(2980);
    expect(split / 16).toBeLessThanOrEqual(3100);
  });
});

describe('planChunks', () => {
  const tone = (ms: number, amp: number) => {
    const n = msToSamples(ms);
    const a = new Int16Array(n);
    for (let i = 0; i < n; i++) a[i] = Math.round(amp * Math.sin(i / 3));
    return a;
  };
  const join = (...parts: Int16Array[]) => {
    const out = new Int16Array(parts.reduce((s, p) => s + p.length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  };

  it('lässt kurze Aufnahmen ganz', () => {
    expect(planChunks(tone(20_000, 3000))).toEqual([[0, msToSamples(20_000)]]);
  });

  it('schneidet in der Pause und hält jedes Stück ≤ 28 s', () => {
    const s = join(tone(18_000, 3000), tone(1_000, 0), tone(25_000, 3000));
    const chunks = planChunks(s);
    expect(chunks.length).toBe(2);
    const cut = chunks[0][1];
    expect(cut).toBeGreaterThan(msToSamples(18_000));
    expect(cut).toBeLessThan(msToSamples(19_000));
    expect(chunks[1]).toEqual([cut, s.length]);
  });

  it('zerlegt ganz ohne Pause trotzdem lückenlos in Stücke ≤ 28 s', () => {
    const s = tone(95_000, 3000);
    const chunks = planChunks(s);
    expect(chunks[0][0]).toBe(0);
    expect(chunks[chunks.length - 1][1]).toBe(s.length);
    for (let i = 0; i < chunks.length; i++) {
      const [a, b] = chunks[i];
      expect(b - a).toBeLessThanOrEqual(msToSamples(28_000));
      if (i > 0) expect(a).toBe(chunks[i - 1][1]);
    }
  });
});

describe('muteStart', () => {
  it('silences only the beginning, also when it arrives in pieces', () => {
    const loud = new Int16Array(16000).fill(1000);
    const out = muteStart(loud, 500);
    expect([out[7999], out[8000], loud[0]]).toEqual([0, 1000, 1000]);
    const second = muteStart(loud.slice(0, 4000), 500, 6000);
    expect([second[1999], second[2000]]).toEqual([0, 1000]);
    expect(muteStart(loud, 500, 8000)).toBe(loud);
  });
});

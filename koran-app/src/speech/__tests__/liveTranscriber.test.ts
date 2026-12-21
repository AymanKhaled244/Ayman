/// <reference types="jest" />
import { LiveTranscriber, type LiveTranscriberDeps } from '../liveTranscriber';
import { frameRms, msToSamples, samplesToMs } from '../pcm';

/**
 * Simuliertes Audio: jedes „Wort“ ist ein Ton mit eigener Lautstärke
 * (Wort k → Amplitude 2000 + 1000·k), Pausen sind Stille. Die simulierte Erkennung
 * liest die Wörter aus den Lautstärken zurück – so lässt sich genau prüfen, welcher
 * Abschnitt erkannt wurde.
 */
const amp = (k: number) => 2000 + 1000 * k;

function audio(parts: Array<number | [number, number]>): Int16Array {
  // Zahl k = Wort k (400 ms), [ms, 0] = Pause
  const chunks = parts.map((p) => {
    const [ms, a] = typeof p === 'number' ? [400, amp(p)] : p;
    const n = msToSamples(ms);
    const out = new Int16Array(n);
    for (let i = 0; i < n; i++) out[i] = Math.round(a * Math.sin((2 * Math.PI * 200 * i) / 16000));
    return out;
  });
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Int16Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

function recognize(samples: Int16Array): string {
  const words: string[] = [];
  let last = -1;
  for (const r of frameRms(samples)) {
    const k = Math.round((r * Math.SQRT2 - 2000) / 1000);
    if (r < 500 || k < 0) {
      last = -1;
      continue;
    }
    if (k !== last) words.push(`w${k}`);
    last = k;
  }
  return words.join(' ');
}

interface Harness {
  deps: LiveTranscriberDeps;
  feed(samples: Int16Array): void;
  calls: number[]; // Länge jedes erkannten Abschnitts in ms
}

function harness(costMs = 200): Harness {
  const queue: Int16Array[] = [];
  let clock = 0;
  const calls: number[] = [];
  return {
    calls,
    feed: (s) => queue.push(s),
    deps: {
      readNew: async () => queue.shift() ?? new Int16Array(0),
      transcribe: async (samples) => {
        calls.push(Math.round(samplesToMs(samples.length)));
        clock += costMs;
        return recognize(samples);
      },
      now: () => clock,
    },
  };
}

describe('LiveTranscriber', () => {
  it('commits at a pause and then only transcribes the new audio', async () => {
    const h = harness();
    const lt = new LiveTranscriber(h.deps);
    h.feed(audio([1, 2, 3, 4, 5, 6, 7, [700, 0]]));
    const s1 = await lt.step();
    expect(s1.transcript).toBe('w1 w2 w3 w4 w5 w6 w7');
    expect(lt.tailMs).toBe(0); // festgeschrieben
    h.feed(audio([8, 9, 10, 11, 12]));
    const s2 = await lt.step();
    expect(s2.transcript).toBe('w1 w2 w3 w4 w5 w6 w7 w8 w9 w10 w11 w12');
    expect(h.calls[1]).toBe(2000); // nur der neue Teil
  });

  it('keeps the open tail growing until a pause, re-transcribing it', async () => {
    const h = harness();
    const lt = new LiveTranscriber(h.deps);
    h.feed(audio([1, 2, 3, 4, 5]));
    expect((await lt.step()).transcript).toBe('w1 w2 w3 w4 w5');
    h.feed(audio([6, 7, 8, 9, 10]));
    const s = await lt.step();
    expect(s.transcript).toBe('w1 w2 w3 w4 w5 w6 w7 w8 w9 w10');
    expect(h.calls).toEqual([2000, 4000]);
  });

  it('cuts a long tail without pauses at the quietest point and loses no words', async () => {
    const h = harness();
    const lt = new LiveTranscriber(h.deps, { maxTailMs: 6000 });
    const words = Array.from({ length: 20 }, (_, i) => i + 1);
    // 20 Wörter ohne echte Pause (nur 60-ms-Senken zwischen Wörtern, wie zwischen
    // Silben), ~9 s, in 2-s-Stücken
    const all = audio(words.flatMap((k): Array<number | [number, number]> => [k, [60, 300]]));
    for (let at = 0; at < all.length; at += msToSamples(2000)) h.feed(all.slice(at, at + msToSamples(2000)));
    let last = '';
    for (let i = 0; i < 5; i++) last = (await lt.step()).transcript;
    expect(last).toBe(words.map((k) => `w${k}`).join(' '));
    expect(lt.tailMs).toBeLessThan(6000);
    expect(Math.max(...h.calls)).toBeLessThanOrEqual(6000);
  });

  it('skips recognition when the new audio is only silence', async () => {
    const h = harness();
    const lt = new LiveTranscriber(h.deps, { commitMinMs: 60000 });
    h.feed(audio([1, 2, 3]));
    await lt.step();
    h.feed(audio([[300, 0]]));
    const s = await lt.step();
    expect(s.processingMs).toBe(0);
    expect(s.transcript).toBe('w1 w2 w3');
    expect(h.calls).toHaveLength(1);
  });

  it('pure silence / noise is dropped without text', async () => {
    const h = harness();
    const lt = new LiveTranscriber(h.deps);
    h.feed(audio([[3500, 0]]));
    const s = await lt.step();
    expect(s.transcript).toBe('');
    expect(h.calls).toHaveLength(0);
    expect(lt.tailMs).toBe(0);
  });

  it('reports tooSlow after two steps slower than the step budget (first run exempt)', async () => {
    const h = harness(3500); // 3,5 s Rechenzeit je Schritt, erlaubt sind 3 s
    const lt = new LiveTranscriber(h.deps, { commitMinMs: 60000, maxTailMs: 60000 });
    for (let i = 0; i < 2; i++) {
      h.feed(audio([1, 2, 3, 4, 5]));
      await lt.step();
      expect(lt.tooSlow).toBe(false);
    }
    h.feed(audio([1, 2, 3, 4, 5]));
    const s = await lt.step();
    expect(s.slow).toBe(true);
    expect(lt.tooSlow).toBe(true);
  });

  it('a saturated loop is still detected (new audio grows with the processing time)', async () => {
    const h = harness(4000);
    const lt = new LiveTranscriber(h.deps, { commitMinMs: 60000, maxTailMs: 60000 });
    // Jeder Schritt bekommt so viel neues Audio, wie der vorige gerechnet hat (4 s).
    for (let i = 0; i < 3; i++) {
      h.feed(audio([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
      await lt.step();
    }
    expect(lt.tooSlow).toBe(true);
  });

  it('a fast device never becomes tooSlow, and one slow step is forgiven', async () => {
    let cost = 300;
    const h = harness();
    const deps = { ...h.deps };
    let clock = 0;
    deps.now = () => clock;
    deps.transcribe = async (s) => {
      clock += cost;
      return recognize(s);
    };
    const lt = new LiveTranscriber(deps, { commitMinMs: 60000, maxTailMs: 60000 });
    for (let i = 0; i < 6; i++) {
      cost = i === 3 ? 4000 : 300;
      h.feed(audio([1, 2, 3, 4, 5]));
      await lt.step();
      expect(lt.tooSlow).toBe(false);
    }
  });
});

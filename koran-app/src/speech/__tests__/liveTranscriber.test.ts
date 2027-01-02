import type { AcousticFrames } from '@/recitation/acoustic/alignAcoustic';
import type { AlignmentResult } from '@/types';

import { LiveTranscriber, type LiveStepResult, type LiveTranscriberDeps } from '../liveTranscriber';
import { frameRms, msToSamples, samplesToMs } from '../pcm';

/**
 * Simuliertes Audio: jedes „Wort“ ist ein Ton mit eigener Lautstärke
 * (Wort k → Amplitude 2000 + 1000·k), Pausen sind Stille. Das simulierte Modell
 * liest die Wörter aus den Lautstärken zurück, der simulierte Abgleich reiht sie auf –
 * so lässt sich genau prüfen, welcher Abschnitt angehört wurde.
 */
const amp = (k: number) => 2000 + 1000 * k;

function audio(parts: (number | [number, number])[]): Int16Array {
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

/** Ein Rahmen je Wort, die Wortnummer steht in `scores`. */
function recognize(samples: Int16Array): AcousticFrames {
  const words: number[] = [];
  let last = -1;
  for (const r of frameRms(samples)) {
    const k = Math.round((r * Math.SQRT2 - 2000) / 1000);
    if (r < 500 || k < 0) {
      last = -1;
      continue;
    }
    if (k !== last) words.push(k);
    last = k;
  }
  return { frames: words.length, scores: Float32Array.from(words), onsets: new Uint8Array(words.length) };
}

const text = (step: LiveStepResult) => step.evaluation?.words.map((w) => w.display).join(' ');

interface Harness {
  deps: LiveTranscriberDeps;
  feed(samples: Int16Array): void;
  calls: number[]; // Länge jedes angehörten Abschnitts in ms
  cuts: boolean[]; // je Festschreiben: mitten im Redefluss?
}

function harness(costMs = 200): Harness {
  const queue: Int16Array[] = [];
  let clock = 0;
  const calls: number[] = [];
  const cuts: boolean[] = [];
  const committed: number[] = [];
  return {
    calls,
    cuts,
    feed: (s) => queue.push(s),
    deps: {
      readNew: async () => queue.shift() ?? new Int16Array(0),
      hear: async (samples) => {
        calls.push(Math.round(samplesToMs(samples.length)));
        clock += costMs;
        return recognize(samples);
      },
      aligner: {
        commit: (heard, cut) => {
          committed.push(...heard.scores);
          cuts.push(cut);
        },
        align: async (tail): Promise<AlignmentResult> => {
          const heard = [...committed, ...(tail?.scores ?? [])];
          const words = heard.map((k, i) => ({ surah: 1, verse: 1, wordIndex: i, display: `w${k}`, status: 'correct' as const }));
          return { words, extraWords: [], recitedCount: words.length, correctCount: words.length };
        },
      },
      now: () => clock,
    },
  };
}

describe('LiveTranscriber', () => {
  it('commits at a pause and then only listens to the new audio', async () => {
    const h = harness();
    const lt = new LiveTranscriber(h.deps);
    h.feed(audio([1, 2, 3, 4, 5, 6, 7, [700, 0]]));
    const s1 = await lt.step();
    expect(text(s1)).toBe('w1 w2 w3 w4 w5 w6 w7');
    expect(lt.tailMs).toBe(0); // festgeschrieben
    h.feed(audio([8, 9, 10, 11, 12]));
    const s2 = await lt.step();
    expect(text(s2)).toBe('w1 w2 w3 w4 w5 w6 w7 w8 w9 w10 w11 w12');
    expect(h.calls[1]).toBe(2000); // nur der neue Teil
    expect(h.cuts).toEqual([false]);
  });

  it('keeps the open tail growing until a pause, listening to it again', async () => {
    const h = harness();
    const lt = new LiveTranscriber(h.deps);
    h.feed(audio([1, 2, 3, 4, 5]));
    expect(text(await lt.step())).toBe('w1 w2 w3 w4 w5');
    h.feed(audio([6, 7, 8, 9, 10]));
    const s = await lt.step();
    expect(text(s)).toBe('w1 w2 w3 w4 w5 w6 w7 w8 w9 w10');
    expect(h.calls).toEqual([2000, 4000]);
  });

  it('cuts a long tail without pauses at the quietest point and loses no words', async () => {
    const h = harness();
    const lt = new LiveTranscriber(h.deps, { maxTailMs: 6000 });
    const words = Array.from({ length: 20 }, (_, i) => i + 1);
    // 20 Wörter ohne echte Pause (nur 60-ms-Senken zwischen Wörtern, wie zwischen
    // Silben), ~9 s, in 2-s-Stücken
    const all = audio(words.flatMap((k): (number | [number, number])[] => [k, [60, 300]]));
    for (let at = 0; at < all.length; at += msToSamples(2000)) h.feed(all.slice(at, at + msToSamples(2000)));
    let last = '';
    for (let i = 0; i < 5; i++) last = text(await lt.step()) ?? '';
    expect(last).toBe(words.map((k) => `w${k}`).join(' '));
    expect(lt.tailMs).toBeLessThan(6000);
    expect(Math.max(...h.calls)).toBeLessThanOrEqual(6000);
    expect(h.cuts).toContain(true);
  });

  it('skips recognition when the new audio is only silence', async () => {
    const h = harness();
    const lt = new LiveTranscriber(h.deps, { commitMinMs: 60000 });
    h.feed(audio([1, 2, 3]));
    await lt.step();
    h.feed(audio([[300, 0]]));
    const s = await lt.step();
    expect(s.processingMs).toBe(0);
    expect(text(s)).toBe('w1 w2 w3');
    expect(h.calls).toHaveLength(1);
  });

  it('pure silence / noise is dropped without a result', async () => {
    const h = harness();
    const lt = new LiveTranscriber(h.deps);
    h.feed(audio([[3500, 0]]));
    const s = await lt.step();
    expect(s.evaluation).toBeNull();
    expect(h.calls).toHaveLength(0);
    expect(lt.tailMs).toBe(0);
  });

  it('shortens the tail after two slow steps and reports tooSlow only when that did not help', async () => {
    const h = harness(3500); // 3,5 s Rechenzeit je Schritt, erlaubt sind 3 s
    const lt = new LiveTranscriber(h.deps, { commitMinMs: 60000, maxTailMs: 60000 });
    for (let i = 0; i < 4; i++) {
      h.feed(audio([1, 2, 3, 4, 5]));
      await lt.step();
      expect(lt.tooSlow).toBe(false);
    }
    h.feed(audio([1, 2, 3, 4, 5]));
    await lt.step();
    expect(lt.tooSlow).toBe(true);
  });

  it('a saturated loop is still detected (new audio grows with the processing time)', async () => {
    const h = harness(4000);
    const lt = new LiveTranscriber(h.deps, { commitMinMs: 60000, maxTailMs: 60000 });
    // Jeder Schritt bekommt so viel neues Audio, wie der vorige gerechnet hat (4 s).
    for (let i = 0; i < 5; i++) {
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
    deps.hear = async (s) => {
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

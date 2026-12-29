/**
 * Aufruf der beiden Aussprache-Modelle: Ton → Merkmale → Modell → log-Wahrscheinlichkeiten je Laut.
 * Das Rechnen selbst (ONNX Runtime) wird hineingereicht, deshalb gilt der Code für App, Testseite und Werkzeuge.
 */
import { PCM_SAMPLE_RATE } from '@/speech/pcm';

import type { EarHeard } from './ctc';
import { kaldiFbank, whisperMel, type Features } from './earFeatures';
import type { Ears } from './verdict';

/** Rechnet ein Modell; Ausgabe [frames][classes]. */
export type RunEar = (features: Features) => Promise<{ frames: number; classes: number; logProbs: Float32Array }>;

/** Tilawa braucht etwas Stille davor und danach, damit das erste und letzte Wort ganz gehört werden. */
const TILAWA_LEAD = 3200;
const TILAWA_TAIL = 16_000;

/** Tajweed-v2 hört höchstens 30 s: längerer Ton in Fenstern, die sich überlappen, geschnitten in der Mitte der Überlappung. */
const TAJWEED_PAD = 6400;
const WINDOW = 28 * PCM_SAMPLE_RATE;
const OVERLAP = 4 * PCM_SAMPLE_RATE;
const TAJWEED_FRAME_MS = 20;
const framesOf = (samples: number): number => samples / (PCM_SAMPLE_RATE / 1000) / TAJWEED_FRAME_MS;

export function createEars(run: { tilawa: RunEar; tajweed: RunEar }): Ears {
  return {
    async tilawa(pcm) {
      const out = await run.tilawa(await kaldiFbank(pcm, TILAWA_LEAD, TILAWA_TAIL));
      return { ...out, frameMs: 40, startMs: (-TILAWA_LEAD * 1000) / PCM_SAMPLE_RATE };
    },
    async tajweed(pcm) {
      const parts: Float32Array[] = [];
      let classes = 1;
      for (let from = 0; ; from += WINDOW - OVERLAP) {
        const last = from + WINDOW >= pcm.length;
        const out = await run.tajweed(await whisperMel(pcm, from, Math.min(pcm.length, from + WINDOW), TAJWEED_PAD));
        classes = out.classes;
        const pad = framesOf(TAJWEED_PAD);
        const first = Math.min(out.frames - pad, pad + (from > 0 ? framesOf(OVERLAP / 2) : 0));
        const end = last ? out.frames - pad : pad + framesOf(WINDOW - OVERLAP / 2);
        parts.push(out.logProbs.slice(first * classes, Math.max(first, end) * classes));
        if (last) break;
      }
      const logProbs = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
      let at = 0;
      for (const p of parts) {
        logProbs.set(p, at);
        at += p.length;
      }
      return { frames: logProbs.length / classes, classes, logProbs, frameMs: TAJWEED_FRAME_MS, startMs: 0 } satisfies EarHeard;
    },
  };
}

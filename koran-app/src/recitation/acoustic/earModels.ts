/**
 * Aufruf der Aussprache-Modelle: Ton → Merkmale → Modell → log-Wahrscheinlichkeiten je Laut.
 * Das Rechnen selbst (ONNX Runtime) wird hineingereicht, deshalb gilt der Code für App, Testseite und Werkzeuge.
 */
import { PCM_SAMPLE_RATE } from '@/speech/pcm';

import type { EarHeard, Heard } from './ctc';
import { kaldiFbank, muaalemMel, whisperMel, type Features } from './earFeatures';
import type { EarName } from './ears';
import type { Ears } from './verdict';

/** Rechnet ein Modell; Ausgabe [frames][classes]. */
export type RunEar = (features: Features) => Promise<Heard>;

/** Tilawa braucht etwas Stille davor und danach, damit das erste und letzte Wort ganz gehört werden. */
const TILAWA_LEAD = 3200;
const TILAWA_TAIL = 16_000;
/** Ebenso Tajweed-v2 (davor und danach) und Muaalem (nur danach). */
const TAJWEED_PAD = 6400;
const MUAALEM_TAIL = 9600;

interface Windowed {
  frameMs: number;
  /** So viele Sekunden hört das Modell höchstens am Stück. */
  seconds: number;
  /** Stille vor dem Ton in Samples, deren Rahmen wieder wegfallen */
  lead: number;
  hear: (from: number, to: number) => Promise<Heard>;
}

/** Fenster überlappen sich, geschnitten wird in der Mitte der Überlappung. */
const OVERLAP = 4 * PCM_SAMPLE_RATE;

async function inWindows(samples: number, { frameMs, seconds, lead, hear }: Windowed): Promise<EarHeard> {
  const window = seconds * PCM_SAMPLE_RATE;
  const framesOf = (n: number): number => Math.round(n / (PCM_SAMPLE_RATE / 1000) / frameMs);
  const parts: Float32Array[] = [];
  let classes = 1;
  for (let from = 0; ; from += window - OVERLAP) {
    const last = from + window >= samples;
    const to = Math.min(samples, from + window);
    const out = await hear(from, to);
    classes = out.classes;
    const first = framesOf(lead) + (from > 0 ? framesOf(OVERLAP / 2) : 0);
    const end = framesOf(lead) + (last ? framesOf(to - from) : framesOf(window - OVERLAP / 2));
    parts.push(out.logProbs.slice(Math.min(first, out.frames) * classes, Math.min(Math.max(first, end), out.frames) * classes));
    if (last) break;
  }
  const logProbs = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    logProbs.set(p, at);
    at += p.length;
  }
  return { frames: logProbs.length / classes, classes, logProbs, frameMs, startMs: 0 };
}

export function createEars(run: Record<EarName, RunEar>): Ears {
  return {
    muaalem: (pcm) =>
      inWindows(pcm.length + MUAALEM_TAIL, {
        frameMs: 40,
        seconds: 30, // hört beliebig viel, aber kurze Fenster sparen Speicher
        lead: 0,
        hear: async (from, to) => run.muaalem(await muaalemMel(pcm, from, Math.min(pcm.length, to), MUAALEM_TAIL)),
      }),
    tajweed: (pcm) =>
      inWindows(pcm.length, {
        frameMs: 20,
        seconds: 28, // Whisper-Bauart: höchstens 30 s
        lead: TAJWEED_PAD,
        hear: async (from, to) => run.tajweed(await whisperMel(pcm, from, to, TAJWEED_PAD)),
      }),
    async tilawa(pcm) {
      const out = await run.tilawa(await kaldiFbank(pcm, TILAWA_LEAD, TILAWA_TAIL));
      return { ...out, frameMs: 40, startMs: (-TILAWA_LEAD * 1000) / PCM_SAMPLE_RATE };
    },
  };
}

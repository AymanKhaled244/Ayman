/**
 * Wann in der Aufnahme wurde ein Wort gesagt? Die Erkennung zählt Rahmen in Ton ohne Stille, der in Stücke
 * geteilt wurde (`recognize.ts`). Zum Anhören der eigenen Stelle braucht es die Zeit in der ganzen Aufnahme.
 */
import { FRAME_SAMPLES, samplesToMs } from '@/speech/pcm';
import type { TimeSpan } from '@/types';

import type { FrameSpan } from './alignAcoustic';
import { SAMPLES_PER_FRAME } from './recheck';

/** Woher ein angehörtes Stück stammt. */
export interface HeardFrom {
  /** Sample in der Aufnahme, an dem das Stück beginnt */
  start: number;
  /** je 20-ms-Rahmen des Stücks: 1 = blieb beim Kürzen der Stille stehen */
  kept: Uint8Array;
  /** so viele Rahmen (40 ms) hat das Modell für das Stück geliefert */
  audio: { frames: number };
}

/** 20-ms-Rahmen je Rahmen des Modells */
const KEPT_PER_FRAME = SAMPLES_PER_FRAME / FRAME_SAMPLES;

/** Rahmen-Bereiche der aneinandergehängten Stücke → Zeiten in der Aufnahme. Ohne Bereich bleibt es `null`. */
export function originalTimes(spans: readonly (FrameSpan | null)[], parts: readonly HeardFrom[]): (TimeSpan | null)[] {
  const heard: { start: number; frames: number; places: number[] }[] = [];
  for (const { start, kept, audio } of parts) {
    const places: number[] = [];
    kept.forEach((keep, i) => keep && places.push(i));
    if (places.length > 0 && audio.frames > 0) heard.push({ start, frames: audio.frames, places });
  }
  if (heard.length === 0) return spans.map(() => null);

  /** Sample in der Aufnahme: der `half`-te 20-ms-Rahmen im Rahmen des Modells, `edge` 1 = sein Ende. */
  const at = (frame: number, half: number, edge: 0 | 1): number => {
    let part = 0;
    let rest = frame;
    while (part < heard.length - 1 && rest >= heard[part].frames) rest -= heard[part++].frames;
    const { start, places } = heard[part];
    return start + (places[Math.min(places.length - 1, rest * KEPT_PER_FRAME + half)] + edge) * FRAME_SAMPLES;
  };
  return spans.map(
    (span) =>
      span && {
        startMs: samplesToMs(at(span.from, 0, 0)),
        // Ende des letzten Rahmens, nicht Anfang des nächsten: Dazwischen kann eine lange Pause liegen.
        endMs: samplesToMs(at(Math.max(span.from, span.to - 1), KEPT_PER_FRAME - 1, 1)),
      },
  );
}

/**
 * Kürzt Stille, bevor das Buchstaben-Modell zuhört. Das Modell normiert jede Frequenz über das
 * ganze Stück; je 2 s Stille um einen kurzen Vers ließen im Test 38 % statt 10 % der Wörter unerkannt,
 * nach dem Kürzen 7 % (tools/model/acoustic-test/README.md).
 */
import { FRAME_SAMPLES, frameRms } from '@/speech/pcm';

/** So viele 20-ms-Rahmen Stille bleiben vor und nach jedem Ton stehen. */
const KEEP_FRAMES = 5;
/** Stille = leiser als 2 % der lautesten Stelle, mindestens aber RMS 30. */
const RELATIVE_LEVEL = 0.02;
const MIN_LEVEL = 30;

export function cutSilence(samples: Int16Array): Int16Array {
  return cutSilenceKeeping(samples).pcm;
}

/** Wie `cutSilence`; `kept` sagt je 20-ms-Rahmen, ob er stehen blieb (für die Zeit in der Aufnahme). */
export function cutSilenceKeeping(samples: Int16Array): { pcm: Int16Array; kept: Uint8Array } {
  const rms = frameRms(samples);
  let peak = 0;
  for (let i = 0; i < rms.length; i++) peak = Math.max(peak, rms[i]);
  const threshold = Math.max(MIN_LEVEL, peak * RELATIVE_LEVEL);
  const keep = new Uint8Array(rms.length);
  for (let i = 0; i < rms.length; i++) {
    if (rms[i] >= threshold) keep.fill(1, Math.max(0, i - KEEP_FRAMES), i + KEEP_FRAMES + 1);
  }
  const out = new Int16Array(samples.length);
  let length = 0;
  for (let i = 0; i < keep.length; i++) {
    if (!keep[i]) continue;
    const frame = samples.subarray(i * FRAME_SAMPLES, (i + 1) * FRAME_SAMPLES);
    out.set(frame, length);
    length += frame.length;
  }
  return { pcm: out.slice(0, length), kept: keep };
}

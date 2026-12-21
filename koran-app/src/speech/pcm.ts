/**
 * Reine Hilfsfunktionen für rohes PCM-Audio (16 kHz, mono, 16 bit, little-endian).
 * Keine nativen Abhängigkeiten – vollständig mit Jest testbar.
 */

/** Abtastrate, die whisper.cpp erwartet (und in der wir aufnehmen). */
export const PCM_SAMPLE_RATE = 16000;
/** Länge eines Analyse-Rahmens für die Stille-Erkennung (20 ms). */
export const FRAME_SAMPLES = 320;

export function msToSamples(ms: number): number {
  return Math.round((ms * PCM_SAMPLE_RATE) / 1000);
}

export function samplesToMs(samples: number): number {
  return (samples * 1000) / PCM_SAMPLE_RATE;
}

function fourCC(bytes: Uint8Array, at: number): string {
  return String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
}

function readU32LE(bytes: Uint8Array, at: number): number {
  return (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0;
}

/**
 * Byte-Position, an der die PCM-Daten einer (evtl. noch wachsenden) WAV-Datei
 * beginnen, oder `null`, wenn der Kopf (noch) nicht vollständig vorliegt.
 *
 * iOS (AVAudioRecorder) schreibt vor dem `data`-Block einen Füllblock (`FLLR`), so
 * dass die Daten meist bei 4096 beginnen. Während der Aufnahme steht im `data`-Block
 * oft noch Größe 0 – deshalb wird die Größe ignoriert und bis zum Dateiende gelesen.
 */
export function findWavDataOffset(header: Uint8Array): number | null {
  if (header.length < 12) return null;
  if (fourCC(header, 0) !== 'RIFF' || fourCC(header, 8) !== 'WAVE') return null;
  let pos = 12;
  while (pos + 8 <= header.length) {
    const id = fourCC(header, pos);
    if (id === 'data') return pos + 8;
    const size = readU32LE(header, pos + 4);
    // Blöcke sind auf gerade Längen aufgefüllt.
    pos += 8 + size + (size & 1);
  }
  return null;
}

/** Hängt zwei Sample-Puffer aneinander (neuer Puffer). */
export function concatSamples(a: Int16Array, b: Int16Array): Int16Array {
  if (a.length === 0) return b;
  if (b.length === 0) return a;
  const out = new Int16Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

/** Bytes (little-endian) → Int16-Samples. Ein ungerades letztes Byte wird ignoriert. */
export function bytesToSamples(bytes: Uint8Array): Int16Array {
  const count = bytes.length >> 1;
  const out = new Int16Array(count);
  for (let i = 0; i < count; i++) {
    const v = bytes[2 * i] | (bytes[2 * i + 1] << 8);
    out[i] = v >= 0x8000 ? v - 0x10000 : v;
  }
  return out;
}

/** Samples → eigener ArrayBuffer (für whisper.rn `transcribeData`). */
export function samplesToArrayBuffer(samples: Int16Array): ArrayBuffer {
  const copy = new Int16Array(samples.length);
  copy.set(samples);
  return copy.buffer;
}

/** RMS je 20-ms-Rahmen (ein angefangener Rest-Rahmen zählt mit). */
export function frameRms(samples: Int16Array, frame = FRAME_SAMPLES): Float32Array {
  const frames = Math.ceil(samples.length / frame);
  const out = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const start = f * frame;
    const end = Math.min(samples.length, start + frame);
    let sum = 0;
    for (let i = start; i < end; i++) sum += samples[i] * samples[i];
    out[f] = Math.sqrt(sum / Math.max(1, end - start));
  }
  return out;
}

/** Untere/obere Grenze der Stille-Schwelle (Int16-RMS). */
export const SILENCE_RMS_MIN = 120;
export const SILENCE_RMS_MAX = 1500;

/**
 * Adaptive Stille-Schwelle: das 3-Fache des Grundrauschens (10-%-Quantil der
 * Rahmen), begrenzt auf [SILENCE_RMS_MIN, SILENCE_RMS_MAX].
 */
export function silenceThreshold(rms: Float32Array): number {
  if (rms.length === 0) return SILENCE_RMS_MIN;
  const sorted = Array.from(rms).sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.1)];
  return Math.min(SILENCE_RMS_MAX, Math.max(SILENCE_RMS_MIN, floor * 3));
}

/** Ist im ganzen Abschnitt nur Stille? (z. B. um eine Erkennung zu sparen) */
export function isAllSilence(samples: Int16Array, threshold: number): boolean {
  const rms = frameRms(samples);
  for (let i = 0; i < rms.length; i++) if (rms[i] > threshold) return false;
  return true;
}

/** Länge der Stille am Ende des Puffers in ms. */
export function trailingSilenceMs(samples: Int16Array, threshold: number): number {
  const rms = frameRms(samples);
  let n = 0;
  for (let i = rms.length - 1; i >= 0 && rms[i] <= threshold; i--) n++;
  return Math.min(samplesToMs(samples.length), samplesToMs(n * FRAME_SAMPLES));
}

/**
 * Bester Schnittpunkt (Sample-Index) zwischen `minSample` und `maxSample`:
 * die Mitte der spätesten Stille-Strecke von mindestens `minSilenceMs`. Gibt es
 * keine, der leiseste Rahmen im Bereich (Atempause, Ende eines Madd). Ergebnis
 * ist immer ein Vielfaches der Rahmenlänge.
 */
export function findSplitPoint(
  samples: Int16Array,
  minSample: number,
  maxSample: number,
  threshold: number,
  minSilenceMs = 250,
): number {
  const rms = frameRms(samples);
  const first = Math.max(0, Math.ceil(minSample / FRAME_SAMPLES));
  const last = Math.min(rms.length - 1, Math.floor(maxSample / FRAME_SAMPLES) - 1);
  if (last < first) return Math.max(0, Math.min(samples.length, maxSample));
  const minFrames = Math.max(1, Math.round(msToSamples(minSilenceMs) / FRAME_SAMPLES));

  let runEnd = -1;
  for (let f = last; f >= first; f--) {
    if (rms[f] <= threshold) {
      if (runEnd < 0) runEnd = f;
      if (runEnd - f + 1 >= minFrames && (f === first || rms[f - 1] > threshold)) {
        return Math.floor((f + runEnd + 1) / 2) * FRAME_SAMPLES;
      }
    } else {
      runEnd = -1;
    }
  }

  let best = first;
  for (let f = first + 1; f <= last; f++) if (rms[f] < rms[best]) best = f;
  return best * FRAME_SAMPLES;
}

/** Web-Fassung von `liveAudio.ts`: liest die laufende Aufnahme aus dem Speicher oder eine fertige WAV-Datei (blob:). */
import { bytesToSamples, findWavDataOffset } from './pcm';
import { runningParts } from './web/live';

export interface GrowingWavReader {
  readNew(): Promise<Int16Array>;
  close(): void;
}

function concat(parts: readonly Int16Array[]): Int16Array {
  const all = new Int16Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}

export function createGrowingWavReader(uri: string): GrowingWavReader {
  const live = runningParts(uri);
  let next = 0;
  let closed = false;
  return {
    async readNew() {
      if (closed) return new Int16Array(0);
      if (live) {
        const fresh = live.slice(next);
        next += fresh.length;
        return concat(fresh);
      }
      if (next > 0) return new Int16Array(0);
      next = 1;
      const bytes = new Uint8Array(await (await fetch(uri)).arrayBuffer());
      const offset = findWavDataOffset(bytes);
      return offset === null ? new Int16Array(0) : bytesToSamples(bytes.subarray(offset, offset + ((bytes.length - offset) & ~1)));
    },
    close() {
      closed = true;
    },
  };
}

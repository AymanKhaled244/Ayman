/**
 * Liest eine WAV-Datei, während noch hineingeschrieben wird (iOS: AVAudioRecorder über
 * expo-audio, Android: `quran-ear`).
 *
 * Warum so und nicht mit `useAudioStream` aus expo-audio? Der Stream setzt die
 * iOS-Audiositzung fest auf `.record` – dann kann während der Aufnahme kein Ton
 * abgespielt werden, und das Ende eines Tons würde die Sitzung sogar deaktivieren.
 * Der bewährte Rekorder läuft dagegen in `.playAndRecord`: der sanfte Fehler-Ton
 * spielt mit, ohne die Aufnahme zu stören. Die WAV-Datei wächst während der
 * Aufnahme; wir lesen nur die neuen Bytes (kein erneutes Lesen der ganzen Datei).
 *
 * expo-file-system wird erst bei Bedarf geladen (Jest/Web/Expo Go).
 */
import { bytesToSamples, findWavDataOffset } from './pcm';

type FileSystemModule = typeof import('expo-file-system');
type FileHandle = ReturnType<InstanceType<FileSystemModule['File']>['open']>;

/** So viel Kopf wird gelesen, um den Beginn der Daten zu finden (iOS: 4096 + Block). */
const HEADER_PROBE_BYTES = 8192;
/** Höchstens so viel pro Lesevorgang (≈ 16 s Audio). */
const MAX_READ_BYTES = 512 * 1024;

export interface GrowingWavReader {
  /** Neue Samples seit dem letzten Aufruf (leer, wenn nichts Neues). */
  readNew(): Promise<Int16Array>;
  close(): void;
}

export function createGrowingWavReader(uri: string): GrowingWavReader {
  let handle: FileHandle | null = null;
  let dataOffset: number | null = null;
  let pos = 0;
  let closed = false;

  const open = (): FileHandle => {
    if (!handle) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const fs = require('expo-file-system') as FileSystemModule;
      handle = new fs.File(uri).open(fs.FileMode.ReadOnly);
    }
    return handle;
  };

  return {
    async readNew(): Promise<Int16Array> {
      if (closed) return new Int16Array(0);
      const h = open();
      if (dataOffset === null) {
        h.offset = 0;
        const header = await h.readBytes(HEADER_PROBE_BYTES);
        dataOffset = findWavDataOffset(header);
        if (dataOffset === null) return new Int16Array(0);
        pos = dataOffset;
      }
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        h.offset = pos;
        const bytes = await h.readBytes(MAX_READ_BYTES);
        const even = bytes.length & ~1;
        if (even === 0) break;
        chunks.push(even === bytes.length ? bytes : bytes.subarray(0, even));
        pos += even;
        total += even;
        if (bytes.length < MAX_READ_BYTES) break;
      }
      if (total === 0) return new Int16Array(0);
      const all = chunks.length === 1 ? chunks[0] : new Uint8Array(total);
      if (chunks.length > 1) {
        let at = 0;
        for (const c of chunks) {
          all.set(c, at);
          at += c.length;
        }
      }
      return bytesToSamples(all);
    },
    close() {
      closed = true;
      try {
        handle?.close();
      } catch {
        // ignorieren
      }
      handle = null;
    },
  };
}

/**
 * Download-Ablauf von model.ts mit einem Datei-System im Speicher.
 * Prüft vor allem: Eine halbe oder falsche Datei wird nie "ready".
 */

type Stored = { size: number; sha: string };
type Scenario =
  | { kind: 'ok' }
  | { kind: 'size'; size: number }
  | { kind: 'hash'; sha: string }
  | { kind: 'network'; partial?: number }
  | { kind: 'paused' }
  | { kind: 'hangs' };

const SHA = 'c'.repeat(64);
const SIZE = 1000;
const NAME = 'quran-letters-test.onnx';
const DIR = 'file:///docs/models';
const FINAL = `${DIR}/${NAME}`;
const TEMP = `${FINAL}.download`;

const files = new Map<string, Stored>();
let scenario: Scenario = { kind: 'ok' };
let downloadsStarted = 0;
let mockFreeSpace = 10_000_000_000;

function joinParts(parts: unknown[]): string {
  return parts
    .map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri))
    .map((p, i) => (i === 0 ? p.replace(/\/$/, '') : p.replace(/^\/|\/$/g, '')))
    .join('/');
}

class MockFile {
  uri: string;
  constructor(...parts: unknown[]) {
    this.uri = joinParts(parts);
  }
  get name() {
    return this.uri.split('/').pop() as string;
  }
  get exists() {
    return files.has(this.uri);
  }
  get size() {
    return files.get(this.uri)?.size ?? 0;
  }
  delete() {
    files.delete(this.uri);
  }
  async digest(algorithm: string) {
    if (algorithm !== 'SHA-256') throw new Error('unexpected algorithm');
    const f = files.get(this.uri);
    if (!f) throw new Error('missing');
    return f.sha;
  }
  async move(dest: MockFile) {
    const f = files.get(this.uri);
    if (!f) throw new Error('missing');
    files.delete(this.uri);
    files.set(dest.uri, f);
    this.uri = dest.uri;
  }
  static createDownloadTask(
    _url: string,
    dest: MockFile,
    opts: { onProgress?: (p: { bytesWritten: number; totalBytes: number }) => void },
  ) {
    let cancelled = false;
    return {
      cancel: () => {
        cancelled = true;
      },
      release: () => undefined,
      downloadAsync: async () => {
        downloadsStarted++;
        opts.onProgress?.({ bytesWritten: SIZE / 2, totalBytes: SIZE });
        await new Promise((r) => setTimeout(r, 5));
        if (scenario.kind === 'hangs') return new Promise(() => undefined);
        if (cancelled) throw new Error('AbortError');
        switch (scenario.kind) {
          case 'network':
            if (scenario.partial) files.set(dest.uri, { size: scenario.partial, sha: 'x' });
            throw new Error('The Internet connection appears to be offline.');
          case 'paused':
            return null;
          case 'size':
            files.set(dest.uri, { size: scenario.size, sha: SHA });
            break;
          case 'hash':
            files.set(dest.uri, { size: SIZE, sha: scenario.sha });
            break;
          default:
            files.set(dest.uri, { size: SIZE, sha: SHA });
        }
        opts.onProgress?.({ bytesWritten: SIZE, totalBytes: SIZE });
        return dest;
      },
    };
  }
}

class MockDirectory {
  uri: string;
  constructor(...parts: unknown[]) {
    this.uri = joinParts(parts);
  }
  get exists() {
    return true;
  }
  create() {}
  delete() {}
  list() {
    return [...files.keys()]
      .filter((k) => k.startsWith(this.uri + '/'))
      .map((k) => new MockFile(k));
  }
}

jest.mock('expo-file-system', () => ({
  File: MockFile,
  Directory: MockDirectory,
  Paths: {
    get document() {
      return new MockDirectory('file:///docs');
    },
    get availableDiskSpace() {
      return mockFreeSpace;
    },
  },
}));
jest.mock('../support', () => ({
  isSpeechSupported: () => true,
  unsupportedReason: () => '',
}));
jest.mock('../letterModel', () => ({ releaseModel: jest.fn(async () => undefined) }));
jest.mock('../modelConfig', () => ({
  MODEL: {
    fileName: 'quran-letters-test.onnx',
    url: 'https://example.com/quran-letters-test.onnx',
    sizeBytes: 1000,
    sha256: 'c'.repeat(64),
    displayName: 'Test',
    license: 'CC BY 4.0',
    sourceUrl: 'https://example.com',
  },
}));

import { MESSAGES } from '../modelLogic';
import * as model from '../model';

beforeEach(() => {
  files.clear();
  scenario = { kind: 'ok' };
  downloadsStarted = 0;
  mockFreeSpace = 10_000_000_000;
  model.__resetModelStoreForTests();
});

describe('downloadModel', () => {
  it('Erfolg → ready, Fortschritt 0..1, keine temp-Datei übrig', async () => {
    const progress: number[] = [];
    const state = await model.downloadModel((p) => progress.push(p));
    expect(state).toEqual({ kind: 'ready', path: FINAL });
    expect(files.has(TEMP)).toBe(false);
    expect(files.get(FINAL)).toEqual({ size: SIZE, sha: SHA });
    expect(progress.length).toBeGreaterThan(0);
    expect(progress.every((p) => p >= 0 && p <= 1)).toBe(true);
    expect(progress[progress.length - 1]).toBe(1);
  });

  it('falsche Größe → error, Datei gelöscht, nicht ready', async () => {
    scenario = { kind: 'size', size: SIZE - 1 };
    const state = await model.downloadModel(() => undefined);
    expect(state).toEqual({ kind: 'error', message: MESSAGES.sizeMismatch });
    expect(files.size).toBe(0);
    await expect(model.getModelState()).resolves.toEqual({ kind: 'missing' });
  });

  it('falsche Prüfsumme → error, Datei gelöscht', async () => {
    scenario = { kind: 'hash', sha: 'd'.repeat(64) };
    const state = await model.downloadModel(() => undefined);
    expect(state).toEqual({ kind: 'error', message: MESSAGES.hashMismatch });
    expect(files.size).toBe(0);
  });

  it('kein Netz (auch mit halber Datei) → error, halbe Datei gelöscht, erneut versuchbar', async () => {
    scenario = { kind: 'network', partial: 400 };
    const state = await model.downloadModel(() => undefined);
    expect(state).toEqual({ kind: 'error', message: MESSAGES.network });
    expect(files.size).toBe(0);

    scenario = { kind: 'ok' };
    await expect(model.downloadModel(() => undefined)).resolves.toEqual({ kind: 'ready', path: FINAL });
  });

  it('pausiert/abgebrochen (null) → error interrupted, nie ready', async () => {
    scenario = { kind: 'paused' };
    await expect(model.downloadModel(() => undefined)).resolves.toEqual({
      kind: 'error',
      message: MESSAGES.interrupted,
    });
  });

  it('zu wenig Speicher → error, kein Download', async () => {
    mockFreeSpace = 10;
    const state = await model.downloadModel(() => undefined);
    expect(state.kind).toBe('error');
    expect(state.kind === 'error' && state.message).toMatch(/Speicher/);
    expect(downloadsStarted).toBe(0);
  });

  it('zwei gleichzeitige Aufrufe teilen sich einen Download', async () => {
    const [a, b] = await Promise.all([
      model.downloadModel(() => undefined),
      model.downloadModel(() => undefined),
    ]);
    expect(a).toEqual(b);
    expect(downloadsStarted).toBe(1);
  });

  it('schon fertig → kein neuer Download', async () => {
    files.set(FINAL, { size: SIZE, sha: SHA });
    await expect(model.downloadModel(() => undefined)).resolves.toEqual({ kind: 'ready', path: FINAL });
    expect(downloadsStarted).toBe(0);
  });

  it('cancelDownload → missing', async () => {
    const pending = model.downloadModel(() => undefined);
    model.cancelDownload();
    await expect(pending).resolves.toEqual({ kind: 'missing' });
    expect(files.size).toBe(0);
  });
});

describe('Abbrechen auf Android', () => {
  it('cancelDownload beendet auch einen Download, der sich nie mehr meldet; danach geht es neu', async () => {
    scenario = { kind: 'hangs' };
    const pending = model.downloadModel(() => undefined);
    await new Promise((r) => setTimeout(r, 20));
    model.cancelDownload();
    await expect(pending).resolves.toEqual({ kind: 'missing' });

    scenario = { kind: 'ok' };
    await expect(model.downloadModel(() => undefined)).resolves.toEqual({ kind: 'ready', path: FINAL });
  });
});

describe('getModelState', () => {
  it('halbe temp-Datei nach App-Neustart → missing und aufgeräumt', async () => {
    files.set(TEMP, { size: 123, sha: 'x' });
    await expect(model.getModelState()).resolves.toEqual({ kind: 'missing' });
    expect(files.has(TEMP)).toBe(false);
  });

  it('im Hintergrund fertig gewordene temp-Datei → nach Hash-Prüfung ready', async () => {
    files.set(TEMP, { size: SIZE, sha: SHA });
    await expect(model.getModelState()).resolves.toEqual({ kind: 'ready', path: FINAL });
    expect(files.has(TEMP)).toBe(false);
  });

  it('temp-Datei mit richtiger Größe, aber falschem Hash → missing, gelöscht', async () => {
    files.set(TEMP, { size: SIZE, sha: 'e'.repeat(64) });
    await expect(model.getModelState()).resolves.toEqual({ kind: 'missing' });
    expect(files.size).toBe(0);
  });

  it('alte Modellversion im Ordner wird gelöscht', async () => {
    files.set(FINAL, { size: SIZE, sha: SHA });
    files.set(`${DIR}/quran-whisper-alt.bin`, { size: 5, sha: 'x' });
    await expect(model.getModelState()).resolves.toEqual({ kind: 'ready', path: FINAL });
    expect([...files.keys()]).toEqual([FINAL]);
  });
});

describe('deleteModel', () => {
  it('löscht die Datei → missing', async () => {
    files.set(FINAL, { size: SIZE, sha: SHA });
    await model.deleteModel();
    expect(files.size).toBe(0);
    await expect(model.getModelState()).resolves.toEqual({ kind: 'missing' });
  });
});

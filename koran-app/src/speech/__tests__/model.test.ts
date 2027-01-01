/**
 * Download-Ablauf von model.ts mit einem Datei-System im Speicher.
 * Prüft vor allem: Eine halbe oder falsche Datei wird nie "ready", und geladen wird nur, was fehlt.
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
/** Die beiden Aussprache-Modelle, kleiner als das Buchstaben-Modell */
const EAR_SIZE = 250;
const EARS = [`${DIR}/ear-a.onnx`, `${DIR}/ear-b.onnx`];
const sizeOf = (uri: string): number => (uri.startsWith(FINAL) ? SIZE : EAR_SIZE);

const files = new Map<string, Stored>();
let scenario: Scenario = { kind: 'ok' };
/** gilt nur für diese Datei; `null` = für alle */
let scenarioFor: string | null = null;
let downloads: string[] = [];
const mockExcluded: string[] = [];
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
        const size = sizeOf(dest.uri);
        const target = dest.uri.replace('.download', '');
        const now: Scenario = scenarioFor === null || scenarioFor === target ? scenario : { kind: 'ok' };
        downloads.push(target);
        opts.onProgress?.({ bytesWritten: size / 2, totalBytes: size });
        await new Promise((r) => setTimeout(r, 5));
        if (now.kind === 'hangs') return new Promise(() => undefined);
        if (cancelled) throw new Error('AbortError');
        switch (now.kind) {
          case 'network':
            if (now.partial) files.set(dest.uri, { size: now.partial, sha: 'x' });
            throw new Error('The Internet connection appears to be offline.');
          case 'paused':
            return null;
          case 'size':
            files.set(dest.uri, { size: now.size, sha: SHA });
            break;
          case 'hash':
            files.set(dest.uri, { size, sha: now.sha });
            break;
          default:
            files.set(dest.uri, { size, sha: SHA });
        }
        opts.onProgress?.({ bytesWritten: size, totalBytes: size });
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
jest.mock('../modelConfig', () => {
  const spec = (fileName: string, sizeBytes: number) => ({
    fileName,
    url: `https://example.com/${fileName}`,
    sizeBytes,
    sha256: 'c'.repeat(64),
  });
  const MODEL = spec('quran-letters-test.onnx', 1000);
  return { MODEL, MODELS: [MODEL, spec('ear-a.onnx', 250), spec('ear-b.onnx', 250)] };
});
jest.mock('../../../modules/recording-haptics', () => ({ excludeFromBackup: (uri: string) => mockExcluded.push(uri) }));

import { MESSAGES } from '../modelLogic';
import * as model from '../model';

beforeEach(() => {
  files.clear();
  scenario = { kind: 'ok' };
  scenarioFor = null;
  downloads = [];
  mockExcluded.length = 0;
  mockFreeSpace = 10_000_000_000;
  // eslint-disable-next-line import/namespace -- eslint liest hier die Web-Fassung
  model.__resetModelStoreForTests();
});

/** So sieht der Ordner aus, wenn alles da ist. */
function fill(...uris: string[]): void {
  uris.forEach((uri) => files.set(uri, { size: sizeOf(uri), sha: SHA }));
}

describe('downloadModel', () => {
  it('Erfolg → ready, Fortschritt 0..1, keine temp-Datei übrig', async () => {
    const progress: number[] = [];
    const state = await model.downloadModel((p) => progress.push(p));
    expect(state).toEqual({ kind: 'ready', path: FINAL });
    expect([...files.keys()]).toEqual([FINAL, ...EARS]);
    // Ein einziger Fortschritt über alle drei Dateien: 1000 + 250 + 250.
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
    expect(progress[0]).toBe(0);
    expect(progress).toContain(1000 / 1500);
    expect(progress.filter((p) => p === 1)).toHaveLength(1);
    expect(progress[progress.length - 1]).toBe(1);
    expect(mockExcluded).toEqual([DIR, FINAL, ...EARS]);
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
    expect(downloads).toEqual([]);
  });

  it('zwei gleichzeitige Aufrufe teilen sich einen Download', async () => {
    const [a, b] = await Promise.all([
      model.downloadModel(() => undefined),
      model.downloadModel(() => undefined),
    ]);
    expect(a).toEqual(b);
    expect(downloads).toEqual([FINAL, ...EARS]);
  });

  it('schon fertig → kein neuer Download', async () => {
    fill(FINAL, ...EARS);
    await expect(model.downloadModel(() => undefined)).resolves.toEqual({ kind: 'ready', path: FINAL });
    expect(downloads).toEqual([]);
  });

  it('cancelDownload → missing', async () => {
    const pending = model.downloadModel(() => undefined);
    model.cancelDownload();
    await expect(pending).resolves.toEqual({ kind: 'missing' });
    expect(files.size).toBe(0);
  });
});

describe('Satz aus drei Dateien', () => {
  it('Update: Buchstaben-Modell ist schon da → nur die beiden neuen laden, Fortschritt nur darüber', async () => {
    const old = { size: SIZE, sha: SHA };
    files.set(FINAL, old);
    await expect(model.getModelState()).resolves.toEqual({ kind: 'missing', bytes: 2 * EAR_SIZE });
    // Platz wird nur für den Rest gebraucht.
    mockFreeSpace = 53_000_000;
    const progress: number[] = [];
    await expect(model.downloadModel((p) => progress.push(p))).resolves.toEqual({ kind: 'ready', path: FINAL });
    expect(downloads).toEqual(EARS);
    expect(files.get(FINAL)).toBe(old);
    expect(progress).toContain(0.5);
  });

  it.each<[string, Scenario, string]>([
    ['kein Netz', { kind: 'network', partial: 100 }, MESSAGES.network],
    ['falsche Prüfsumme', { kind: 'hash', sha: 'd'.repeat(64) }, MESSAGES.hashMismatch],
    ['falsche Größe', { kind: 'size', size: 249 }, MESSAGES.sizeMismatch],
  ])('zweite Datei scheitert (%s) → Fehler, die erste bleibt, der nächste Versuch lädt nur den Rest', async (_name, bad, message) => {
    scenario = bad;
    scenarioFor = EARS[0];
    await expect(model.downloadModel(() => undefined)).resolves.toEqual({ kind: 'error', message });
    expect([...files.keys()]).toEqual([FINAL]);

    scenarioFor = FINAL;
    downloads = [];
    await expect(model.downloadModel(() => undefined)).resolves.toEqual({ kind: 'ready', path: FINAL });
    expect(downloads).toEqual(EARS);
  });

  it('Abbrechen bei der zweiten Datei → die fertige bleibt', async () => {
    scenario = { kind: 'hangs' };
    scenarioFor = EARS[0];
    const pending = model.downloadModel(() => undefined);
    await new Promise((r) => setTimeout(r, 40));
    model.cancelDownload();
    await expect(pending).resolves.toEqual({ kind: 'missing', bytes: 2 * EAR_SIZE });
    expect([...files.keys()]).toEqual([FINAL]);
  });

  it('Abbrechen, während eine Datei geprüft wird → die nächste beginnt nicht mehr', async () => {
    const digest = jest.spyOn(MockFile.prototype, 'digest').mockImplementationOnce(async () => {
      model.cancelDownload();
      return SHA;
    });
    await expect(model.downloadModel(() => undefined)).resolves.toEqual({ kind: 'missing', bytes: 2 * EAR_SIZE });
    expect(downloads).toEqual([FINAL]);
    digest.mockRestore();
  });

  it('ein Aussprache-Modell mit falscher Größe → gelöscht und nachgeladen', async () => {
    fill(FINAL, EARS[1]);
    files.set(EARS[0], { size: 3, sha: 'x' });
    await expect(model.getModelState()).resolves.toEqual({ kind: 'missing', bytes: EAR_SIZE });
    expect(files.has(EARS[0])).toBe(false);
    await model.downloadModel(() => undefined);
    expect(downloads).toEqual([EARS[0]]);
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
    fill(TEMP, ...EARS);
    await expect(model.getModelState()).resolves.toEqual({ kind: 'ready', path: FINAL });
    expect(files.has(TEMP)).toBe(false);
  });

  it('temp-Datei mit richtiger Größe, aber falschem Hash → missing, gelöscht', async () => {
    files.set(TEMP, { size: SIZE, sha: 'e'.repeat(64) });
    await expect(model.getModelState()).resolves.toEqual({ kind: 'missing' });
    expect(files.size).toBe(0);
  });

  it('alte Modellversion im Ordner wird gelöscht', async () => {
    fill(FINAL, ...EARS);
    files.set(`${DIR}/quran-whisper-alt.bin`, { size: 5, sha: 'x' });
    files.set(`${DIR}/ears-alt.onnx.download`, { size: 5, sha: 'x' });
    await expect(model.getModelState()).resolves.toEqual({ kind: 'ready', path: FINAL });
    expect([...files.keys()]).toEqual([FINAL, ...EARS]);
  });
});

describe('deleteModel', () => {
  it('löscht alle Dateien → missing', async () => {
    fill(FINAL, TEMP, ...EARS);
    await model.deleteModel();
    expect(files.size).toBe(0);
    await expect(model.getModelState()).resolves.toEqual({ kind: 'missing' });
  });
});

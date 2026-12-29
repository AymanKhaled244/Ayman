import { MODEL, MODELS, type ModelSpec } from '../modelConfig';
import {
  decideModelFile,
  downloadProgress,
  isModelPublished,
  MESSAGES,
  modelSetState,
  requiredFreeBytes,
  tempFileName,
  totalBytes,
  verifyDownloadedFile,
  type ModelFilesProbe,
} from '../modelLogic';

const SHA = 'a'.repeat(64);
const PUBLISHED: ModelSpec = {
  fileName: 'quran-letters-v1.onnx',
  url: 'https://github.com/example/releases/download/v1/quran-letters-v1.onnx',
  sizeBytes: 173_847_393,
  sha256: SHA,
  displayName: 'Test',
  license: 'CC BY 4.0',
  sourceUrl: 'https://huggingface.co/x',
  credit: 'Test',
};
const UNPUBLISHED: ModelSpec = { ...PUBLISHED, url: 'TODO_HUGGINGFACE_REPO' };

const DIR = 'file:///docs/models/';
const FINAL = DIR + PUBLISHED.fileName;
const TEMP = DIR + tempFileName(PUBLISHED);

function probe(partial: {
  final?: number | null;
  temp?: number | null;
}): ModelFilesProbe {
  return {
    final: { uri: FINAL, exists: partial.final != null, size: partial.final ?? null },
    temp: { uri: TEMP, exists: partial.temp != null, size: partial.temp ?? null },
  };
}

describe('isModelPublished', () => {
  it('Platzhalter-URL gilt als nicht veröffentlicht', () => {
    expect(isModelPublished(UNPUBLISHED)).toBe(false);
  });

  it.each(MODELS)('$fileName ist veröffentlicht, in einer festen Version (sonst passt die Prüfsumme eines Tages nicht mehr)', (model) => {
    expect(isModelPublished(model)).toBe(true);
    expect(model.url).toMatch(/^https:\/\/huggingface\.co\/.+\/resolve\/[0-9a-f]{40}\/.+\.onnx$/);
    expect(model.url.endsWith(`/${model.fileName}`)).toBe(true);
  });

  it('drei Modelle, zusammen etwa 226 MB, das Buchstaben-Modell unter seinem alten Namen (sonst laden alle neu)', () => {
    expect(new Set(MODELS.map((m) => m.fileName)).size).toBe(3);
    expect(Math.round(totalBytes(MODELS) / 1_000_000)).toBe(226);
    expect(MODEL.fileName).toBe('quran-letters-int8-v1.onnx');
  });

  it('vollständige Konfiguration gilt als veröffentlicht', () => {
    expect(isModelPublished(PUBLISHED)).toBe(true);
  });

  it('fehlende Größe oder ungültiger Hash → nicht veröffentlicht', () => {
    expect(isModelPublished({ ...PUBLISHED, sizeBytes: 0 })).toBe(false);
    expect(isModelPublished({ ...PUBLISHED, sha256: 'TODO_FROM_TASK3' })).toBe(false);
    expect(isModelPublished({ ...PUBLISHED, url: 'http://unsicher.example/x.bin' })).toBe(false);
  });
});

describe('decideModelFile', () => {
  it.each([
    ['nichts da', {}, { ready: false, deleteUris: [], verifyTemp: false }],
    ['Größe passt', { final: PUBLISHED.sizeBytes }, { ready: true, deleteUris: [], verifyTemp: false }],
    ['fertig, alte temp-Datei übrig', { final: PUBLISHED.sizeBytes, temp: 1000 }, { ready: true, deleteUris: [TEMP], verifyTemp: false }],
    ['fertige Datei mit falscher Größe', { final: PUBLISHED.sizeBytes - 1 }, { ready: false, deleteUris: [FINAL], verifyTemp: false }],
    ['abgebrochener Download', { temp: 12_345 }, { ready: false, deleteUris: [TEMP], verifyTemp: false }],
    ['leere temp-Datei', { temp: 0 }, { ready: false, deleteUris: [TEMP], verifyTemp: false }],
    ['vollständige temp-Datei: erst Hash prüfen', { temp: PUBLISHED.sizeBytes }, { ready: false, deleteUris: [], verifyTemp: true }],
    ['falsche fertige Datei, vollständige temp-Datei', { final: 5, temp: PUBLISHED.sizeBytes }, { ready: false, deleteUris: [FINAL], verifyTemp: true }],
  ])('%s', (_name, files, expected) => {
    expect(decideModelFile(probe(files), PUBLISHED)).toEqual(expected);
  });
});

describe('modelSetState', () => {
  const small = { ...PUBLISHED, sizeBytes: 10 };
  const other = { ...PUBLISHED, sizeBytes: 20 };
  const all = [PUBLISHED, small, other];
  it('fertig erst, wenn nichts fehlt; sonst mit dem Rest, falls ein Teil schon da ist', () => {
    expect(modelSetState([], all, FINAL)).toEqual({ kind: 'ready', path: FINAL });
    expect(modelSetState([small, other], all, FINAL)).toEqual({ kind: 'missing', bytes: 30 });
    expect(modelSetState(all, all, FINAL)).toEqual({ kind: 'missing' });
  });
});

describe('verifyDownloadedFile', () => {
  it('Größe falsch → Fehler', () => {
    const r = verifyDownloadedFile({ size: 10, sha256: SHA }, PUBLISHED);
    expect(r).toEqual({ ok: false, message: MESSAGES.sizeMismatch });
  });

  it('Hash falsch oder unbekannt → Fehler', () => {
    expect(verifyDownloadedFile({ size: PUBLISHED.sizeBytes, sha256: 'b'.repeat(64) }, PUBLISHED)).toEqual({
      ok: false,
      message: MESSAGES.hashMismatch,
    });
    expect(verifyDownloadedFile({ size: PUBLISHED.sizeBytes, sha256: null }, PUBLISHED).ok).toBe(false);
  });

  it('Größe und Hash passen (Groß-/Kleinschreibung egal) → ok', () => {
    expect(verifyDownloadedFile({ size: PUBLISHED.sizeBytes, sha256: SHA.toUpperCase() }, PUBLISHED)).toEqual({
      ok: true,
    });
  });
});

describe('downloadProgress', () => {
  it('nutzt totalBytes, sonst die erwartete Größe; bleibt in 0..1', () => {
    expect(downloadProgress(50, 100, 999)).toBe(0.5);
    expect(downloadProgress(50, -1, 200)).toBe(0.25);
    expect(downloadProgress(0, -1, 0)).toBe(0);
    expect(downloadProgress(300, 100, 100)).toBe(1);
    expect(downloadProgress(-5, 100, 100)).toBe(0);
  });
});

describe('requiredFreeBytes', () => {
  it('Dateien + 10 % + 50 MB', () => {
    expect(requiredFreeBytes(100 * 1024 * 1024)).toBe(110 * 1024 * 1024 + 50 * 1024 * 1024);
  });
});

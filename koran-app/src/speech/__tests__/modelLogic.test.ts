import type { ModelSpec } from '../modelConfig';
import { MODEL, MODELS } from '../modelConfig';
import {
  decideModelState,
  downloadProgress,
  isModelPublished,
  MESSAGES,
  requiredFreeBytes,
  tempFileName,
  verifyDownloadedFile,
  type ModelFilesProbe,
} from '../modelLogic';

const SHA = 'a'.repeat(64);
const PUBLISHED: ModelSpec = {
  fileName: 'quran-whisper-v1.bin',
  url: 'https://github.com/example/releases/download/v1/quran-whisper-v1.bin',
  sizeBytes: 147_964_211,
  sha256: SHA,
  displayName: 'Test',
  license: 'Apache-2.0',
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
  strays?: string[];
}): ModelFilesProbe {
  return {
    final: { uri: FINAL, exists: partial.final != null, size: partial.final ?? null },
    temp: { uri: TEMP, exists: partial.temp != null, size: partial.temp ?? null },
    strayUris: partial.strays,
  };
}

describe('isModelPublished', () => {
  it('Platzhalter-URL gilt als nicht veröffentlicht', () => {
    expect(isModelPublished(UNPUBLISHED)).toBe(false);
  });

  it('die echten Modelle sind veröffentlicht (Hugging Face)', () => {
    expect(isModelPublished(MODEL)).toBe(true);
    for (const m of Object.values(MODELS)) {
      expect(isModelPublished(m)).toBe(true);
      expect(m.url).toBe(`https://huggingface.co/KoranApp/koran-app-models/resolve/main/${m.fileName}`);
    }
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

describe('decideModelState', () => {
  it('url TODO → error mit deutscher Meldung, nichts wird gelöscht', () => {
    const d = decideModelState(probe({ final: 123, temp: 5, strays: [DIR + 'alt.bin'] }), UNPUBLISHED);
    expect(d.state).toEqual({ kind: 'error', message: MESSAGES.notPublished });
    expect(d.state.kind === 'error' && d.state.message).toMatch(/noch nicht veröffentlicht/);
    expect(d.deleteUris).toEqual([]);
    expect(d.verifyTemp).toBe(false);
  });

  it('keine Datei → missing', () => {
    const d = decideModelState(probe({}), PUBLISHED);
    expect(d.state).toEqual({ kind: 'missing' });
    expect(d.deleteUris).toEqual([]);
    expect(d.verifyTemp).toBe(false);
  });

  it('Größe passt → ready mit Pfad', () => {
    const d = decideModelState(probe({ final: PUBLISHED.sizeBytes }), PUBLISHED);
    expect(d.state).toEqual({ kind: 'ready', path: FINAL });
    expect(d.deleteUris).toEqual([]);
  });

  it('Größe passt + alte temp-Datei + alte Version → ready, Reste werden gelöscht', () => {
    const old = DIR + 'quran-whisper-v0.bin';
    const d = decideModelState(
      probe({ final: PUBLISHED.sizeBytes, temp: 1000, strays: [old] }),
      PUBLISHED,
    );
    expect(d.state).toEqual({ kind: 'ready', path: FINAL });
    expect(d.deleteUris).toEqual(expect.arrayContaining([old, TEMP]));
  });

  it('fertige Datei mit falscher Größe → nie ready; wird gelöscht → missing', () => {
    const d = decideModelState(probe({ final: PUBLISHED.sizeBytes - 1 }), PUBLISHED);
    expect(d.state).toEqual({ kind: 'missing' });
    expect(d.deleteUris).toContain(FINAL);
    expect(d.verifyTemp).toBe(false);
  });

  it('abgebrochener Download (halbe temp-Datei) → missing + temp löschen', () => {
    const d = decideModelState(probe({ temp: 12_345 }), PUBLISHED);
    expect(d.state).toEqual({ kind: 'missing' });
    expect(d.deleteUris).toEqual([TEMP]);
    expect(d.verifyTemp).toBe(false);
  });

  it('leere temp-Datei → missing + temp löschen', () => {
    const d = decideModelState(probe({ temp: 0 }), PUBLISHED);
    expect(d.state).toEqual({ kind: 'missing' });
    expect(d.deleteUris).toEqual([TEMP]);
  });

  it('temp-Datei mit exakter Größe → erst Hash prüfen (verifyTemp), noch nicht ready', () => {
    const d = decideModelState(probe({ temp: PUBLISHED.sizeBytes }), PUBLISHED);
    expect(d.state.kind).not.toBe('ready');
    expect(d.verifyTemp).toBe(true);
    expect(d.deleteUris).not.toContain(TEMP);
  });

  it('falsche fertige Datei + vollständige temp → fertige löschen, temp prüfen', () => {
    const d = decideModelState(probe({ final: 5, temp: PUBLISHED.sizeBytes }), PUBLISHED);
    expect(d.verifyTemp).toBe(true);
    expect(d.deleteUris).toEqual([FINAL]);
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
  it('Modell + 10 % + 50 MB', () => {
    expect(requiredFreeBytes({ sizeBytes: 100 * 1024 * 1024 })).toBe(110 * 1024 * 1024 + 50 * 1024 * 1024);
  });
});

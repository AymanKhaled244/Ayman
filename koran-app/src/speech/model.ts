/**
 * Verwaltung der Modelldatei auf dem Gerät: Zustand, Download, Löschen.
 *
 * Ablage: `<Dokumente>/models/<MODEL.fileName>`.
 * Download: `File.createDownloadTask` (expo-file-system, neue API, SDK 58) in die
 * temporäre Datei `<fileName>.download` im selben Ordner. Danach wird geprüft:
 *   1. Größe === MODEL.sizeBytes
 *   2. SHA-256 === MODEL.sha256 (nativ gestreamt über `file.digest('SHA-256')`,
 *      blockiert die Oberfläche nicht)
 * Erst dann wird die Datei auf den endgültigen Namen verschoben. Eine halbe oder
 * falsche Datei gilt dadurch nie als "fertig".
 *
 * Der Zustand liegt modulweit, damit alle Bildschirme denselben Download sehen.
 * expo-file-system wird erst bei Bedarf geladen (nie in Web/Expo Go/Jest).
 */
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';

import type { DownloadTask, Directory as FSDirectory, File as FSFile } from 'expo-file-system';
import type { ModelState } from '@/types';

import { MODEL } from './modelConfig';
import { releaseModel } from './letterModel';
import {
  decideModelState,
  downloadProgress,
  isModelPublished,
  MESSAGES,
  requiredFreeBytes,
  tempFileName,
  verifyDownloadedFile,
  type FileProbe,
  type ModelFilesProbe,
} from './modelLogic';
import { excludeFromBackup } from '../../modules/recording-haptics';
import { isSpeechSupported, unsupportedReason } from './support';

type FileSystemModule = typeof import('expo-file-system');

/** Unterordner im Dokumente-Verzeichnis der App */
export const MODELS_DIR = 'models';

// ---------------------------------------------------------------------------
// Modulweiter Zustand (geteilt zwischen allen Bildschirmen)
// ---------------------------------------------------------------------------

type Listener = (state: ModelState) => void;

let current: ModelState | null = null;
const listeners = new Set<Listener>();
let inFlight: Promise<ModelState> | null = null;
let refreshing: Promise<ModelState> | null = null;
let activeTask: DownloadTask | null = null;
let stopWaiting: (() => void) | null = null;
let cancelRequested = false;
let initialRefreshStarted = false;
let fsModule: FileSystemModule | null = null;

function fs(): FileSystemModule {
  if (!fsModule) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    fsModule = require('expo-file-system') as FileSystemModule;
  }
  return fsModule;
}

function sameState(a: ModelState | null, b: ModelState): boolean {
  return a !== null && JSON.stringify(a) === JSON.stringify(b);
}

function emit(state: ModelState): ModelState {
  if (sameState(current, state)) return current as ModelState;
  current = state;
  listeners.forEach((listener) => listener(state));
  return state;
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const UNSUPPORTED = (): ModelState => ({ kind: 'unsupported', reason: unsupportedReason() });
const NOT_PUBLISHED: ModelState = { kind: 'error', message: MESSAGES.notPublished };
const MISSING: ModelState = { kind: 'missing' };

// ---------------------------------------------------------------------------
// Dateien
// ---------------------------------------------------------------------------

function modelPaths(): { dir: FSDirectory; final: FSFile; temp: FSFile } {
  const { Directory, File, Paths } = fs();
  const dir = new Directory(Paths.document, MODELS_DIR);
  return {
    dir,
    final: new File(dir, MODEL.fileName),
    temp: new File(dir, tempFileName(MODEL)),
  };
}

function probeFile(file: FSFile): FileProbe {
  try {
    const exists = file.exists;
    return { uri: file.uri, exists, size: exists ? file.size : null };
  } catch {
    return { uri: file.uri, exists: false, size: null };
  }
}

function probe(): ModelFilesProbe {
  const { dir, final, temp } = modelPaths();
  const strayUris: string[] = [];
  try {
    if (dir.exists) {
      for (const entry of dir.list()) {
        if (entry.name !== MODEL.fileName && entry.name !== tempFileName(MODEL)) {
          strayUris.push(entry.uri);
        }
      }
    }
  } catch {
    // Ordner nicht lesbar → keine Aufräumarbeiten
  }
  return { final: probeFile(final), temp: probeFile(temp), strayUris };
}

function safeDeleteFile(file: FSFile): void {
  try {
    if (file.exists) file.delete();
  } catch {
    // ignorieren – wird beim nächsten Mal erneut versucht
  }
}

function deleteUris(uris: string[]): void {
  if (uris.length === 0) return;
  const { Directory, File } = fs();
  for (const uri of uris) {
    try {
      const file = new File(uri);
      if (file.exists) {
        file.delete();
        continue;
      }
      const dir = new Directory(uri);
      if (dir.exists) dir.delete();
    } catch {
      // ignorieren
    }
  }
}

/**
 * Prüft die temporäre Datei (Größe + SHA-256) und verschiebt sie auf den
 * endgültigen Namen. Liefert `ready` oder einen Fehler; die temp-Datei wird bei
 * jedem Fehler gelöscht.
 */
async function verifyAndPromote(): Promise<ModelState> {
  const { temp, final } = modelPaths();
  const size = probeFile(temp).size;
  let sha256: string | null = null;
  if (size === MODEL.sizeBytes) {
    try {
      sha256 = await temp.digest('SHA-256');
    } catch {
      sha256 = null;
    }
  }
  const verdict = verifyDownloadedFile({ size, sha256 }, MODEL);
  if (!verdict.ok) {
    safeDeleteFile(temp);
    return { kind: 'error', message: verdict.message };
  }
  try {
    safeDeleteFile(final);
    await temp.move(final, { overwrite: true });
  } catch {
    safeDeleteFile(temp);
    return { kind: 'error', message: MESSAGES.storage };
  }
  const check = probeFile(modelPaths().final);
  if (!check.exists || check.size !== MODEL.sizeBytes) {
    return { kind: 'error', message: MESSAGES.storage };
  }
  excludeFromBackup(check.uri);
  return { kind: 'ready', path: check.uri };
}

/** Synchroner Blick auf den Zustand (nur Datei-Infos, keine Seiteneffekte). */
function computeStateSync(): ModelState {
  if (!isSpeechSupported()) return UNSUPPORTED();
  if (inFlight && current) return current;
  if (!isModelPublished(MODEL)) return NOT_PUBLISHED;
  try {
    return decideModelState(probe(), MODEL).state;
  } catch {
    return MISSING;
  }
}

// ---------------------------------------------------------------------------
// Öffentliche API
// ---------------------------------------------------------------------------

/**
 * Ermittelt den aktuellen Zustand, räumt dabei unvollständige/alte Dateien auf und
 * übernimmt ggf. einen im Hintergrund fertig gewordenen Download (nach Hash-Prüfung).
 * Während eines Downloads wird einfach der Download-Zustand geliefert.
 */
export function getModelState(): Promise<ModelState> {
  if (!isSpeechSupported()) return Promise.resolve(emit(UNSUPPORTED()));
  if (inFlight) return Promise.resolve(current ?? { kind: 'downloading', progress: 0 });
  if (!isModelPublished(MODEL)) return Promise.resolve(emit(NOT_PUBLISHED));
  if (refreshing) return refreshing;

  refreshing = (async (): Promise<ModelState> => {
    try {
      const decision = decideModelState(probe(), MODEL);
      deleteUris(decision.deleteUris);
      if (!decision.verifyTemp) return emit(decision.state);
      const promoted = await verifyAndPromote();
      if (inFlight) return current ?? promoted;
      // Unbekannte Herkunft der temp-Datei → bei Fehler still neu anbieten.
      return emit(promoted.kind === 'ready' ? promoted : MISSING);
    } catch {
      return emit({ kind: 'error', message: MESSAGES.storage });
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function runDownload(): Promise<ModelState> {
  if (refreshing) await refreshing.catch(() => undefined);

  const { File, Paths } = fs();
  const { dir, temp } = modelPaths();

  try {
    const decision = decideModelState(probe(), MODEL);
    deleteUris(decision.deleteUris);
    if (decision.state.kind === 'ready') return emit(decision.state);
    if (decision.verifyTemp) {
      const promoted = await verifyAndPromote();
      if (promoted.kind === 'ready') return emit(promoted);
    }
    safeDeleteFile(temp);
    dir.create({ intermediates: true, idempotent: true });
    // Apple-Regel 2.23: Modell nicht ins iCloud-Backup (ganzer Ordner).
    excludeFromBackup(dir.uri);
  } catch {
    return emit({ kind: 'error', message: MESSAGES.storage });
  }

  try {
    const free = Paths.availableDiskSpace;
    const needed = requiredFreeBytes(MODEL);
    if (typeof free === 'number' && free > 0 && free < needed) {
      return emit({ kind: 'error', message: MESSAGES.diskSpace(Math.ceil(needed / 1_000_000)) });
    }
  } catch {
    // Speicherplatz unbekannt → trotzdem versuchen
  }

  cancelRequested = false;
  emit({ kind: 'downloading', progress: 0 });

  let lastProgress = 0;
  let lastEmitAt = 0;
  // sessionType 'background' wirkt nur auf iOS: der Download läuft weiter, wenn das
  // iPhone gesperrt wird. Wird die App beendet, kann iOS die Datei trotzdem fertig
  // laden – getModelState() prüft und übernimmt sie dann beim nächsten Start.
  // Android lädt nur, solange die App läuft; ein halber Download beginnt dort von vorn.
  const task = File.createDownloadTask(MODEL.url, temp, {
    sessionType: 'background',
    onProgress: ({ bytesWritten, totalBytes }) => {
      // Höchstens 0.99 während der Übertragung; 1 erst während der Prüfung.
      const progress = Math.min(0.99, downloadProgress(bytesWritten, totalBytes, MODEL.sizeBytes));
      const now = Date.now();
      if (progress - lastProgress >= 0.01 || now - lastEmitAt >= 500) {
        lastProgress = progress;
        lastEmitAt = now;
        emit({ kind: 'downloading', progress });
      }
    },
  });
  activeTask = task;
  // Beim Abbrechen nicht auf downloadAsync() warten: Auf Android bleibt es dann manchmal für immer offen
  // (FileSystemDownloadTask.kt kehrt bei `isCancelling` in der Leseschleife ohne Antwort zurück).
  const stopped = new Promise<null>((resolve) => {
    stopWaiting = () => resolve(null);
  });

  let downloaded: FSFile | null;
  try {
    downloaded = await Promise.race([task.downloadAsync(), stopped]);
  } catch {
    safeDeleteFile(temp);
    return emit(cancelRequested ? MISSING : { kind: 'error', message: MESSAGES.network });
  } finally {
    activeTask = null;
    stopWaiting = null;
    try {
      task.release();
    } catch {
      // ignorieren
    }
  }

  if (!downloaded) {
    // pausiert/abgebrochen – nie als fertig werten
    safeDeleteFile(temp);
    return emit(cancelRequested ? MISSING : { kind: 'error', message: MESSAGES.interrupted });
  }

  emit({ kind: 'downloading', progress: 1 });
  return emit(await verifyAndPromote());
}

/**
 * Lädt das Modell herunter (oder schließt sich einem laufenden Download an).
 * `onProgress` bekommt Werte von 0 bis 1. Ist das Modell schon fertig, wird
 * sofort `ready` geliefert. Wirft nie – Fehler kommen als `{ kind: 'error' }`.
 */
export function downloadModel(onProgress: (p: number) => void): Promise<ModelState> {
  if (!isSpeechSupported()) return Promise.resolve(emit(UNSUPPORTED()));
  if (!isModelPublished(MODEL)) return Promise.resolve(emit(NOT_PUBLISHED));

  const unsubscribe = subscribe((state) => {
    if (state.kind === 'downloading') onProgress(state.progress);
  });
  if (!inFlight) {
    inFlight = runDownload()
      .catch((): ModelState => emit({ kind: 'error', message: MESSAGES.network }))
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight.finally(unsubscribe);
}

/** Bricht einen laufenden Download ab (Zustand danach: `missing`). */
export function cancelDownload(): void {
  if (activeTask) {
    cancelRequested = true;
    try {
      activeTask.cancel();
    } catch {
      // ignorieren
    }
    stopWaiting?.();
  }
}

/** Löscht das Modell (bricht einen laufenden Download vorher ab). */
export async function deleteModel(): Promise<void> {
  cancelDownload();
  if (inFlight) await inFlight.catch(() => undefined);
  await releaseModel().catch(() => undefined);
  if (!isSpeechSupported()) {
    emit(UNSUPPORTED());
    return;
  }
  const { final, temp } = modelPaths();
  safeDeleteFile(final);
  safeDeleteFile(temp);
  emit(isModelPublished(MODEL) ? MISSING : NOT_PUBLISHED);
}

function getSnapshot(): ModelState {
  if (current === null) current = computeStateSync();
  return current;
}

const noop = () => undefined;

/**
 * React-Hook: gemeinsamer Modell-Zustand für alle Bildschirme.
 * - `startDownload()` startet den Download (oder schließt sich dem laufenden an).
 * - `refresh()` prüft die Dateien erneut.
 */
export function useModelState(): { state: ModelState; startDownload(): void; refresh(): void } {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    if (!initialRefreshStarted) {
      initialRefreshStarted = true;
      void getModelState();
    }
  }, []);

  const startDownload = useCallback(() => {
    void downloadModel(noop);
  }, []);
  const refresh = useCallback(() => {
    void getModelState();
  }, []);

  return useMemo(() => ({ state, startDownload, refresh }), [state, startDownload, refresh]);
}

/** Nur für Tests: Modulzustand zurücksetzen. */
export function __resetModelStoreForTests(): void {
  current = null;
  inFlight = null;
  refreshing = null;
  activeTask = null;
  stopWaiting = null;
  cancelRequested = false;
  initialRefreshStarted = false;
  listeners.clear();
}

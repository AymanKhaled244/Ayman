/**
 * Verwaltung der Modelldateien auf dem Gerät: Zustand, Download, Löschen.
 * Alle Dateien aus `MODELS` gelten als ein Satz: Fertig ist er erst, wenn jede da ist; geladen wird nur, was fehlt.
 *
 * Ablage: `<Dokumente>/models/<fileName>`.
 * Download, eine Datei nach der anderen: `File.createDownloadTask` (expo-file-system, neue API, SDK 58) in die
 * temporäre Datei `<fileName>.download` im selben Ordner. Danach wird geprüft:
 *   1. Größe === sizeBytes
 *   2. SHA-256 === sha256 (nativ gestreamt über `file.digest('SHA-256')`,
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

import { MODEL, MODELS, type ModelSpec } from './modelConfig';
import { releaseModel } from './letterModel';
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
  type FileDecision,
  type FileProbe,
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
const isPublished = (): boolean => MODELS.every(isModelPublished);

// ---------------------------------------------------------------------------
// Dateien
// ---------------------------------------------------------------------------

function modelDir(): FSDirectory {
  const { Directory, Paths } = fs();
  return new Directory(Paths.document, MODELS_DIR);
}

function modelPaths(model: ModelSpec): { final: FSFile; temp: FSFile } {
  const { File } = fs();
  const dir = modelDir();
  return { final: new File(dir, model.fileName), temp: new File(dir, tempFileName(model)) };
}

function probeFile(file: FSFile): FileProbe {
  try {
    const exists = file.exists;
    return { uri: file.uri, exists, size: exists ? file.size : null };
  } catch {
    return { uri: file.uri, exists: false, size: null };
  }
}

function decide(model: ModelSpec): FileDecision {
  const { final, temp } = modelPaths(model);
  return decideModelFile({ final: probeFile(final), temp: probeFile(temp) }, model);
}

/** Alles im Ordner, was zu keinem Modell gehört, z. B. alte Versionen. */
function strayUris(): string[] {
  const known = new Set(MODELS.flatMap((model) => [model.fileName, tempFileName(model)]));
  try {
    const dir = modelDir();
    return dir.exists ? dir.list().filter((entry) => !known.has(entry.name)).map((entry) => entry.uri) : [];
  } catch {
    // Ordner nicht lesbar → keine Aufräumarbeiten
    return [];
  }
}

function stateFor(missing: readonly ModelSpec[]): ModelState {
  return modelSetState(missing, MODELS, modelPaths(MODEL).final.uri);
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
 * endgültigen Namen. Liefert `null` oder die Fehlermeldung; die temp-Datei wird bei
 * jedem Fehler gelöscht.
 */
async function verifyAndPromote(model: ModelSpec): Promise<string | null> {
  const { temp, final } = modelPaths(model);
  const size = probeFile(temp).size;
  let sha256: string | null = null;
  if (size === model.sizeBytes) {
    try {
      sha256 = await temp.digest('SHA-256');
    } catch {
      sha256 = null;
    }
  }
  const verdict = verifyDownloadedFile({ size, sha256 }, model);
  if (!verdict.ok) {
    safeDeleteFile(temp);
    return verdict.message;
  }
  try {
    safeDeleteFile(final);
    await temp.move(final, { overwrite: true });
  } catch {
    safeDeleteFile(temp);
    return MESSAGES.storage;
  }
  const check = probeFile(modelPaths(model).final);
  if (!check.exists || check.size !== model.sizeBytes) return MESSAGES.storage;
  excludeFromBackup(check.uri);
  return null;
}

/** Räumt auf, übernimmt fertig geladene Dateien (nach Hash-Prüfung) und liefert, was noch fehlt. */
async function tidyUp(): Promise<ModelSpec[]> {
  deleteUris(strayUris());
  const missing: ModelSpec[] = [];
  for (const model of MODELS) {
    const decision = decide(model);
    deleteUris(decision.deleteUris);
    // Unbekannte Herkunft der temp-Datei → bei Fehler still neu anbieten.
    if (!decision.ready && !(decision.verifyTemp && (await verifyAndPromote(model)) === null)) missing.push(model);
  }
  return missing;
}

/** Synchroner Blick auf den Zustand (nur Datei-Infos, keine Seiteneffekte). */
function computeStateSync(): ModelState {
  if (!isSpeechSupported()) return UNSUPPORTED();
  if (inFlight && current) return current;
  if (!isPublished()) return NOT_PUBLISHED;
  try {
    return stateFor(MODELS.filter((model) => !decide(model).ready));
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
  if (!isPublished()) return Promise.resolve(emit(NOT_PUBLISHED));
  if (refreshing) return refreshing;

  refreshing = (async (): Promise<ModelState> => {
    try {
      const state = stateFor(await tidyUp());
      // Inzwischen hat ein Download begonnen: Dann gilt sein Zustand.
      return inFlight ? (current ?? state) : emit(state);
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

  let missing: ModelSpec[];
  try {
    missing = await tidyUp();
    if (missing.length === 0) return emit(stateFor(missing));
    const dir = modelDir();
    dir.create({ intermediates: true, idempotent: true });
    // Apple-Regel 2.23: Modelle nicht ins iCloud-Backup (ganzer Ordner).
    excludeFromBackup(dir.uri);
  } catch {
    return emit({ kind: 'error', message: MESSAGES.storage });
  }

  const total = totalBytes(missing);
  try {
    const free = fs().Paths.availableDiskSpace;
    const needed = requiredFreeBytes(total);
    if (typeof free === 'number' && free > 0 && free < needed) {
      return emit({ kind: 'error', message: MESSAGES.diskSpace(Math.ceil(needed / 1_000_000)) });
    }
  } catch {
    // Speicherplatz unbekannt → trotzdem versuchen
  }

  // Fertige Dateien bleiben auch nach Abbruch oder Fehler: Der nächste Versuch lädt nur den Rest.
  for (let i = 0; i < missing.length; i++) {
    if (cancelRequested) return emit(stateFor(missing.slice(i)));
    const before = totalBytes(missing.slice(0, i));
    const failed = await fetchFile(missing[i], (share) => (before + share * missing[i].sizeBytes) / total);
    if (cancelRequested && failed !== null) return emit(stateFor(missing.slice(i)));
    if (failed !== null) return emit({ kind: 'error', message: failed });
  }
  return emit(stateFor([]));
}

/** Lädt und prüft eine Datei. `overall` rechnet ihren Anteil in den Fortschritt des ganzen Satzes um. Liefert `null` oder die Fehlermeldung. */
async function fetchFile(model: ModelSpec, overall: (share: number) => number): Promise<string | null> {
  const { temp } = modelPaths(model);
  safeDeleteFile(temp);

  let lastProgress = overall(0);
  let lastEmitAt = 0;
  emit({ kind: 'downloading', progress: lastProgress });
  // sessionType 'background' wirkt nur auf iOS: der Download läuft weiter, wenn das
  // iPhone gesperrt wird. Wird die App beendet, kann iOS die Datei trotzdem fertig
  // laden – getModelState() prüft und übernimmt sie dann beim nächsten Start.
  // Android lädt nur, solange die App läuft; eine halbe Datei beginnt dort von vorn.
  const task = fs().File.createDownloadTask(model.url, temp, {
    sessionType: 'background',
    onProgress: ({ bytesWritten, totalBytes: serverBytes }) => {
      // Höchstens 0.99 während der Übertragung; 1 erst während der Prüfung.
      const progress = Math.min(0.99, overall(downloadProgress(bytesWritten, serverBytes, model.sizeBytes)));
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
    return MESSAGES.network;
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
    return MESSAGES.interrupted;
  }

  emit({ kind: 'downloading', progress: overall(1) });
  return verifyAndPromote(model);
}

/**
 * Lädt, was noch fehlt (oder schließt sich einem laufenden Download an).
 * `onProgress` bekommt Werte von 0 bis 1. Ist alles schon fertig, wird
 * sofort `ready` geliefert. Wirft nie – Fehler kommen als `{ kind: 'error' }`.
 */
export function downloadModel(onProgress: (p: number) => void): Promise<ModelState> {
  if (!isSpeechSupported()) return Promise.resolve(emit(UNSUPPORTED()));
  if (!isPublished()) return Promise.resolve(emit(NOT_PUBLISHED));

  const unsubscribe = subscribe((state) => {
    if (state.kind === 'downloading') onProgress(state.progress);
  });
  if (!inFlight) {
    cancelRequested = false;
    inFlight = runDownload()
      .catch((): ModelState => emit({ kind: 'error', message: MESSAGES.network }))
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight.finally(unsubscribe);
}

/** Bricht einen laufenden Download ab (Zustand danach: `missing`). Schon fertige Dateien bleiben. */
export function cancelDownload(): void {
  if (!inFlight) return;
  // Wirkt auch, wenn gerade eine Datei geprüft wird: Dann beginnt die nächste nicht mehr.
  cancelRequested = true;
  try {
    activeTask?.cancel();
  } catch {
    // ignorieren
  }
  stopWaiting?.();
}

/** Löscht alle Modelle (bricht einen laufenden Download vorher ab). */
export async function deleteModel(): Promise<void> {
  cancelDownload();
  if (inFlight) await inFlight.catch(() => undefined);
  await releaseModel().catch(() => undefined);
  if (!isSpeechSupported()) {
    emit(UNSUPPORTED());
    return;
  }
  for (const model of MODELS) {
    const { final, temp } = modelPaths(model);
    safeDeleteFile(final);
    safeDeleteFile(temp);
  }
  emit(isPublished() ? MISSING : NOT_PUBLISHED);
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

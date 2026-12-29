/**
 * Reine Entscheidungslogik rund um die Modelldateien – ohne native Module,
 * damit sie in Jest ohne Mocks testbar ist. `model.ts` sammelt die Fakten
 * (Datei vorhanden? wie groß?) und führt aus, was hier entschieden wird.
 */
import type { ModelState } from '@/types';
import type { ModelSpec } from './modelConfig';

/** Endung der temporären Download-Datei (liegt im selben Ordner wie das fertige Modell). */
export const TEMP_SUFFIX = '.download';

/** Fakten über eine Datei auf dem Gerät. */
export interface FileProbe {
  uri: string;
  exists: boolean;
  /** Größe in Bytes; `null`/0 wenn unbekannt oder nicht vorhanden */
  size: number | null;
}

/** Alles, was `decideModelFile` über eine Modelldatei wissen muss. */
export interface ModelFilesProbe {
  /** Das fertige Modell (`models/<fileName>`) */
  final: FileProbe;
  /** Die temporäre Download-Datei (`models/<fileName>.download`) */
  temp: FileProbe;
}

export interface FileDecision {
  /** Die fertige Datei ist da. */
  ready: boolean;
  /** Diese Dateien sollen gelöscht werden (unvollständig, falsch, veraltet) */
  deleteUris: string[];
  /**
   * Die temporäre Datei hat genau die erwartete Größe (z. B. ein iOS-Hintergrund-
   * Download, der fertig wurde, während die App geschlossen war). Sie muss noch per
   * SHA-256 geprüft und dann umbenannt werden; erst danach ist das Modell "ready".
   */
  verifyTemp: boolean;
}

export const MESSAGES = {
  notPublished:
    'Das Sprachmodell ist noch nicht veröffentlicht. Sobald es bereitsteht, kannst du es hier laden. Lesen und Auswendiglernen ohne Prüfung gehen schon jetzt.',
  network:
    'Der Download ist fehlgeschlagen. Bitte prüfe die Internetverbindung (am besten WLAN) und versuche es erneut.',
  interrupted: 'Der Download wurde unterbrochen. Bitte versuche es erneut.',
  sizeMismatch:
    'Die heruntergeladene Datei ist unvollständig. Sie wurde gelöscht – bitte versuche es erneut.',
  hashMismatch:
    'Beim Laden ist etwas schiefgegangen. Bitte versuche es nochmal.',
  diskSpace: (neededMb: number) =>
    `Nicht genug freier Speicher auf dem Handy. Für das Sprachmodell werden etwa ${neededMb} MB benötigt. Bitte schaffe Platz und versuche es erneut.`,
  storage:
    'Das Sprachmodell konnte nicht gespeichert werden. Bitte starte die App neu und versuche es erneut.',
} as const;

const SHA256_RE = /^[0-9a-f]{64}$/i;

/** Ist das Modell fertig konfiguriert (echte URL, Größe und Prüfsumme)? */
export function isModelPublished(model: ModelSpec): boolean {
  return (
    !model.url.startsWith('TODO') &&
    /^https:\/\//i.test(model.url) &&
    Number.isFinite(model.sizeBytes) &&
    model.sizeBytes > 0 &&
    SHA256_RE.test(model.sha256)
  );
}

/** Pfad der temporären Download-Datei zu einer Modelldatei. */
export function tempFileName(model: Pick<ModelSpec, 'fileName'>): string {
  return model.fileName + TEMP_SUFFIX;
}

/**
 * Entscheidet anhand der Dateien, ob ein Modell fertig ist.
 * Wird NICHT aufgerufen, während ein Download läuft (dann gilt `downloading`).
 *
 * Regeln:
 * - Fertige Datei mit exakt `sizeBytes` → `ready`; Rest (temp) löschen.
 * - Fertige Datei mit falscher Größe → löschen (neu laden).
 * - Keine fertige Datei, temp mit exakt `sizeBytes` → `verifyTemp` (Hash prüfen, umbenennen).
 * - Keine fertige Datei, temp mit falscher Größe → temp löschen.
 * Eine halbe Datei gilt also nie als fertig.
 */
export function decideModelFile(probe: ModelFilesProbe, model: Pick<ModelSpec, 'sizeBytes'>): FileDecision {
  const deleteUris: string[] = [];
  const finalOk = probe.final.exists && probe.final.size === model.sizeBytes;
  const tempComplete = probe.temp.exists && probe.temp.size === model.sizeBytes;

  if (finalOk) {
    if (probe.temp.exists) deleteUris.push(probe.temp.uri);
    return { ready: true, deleteUris, verifyTemp: false };
  }

  if (probe.final.exists) {
    // Falsche Größe: alte Version oder kaputte Datei – nie als fertig werten.
    deleteUris.push(probe.final.uri);
  }

  if (tempComplete) {
    return { ready: false, deleteUris, verifyTemp: true };
  }

  if (probe.temp.exists) {
    deleteUris.push(probe.temp.uri);
  }
  return { ready: false, deleteUris, verifyTemp: false };
}

export function totalBytes(models: readonly Pick<ModelSpec, 'sizeBytes'>[]): number {
  return models.reduce((sum, model) => sum + model.sizeBytes, 0);
}

/**
 * Zustand des ganzen Satzes: fertig nur, wenn keine Datei mehr fehlt.
 * `bytes` steht nur dabei, wenn ein Teil schon da ist (Update oder abgebrochener Download).
 */
export function modelSetState(missing: readonly ModelSpec[], all: readonly ModelSpec[], path: string): ModelState {
  if (missing.length === 0) return { kind: 'ready', path };
  return missing.length === all.length ? { kind: 'missing' } : { kind: 'missing', bytes: totalBytes(missing) };
}

export type VerifyResult = { ok: true } | { ok: false; message: string };

/**
 * Prüft eine fertig heruntergeladene Datei.
 * `sha256` darf `null` sein, wenn der Hash nicht berechnet werden konnte –
 * dann schlägt die Prüfung fehl (lieber neu laden als eine falsche Datei nutzen).
 */
export function verifyDownloadedFile(
  actual: { size: number | null; sha256: string | null },
  model: ModelSpec,
): VerifyResult {
  if (actual.size !== model.sizeBytes) {
    return { ok: false, message: MESSAGES.sizeMismatch };
  }
  if (!actual.sha256 || actual.sha256.toLowerCase() !== model.sha256.toLowerCase()) {
    return { ok: false, message: MESSAGES.hashMismatch };
  }
  return { ok: true };
}

/** Fortschritt 0..1 aus Download-Bytes. `serverBytes` ist -1, wenn der Server keine Länge sendet. */
export function downloadProgress(bytesWritten: number, serverBytes: number, expectedBytes: number): number {
  const total = serverBytes > 0 ? serverBytes : expectedBytes;
  if (!(total > 0) || !(bytesWritten > 0)) return 0;
  return Math.min(1, Math.max(0, bytesWritten / total));
}

/** Freier Speicher, der vor dem Download mindestens vorhanden sein muss (Dateien + 10 % + 50 MB Puffer). */
export function requiredFreeBytes(downloadBytes: number): number {
  return downloadBytes + Math.ceil(downloadBytes / 10) + 50 * 1024 * 1024;
}

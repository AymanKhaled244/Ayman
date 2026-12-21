/**
 * Reine Entscheidungslogik rund um die Modelldatei – ohne native Module,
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

/** Alles, was `decideModelState` über den Ordner `models/` wissen muss. */
export interface ModelFilesProbe {
  /** Das fertige Modell (`models/<fileName>`) */
  final: FileProbe;
  /** Die temporäre Download-Datei (`models/<fileName>.download`) */
  temp: FileProbe;
  /** Weitere Dateien im Ordner `models/` (z. B. alte Modellversionen) */
  strayUris?: string[];
}

export interface ModelDecision {
  /** Zustand, der angezeigt werden soll (falls `verifyTemp` false ist, endgültig) */
  state: ModelState;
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
    'Die heruntergeladene Datei ist beschädigt (Prüfsumme stimmt nicht). Sie wurde gelöscht – bitte versuche es erneut.',
  diskSpace: (neededMb: number) =>
    `Nicht genug freier Speicher auf dem iPhone. Für das Sprachmodell werden etwa ${neededMb} MB benötigt. Bitte schaffe Platz und versuche es erneut.`,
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
 * Entscheidet anhand der Dateien, in welchem Zustand das Modell ist.
 * Wird NICHT aufgerufen, während ein Download läuft (dann gilt `downloading`).
 *
 * Regeln:
 * - Modell nicht veröffentlicht (URL "TODO…") → `error`, nichts löschen.
 * - Fertige Datei mit exakt `sizeBytes` → `ready`; Reste (temp, alte Versionen) löschen.
 * - Fertige Datei mit falscher Größe → löschen, `missing` (neu laden).
 * - Keine fertige Datei, temp mit exakt `sizeBytes` → `verifyTemp` (Hash prüfen, umbenennen).
 * - Keine fertige Datei, temp mit falscher Größe → temp löschen, `missing`.
 * - Nichts da → `missing`.
 * Eine halbe Datei gilt also nie als fertig.
 */
export function decideModelState(probe: ModelFilesProbe, model: ModelSpec): ModelDecision {
  if (!isModelPublished(model)) {
    return { state: { kind: 'error', message: MESSAGES.notPublished }, deleteUris: [], verifyTemp: false };
  }

  const deleteUris: string[] = [...(probe.strayUris ?? [])];
  const finalOk = probe.final.exists && probe.final.size === model.sizeBytes;
  const tempComplete = probe.temp.exists && probe.temp.size === model.sizeBytes;

  if (finalOk) {
    if (probe.temp.exists) deleteUris.push(probe.temp.uri);
    return { state: { kind: 'ready', path: probe.final.uri }, deleteUris, verifyTemp: false };
  }

  if (probe.final.exists) {
    // Falsche Größe: alte Version oder kaputte Datei – nie als fertig werten.
    deleteUris.push(probe.final.uri);
  }

  if (tempComplete) {
    return { state: { kind: 'missing' }, deleteUris, verifyTemp: true };
  }

  if (probe.temp.exists) {
    deleteUris.push(probe.temp.uri);
  }
  return { state: { kind: 'missing' }, deleteUris, verifyTemp: false };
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

/** Fortschritt 0..1 aus Download-Bytes. `totalBytes` ist -1, wenn der Server keine Länge sendet. */
export function downloadProgress(bytesWritten: number, totalBytes: number, expectedBytes: number): number {
  const total = totalBytes > 0 ? totalBytes : expectedBytes;
  if (!(total > 0) || !(bytesWritten > 0)) return 0;
  return Math.min(1, Math.max(0, bytesWritten / total));
}

/** Freier Speicher, der vor dem Download mindestens vorhanden sein muss (Modell + 10 % + 50 MB Puffer). */
export function requiredFreeBytes(model: Pick<ModelSpec, 'sizeBytes'>): number {
  return model.sizeBytes + Math.ceil(model.sizeBytes / 10) + 50 * 1024 * 1024;
}

/**
 * Aufnahmen dauerhaft auf dem Gerät: WAV-Dateien im Ordner `recordings` der App, die Liste in AsyncStorage.
 * Nichts davon wird irgendwohin geschickt; auf iOS auch nicht ins iCloud-Backup.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { summarizeResult } from '@/state/recitationSession';
import type { AlignmentResult } from '@/types';

import { excludeFromBackup } from '../../modules/recording-haptics';
import { addRecording, parseRecordings, RECORDINGS_KEY, removeRecording, savedMistakes, type Recording } from './logic';

type FileSystemModule = typeof import('expo-file-system');

const fileSystem = (): FileSystemModule =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('expo-file-system') as FileSystemModule;

/** 16 kHz · mono · 16 bit, ohne den WAV-Kopf. */
const BYTES_PER_SECOND = 32000;
const WAV_HEADER = 44;

function folder() {
  const { Directory, Paths } = fileSystem();
  return new Directory(Paths.document, 'recordings');
}

export function recordingUriOf(entry: Recording): string {
  const { File } = fileSystem();
  return new File(folder(), entry.file).uri;
}

export async function listRecordings(): Promise<Recording[]> {
  return parseRecordings(await AsyncStorage.getItem(RECORDINGS_KEY));
}

// Alle Änderungen an der Liste laufen nacheinander, sonst überschreibt eine die andere.
let queue: Promise<unknown> = Promise.resolve();
function change(fn: (list: Recording[]) => Recording[]): Promise<void> {
  const run = queue.then(async () => AsyncStorage.setItem(RECORDINGS_KEY, JSON.stringify(fn(await listRecordings()))));
  queue = run.catch(() => undefined);
  return run;
}

/**
 * Verschiebt die ausgewertete Aufnahme aus dem Zwischenspeicher in den Aufnahmen-Ordner und liefert ihren neuen Ort.
 * `null` = es gab nichts zu behalten, die Datei liegt noch am alten Ort. Ebenso, wenn es scheitert (wirft).
 */
export async function saveRecording(uri: string, surah: number, result: AlignmentResult): Promise<string | null> {
  const spoken = result.words.filter((w) => w.status !== 'pending');
  if (spoken.length === 0) return null;
  const { File } = fileSystem();
  const dir = folder();
  dir.create({ idempotent: true, intermediates: true });
  excludeFromBackup(dir.uri);
  const createdAt = Date.now();
  const id = String(createdAt);
  const source = new File(uri);
  const seconds = Math.max(0, (source.size ?? 0) - WAV_HEADER) / BYTES_PER_SECOND;
  const target = new File(dir, `${id}.wav`);
  await source.move(target);
  const entry: Recording = {
    id,
    createdAt,
    surah,
    fromVerse: spoken[0].verse,
    toVerse: spoken[spoken.length - 1].verse,
    seconds,
    correct: result.correctCount,
    recited: result.recitedCount,
    file: `${id}.wav`,
    mistakes: savedMistakes(summarizeResult(result)),
  };
  try {
    await change((list) => addRecording(list, entry));
  } catch (error) {
    // Ohne Eintrag in der Liste könnte niemand die Datei je wieder löschen.
    await source.move(new File(uri));
    throw error;
  }
  return target.uri;
}

export async function deleteSavedRecording(entry: Recording): Promise<void> {
  const { File } = fileSystem();
  const file = new File(folder(), entry.file);
  if (file.exists) file.delete();
  await change((list) => removeRecording(list, entry.id));
}

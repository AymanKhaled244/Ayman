/** Web-Fassung von `store.ts`: Die Aufnahmen liegen in IndexedDB, nur auf diesem Gerät. */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { summarizeResult } from '@/state/recitationSession';
import type { AlignmentResult } from '@/types';

import { addRecording, parseRecordings, RECORDINGS_KEY, removeRecording, savedMistakes, type Recording } from './logic';

const BYTES_PER_SECOND = 32000;
const WAV_HEADER = 44;
const STORE = 'wav';

/** blob:-Adressen der geladenen Aufnahmen */
const uris = new Map<string, string>();

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('recordings', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function access<T>(mode: IDBTransactionMode, job: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = job(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export function recordingUriOf(entry: Recording): string {
  return uris.get(entry.file) ?? '';
}

export async function listRecordings(): Promise<Recording[]> {
  const list = parseRecordings(await AsyncStorage.getItem(RECORDINGS_KEY));
  for (const { file } of list) {
    if (uris.has(file)) continue;
    // Als Bytes gespeichert: Safari verliert große Blobs manchmal.
    const bytes = await access<ArrayBuffer | undefined>('readonly', (store) => store.get(file)).catch(() => undefined);
    if (bytes) uris.set(file, URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })));
  }
  return list;
}

let queue: Promise<unknown> = Promise.resolve();
function change(fn: (list: Recording[]) => Recording[]): Promise<void> {
  const run = queue.then(async () =>
    AsyncStorage.setItem(RECORDINGS_KEY, JSON.stringify(fn(parseRecordings(await AsyncStorage.getItem(RECORDINGS_KEY))))),
  );
  queue = run.catch(() => undefined);
  return run;
}

export async function saveRecording(uri: string, surah: number, result: AlignmentResult): Promise<string | null> {
  const spoken = result.words.filter((w) => w.status !== 'pending');
  if (spoken.length === 0) return null;
  const bytes = await (await fetch(uri)).arrayBuffer();
  const createdAt = Date.now();
  const id = String(createdAt);
  const file = `${id}.wav`;
  await access('readwrite', (store) => store.put(bytes, file));
  const entry: Recording = {
    id,
    createdAt,
    surah,
    fromVerse: spoken[0].verse,
    toVerse: spoken[spoken.length - 1].verse,
    seconds: Math.max(0, bytes.byteLength - WAV_HEADER) / BYTES_PER_SECOND,
    correct: result.correctCount,
    recited: result.recitedCount,
    file,
    mistakes: savedMistakes(summarizeResult(result)),
  };
  await change((list) => addRecording(list, entry));
  // Eine eigene Adresse: Die alte gibt die Aufnahme-Sitzung gleich frei, wie am Handy die verschobene Datei.
  const saved = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
  uris.set(file, saved);
  return saved;
}

export async function deleteSavedRecording(entry: Recording): Promise<void> {
  await access('readwrite', (store) => store.delete(entry.file));
  const uri = uris.get(entry.file);
  if (uri) URL.revokeObjectURL(uri);
  uris.delete(entry.file);
  await change((list) => removeRecording(list, entry.id));
}

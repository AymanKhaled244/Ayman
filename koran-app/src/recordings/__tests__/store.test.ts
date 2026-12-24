import type { AlignmentResult } from '@/types';

import { listRecordings, recordingUriOf, saveRecording } from '../store';

const mockFiles = new Set<string>();
const mockStorage = { full: false, value: null as string | null };

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async () => mockStorage.value,
  setItem: async (_key: string, value: string) => {
    if (mockStorage.full) throw new Error('voll');
    mockStorage.value = value;
  },
}));
jest.mock('../../../modules/recording-haptics', () => ({ excludeFromBackup: jest.fn() }));
jest.mock('expo-file-system', () => {
  class Directory {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    create() {}
  }
  class File {
    uri: string;
    size = 44 + 32000 * 3;
    constructor(...parts: (string | Directory)[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    async move(target: File) {
      mockFiles.delete(this.uri);
      this.uri = target.uri;
      mockFiles.add(this.uri);
    }
  }
  return { Directory, File, Paths: { document: 'file:///docs' } };
});

const CACHE = 'file:///cache/rezitation-1.wav';
const result: AlignmentResult = {
  words: [
    { surah: 112, verse: 1, wordIndex: 0, display: 'a', status: 'correct' },
    { surah: 112, verse: 1, wordIndex: 1, display: 'b', status: 'wrong', heard: 'c' },
    { surah: 112, verse: 1, wordIndex: 2, display: 'd', status: 'pending' },
  ],
  extraWords: [],
  recitedCount: 2,
  correctCount: 1,
  times: [{ startMs: 1000, endMs: 1500 }, { startMs: 1600, endMs: 2000 }, null],
};

beforeEach(() => {
  mockFiles.clear();
  mockFiles.add(CACHE);
  mockStorage.full = false;
  mockStorage.value = null;
});

it('behält Aufnahme und Fehlerliste mit Zeiten und sagt, wo die Datei jetzt liegt', async () => {
  const uri = await saveRecording(CACHE, 112, result);
  const [entry] = await listRecordings();
  expect(entry).toMatchObject({
    surah: 112,
    seconds: 3,
    mistakes: [{ kind: 'wrong', verse: 1, wordIndex: 1, heard: 'c', startMs: 850, endMs: 2600 }],
  });
  expect(uri).toBe(recordingUriOf(entry));
  expect([...mockFiles]).toEqual([uri]);
});

it('lässt sich die Liste nicht speichern, liegt die Datei wieder am alten Ort', async () => {
  mockStorage.full = true;
  await expect(saveRecording(CACHE, 112, result)).rejects.toThrow('voll');
  expect([...mockFiles]).toEqual([CACHE]);
});

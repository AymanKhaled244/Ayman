/** Auswertung mit und ohne Aussprache-Modelle: Fällt eines aus, zählt trotzdem das Ergebnis des Buchstaben-Modells. */
import { AppState } from 'react-native';

import type { RecognizeInput, RecognizeOutcome } from '@/recitation/acoustic/recognize';

const mockCalls: string[] = [];
const mockEar = { loadFails: '', runFails: '' };
const mockRecognize = jest.fn<Promise<RecognizeOutcome>, [RecognizeInput]>();

jest.mock('../support', () => ({ isSpeechSupported: () => true, unsupportedReason: () => '' }));
jest.mock('../liveAudio', () => ({
  createGrowingWavReader: () => ({ readNew: async () => new Int16Array(16_000), close: () => undefined }),
}));
jest.mock('@/recitation/acoustic/recognize', () => ({
  recognizeRecitation: (input: RecognizeInput) => mockRecognize(input),
  hear: async (letters: (pcm: Int16Array) => Promise<object>, pcm: Int16Array) => ({ audio: await letters(pcm), pcm }),
}));
jest.mock('../../../modules/quran-ear', () => ({
  loadModel: async (path: string) => void mockCalls.push(`loadModel ${path}`),
  letters: async () => {
    mockCalls.push('letters');
    return { frames: 1, logProbs: new Float32Array(63) };
  },
  loadEar: async (name: string, path: string) => {
    if (mockEar.loadFails === name) throw new Error('Speicher voll');
    mockCalls.push(`loadEar ${name} ${path}`);
  },
  releaseEars: async () => void mockCalls.push('releaseEars'),
  runEar: async (name: string, features: Float32Array, frames: number) => {
    if (mockEar.runFails === name) throw new Error('Speicher voll');
    mockCalls.push(`runEar ${name} ${features.length / frames}`);
    return { frames: Math.ceil(frames / 2), classes: 2, logProbs: new Float32Array(Math.ceil(frames / 2) * 2) };
  },
}));

import { hearLive, recognizeRecording } from '../letterModel';

const MODEL = 'file:///docs/models/quran-letters-int8-v1.onnx';
const DONE: RecognizeOutcome = { kind: 'nothing', reason: 'noMatch' };
const options = { surah: 112, startVerse: 1 };
let warn: jest.SpyInstance;

beforeEach(() => {
  mockCalls.length = 0;
  Object.assign(mockEar, { loadFails: '', runFails: '' });
  mockRecognize.mockReset();
  // Wie die echte Auswertung: erst Buchstaben, dann alle Aussprache-Modelle.
  mockRecognize.mockImplementation(async ({ samples, letters, ears }) => {
    await letters(samples);
    await ears?.muaalem(samples);
    await ears?.tajweed(samples);
    await ears?.tilawa(samples);
    return DONE;
  });
  warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

test('alle Aussprache-Modelle aus demselben Ordner hören mit', async () => {
  await expect(recognizeRecording('file:///a.wav', MODEL, options)).resolves.toBe(DONE);
  expect(mockCalls).toEqual([
    `loadModel ${MODEL}`,
    'loadEar muaalem file:///docs/models/ears-muaalem-int8-v1.onnx',
    'loadEar tajweed file:///docs/models/ears-tajweed-int8-v1.onnx',
    'loadEar tilawa file:///docs/models/ears-tilawa-int8-v1.onnx',
    'letters',
    'runEar muaalem 80',
    'runEar tajweed 80',
    'runEar tilawa 80',
  ]);
  expect(warn).not.toHaveBeenCalled();
});

test.each(['muaalem', 'tajweed', 'tilawa'])('%s lädt nicht → gleich ohne auswerten, mit Warnung', async (name) => {
  mockEar.loadFails = name;
  await expect(recognizeRecording('file:///a.wav', MODEL, options)).resolves.toBe(DONE);
  expect(mockRecognize).toHaveBeenCalledTimes(1);
  expect(mockRecognize.mock.calls[0][0].ears).toBeUndefined();
  expect(warn).toHaveBeenCalledTimes(1);
});

test.each(['muaalem', 'tajweed', 'tilawa'])('%s fällt beim Rechnen aus → neue Auswertung ohne', async (name) => {
  mockEar.runFails = name;
  await expect(recognizeRecording('file:///a.wav', MODEL, options)).resolves.toBe(DONE);
  expect(mockRecognize).toHaveBeenCalledTimes(2);
  expect(mockRecognize.mock.calls[1][0].ears).toBeUndefined();
  expect(warn).toHaveBeenCalledTimes(1);
});

test('andere Fehler werden nicht verschluckt', async () => {
  mockRecognize.mockRejectedValue(new Error('kaputt'));
  await expect(recognizeRecording('file:///a.wav', MODEL, options)).rejects.toThrow('kaputt');
  expect(mockRecognize).toHaveBeenCalledTimes(1);
});

test('live hört nur das Buchstaben-Modell', async () => {
  await hearLive(new Int16Array(16_000), MODEL);
  expect(mockCalls).toEqual([`loadModel ${MODEL}`, 'letters']);
});

describe('App im Hintergrund', () => {
  const released = () => mockCalls.filter((call) => call === 'releaseEars').length;
  const go = (state: typeof AppState.currentState) => {
    AppState.currentState = state;
    onChange(state);
  };
  let onChange: (state: typeof AppState.currentState) => void;
  // Der Zuhörer wird nur einmal angemeldet, bei der ersten Auswertung in dieser Datei.
  beforeAll(() => {
    onChange = jest.mocked(AppState.addEventListener).mock.calls[0][1] as typeof onChange;
  });
  afterEach(() => {
    AppState.currentState = 'active';
  });

  test('gibt die Aussprache-Modelle frei, aber nicht bei jedem Wechsel', async () => {
    await recognizeRecording('file:///a.wav', MODEL, options);
    go('inactive');
    go('active');
    expect(released()).toBe(0);
    go('background');
    await hearLive(new Int16Array(16_000), MODEL);
    expect(released()).toBe(1);
  });

  test('eine laufende Auswertung behält sie bis zum Ende', async () => {
    mockRecognize.mockImplementation(async ({ samples, ears }) => {
      go('background');
      await ears?.tilawa(samples);
      expect(released()).toBe(0);
      return DONE;
    });
    await expect(recognizeRecording('file:///a.wav', MODEL, options)).resolves.toBe(DONE);
    await hearLive(new Int16Array(16_000), MODEL);
    expect(released()).toBe(1);
    expect(jest.mocked(AppState.addEventListener)).toHaveBeenCalledTimes(1);
  });
});

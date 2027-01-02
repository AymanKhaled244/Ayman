/**
 * Der ganze Weg in der App: Aufnahme → wachsende WAV → Live-Rückmeldung → Ergebnis. Nachgestellt sind nur
 * der Rekorder, das Dateisystem und das Modell; dessen Antworten sind künstlich aus dem Koran-Text gebaut.
 */
import { act, createElement, Fragment, useLayoutEffect } from 'react';
import { createRoot, type Root } from 'test-renderer';

import { getRefWords } from '@/quran';
import { CTC_BLANK, CTC_CHARS, CTC_VOCAB_SIZE } from '@/recitation/acoustic/vocab';
import type { RecitationRecorder } from '@/speech';
import { wordKey } from '@/state/recitationSession';
import type { AlignmentResult } from '@/types';

import { useRecitationSession, type RecitationSession } from '../useRecitationSession';

/** Länger als echt, damit jedes Wort mit allen Zeichen in seine Rahmen (je 40 ms) passt. */
const WORD_MS = 2000;
const LEVEL = 3000;
const text = getRefWords(112, 1, 4).map((w) => w.display);

/** Was gesprochen wurde: je Wort 2 s Ton, die Wortnummer steckt in der Lautstärke. */
const mockSpoken: number[] = [];
/** Wort, das falsch ausgesprochen wird (Buchstaben vertauscht) */
let mockWrong = -1;
const mockWav = (): Uint8Array => {
  const n = (WORD_MS * 16000) / 1000;
  const samples = new Int16Array(mockSpoken.length * n);
  mockSpoken.forEach((word, i) => samples.fill(LEVEL + word * 100, i * n, (i + 1) * n));
  const header = Uint8Array.from('RIFF0000WAVEdata0000', (c) => c.charCodeAt(0));
  return Uint8Array.from([...header, ...new Uint8Array(samples.buffer)]);
};
const mockLetters = async (pcm: Int16Array) => {
  const outputs: number[] = [];
  // Ein Wort nach dem anderen; die eingefügte Stille zwischen einzeln angehörten Wörtern ist „nichts“.
  for (let at = 0; at < pcm.length; ) {
    let end = at;
    while (end < pcm.length && pcm[end] === pcm[at]) end++;
    const word = (pcm[at] - LEVEL) / 100;
    const spoken = word === mockWrong ? '\u0634\u064f\u0634\u064f\u0634\u064f' : text[word];
    // Von einem Nachbarwort ist beim Herausschneiden nur ein kurzer Rest dabei: kein ganzes Wort daraus machen.
    const rest = end - at < (WORD_MS * 16000) / 1000 / 2;
    if (!spoken || rest) for (let t = at; t < end; t += 640) outputs.push(CTC_BLANK);
    else {
      for (const ch of spoken) {
        const v = CTC_CHARS.indexOf(ch);
        if (v > 0) outputs.push(v, v, CTC_BLANK);
      }
      outputs.push(0, CTC_BLANK);
    }
    // Rahmen und Ton müssen zusammenpassen: Die Erkennung schneidet Wörter wieder aus dem Ton heraus.
    while (outputs.length < end / 640) outputs.push(CTC_BLANK);
    at = end;
  }
  const logProbs = new Float32Array(outputs.length * CTC_VOCAB_SIZE).fill(Math.log(1e-5));
  outputs.forEach((v, t) => (logProbs[t * CTC_VOCAB_SIZE + v] = 0));
  return { frames: outputs.length, logProbs };
};
const mockBroken = { on: false, save: false };
const mockKept = 'file:///docs/recordings/1.wav';
const mockCues: string[] = [];
/** Töne zum Beginn und Ende der Aufnahme */
const mockMic: string[] = [];
const mockDeleted: string[] = [];
const mockSaved: [string, number, number][] = [];
const mockRecorder = { running: false, stops: 0, uri: 'file:///cache/a.wav' };

jest.mock('@/feedback/cues', () => ({
  preloadCues: jest.fn(),
  cueMistake: () => mockCues.push('mistake'),
  cueVerseDone: () => mockCues.push('verse'),
  cueRecording: (on: boolean) => mockMic.push(on ? 'an' : 'aus'),
}));
jest.mock('@/recordings/store', () => ({
  saveRecording: async (uri: string, surah: number, result: AlignmentResult) => {
    if (mockBroken.save) throw new Error('Speicher voll');
    mockSaved.push([uri, surah, result.correctCount]);
    return mockKept;
  },
}));
jest.mock('@/speech/support', () => ({ isSpeechSupported: () => true, unsupportedReason: () => '' }));
jest.mock('../../../modules/quran-ear', () => ({
  loadModel: async () => undefined,
  letters: async (pcm: Int16Array) => {
    if (mockBroken.on) throw new Error('Speicher voll');
    return mockLetters(pcm);
  },
}));
jest.mock('expo-file-system', () => ({
  FileMode: { ReadOnly: 'r' },
  File: class {
    open() {
      return {
        offset: 0,
        async readBytes(this: { offset: number }, n: number) {
          return mockWav().slice(this.offset, this.offset + n);
        },
        close() {},
      };
    }
  },
}));
jest.mock('@/speech/recorder', () => {
  const { useState } = jest.requireActual<typeof import('react')>('react');
  return {
    deleteRecording: (uri: string | null) => uri && mockDeleted.push(uri),
    useRecitationRecorder: (): RecitationRecorder => {
      const [recording, setRecording] = useState(false);
      return {
        status: recording ? 'recording' : 'idle',
        durationMs: 0,
        level: 0,
        permission: 'granted',
        autoStopped: false,
        recordingUri: recording ? mockRecorder.uri : null,
        start: async () => {
          mockRecorder.running = true;
          setRecording(true);
        },
        stop: async () => {
          mockRecorder.stops++;
          setRecording(false);
          // Wie das echte Gerät: Ohne laufende Aufnahme gibt es keine Datei.
          const uri = mockRecorder.running ? mockRecorder.uri : null;
          mockRecorder.running = false;
          return uri;
        },
      };
    },
  };
});

let root: Root;
let session: RecitationSession;
const onResult = jest.fn();
const onLive = jest.fn();

function Probe({ live, keep }: { live: boolean; keep?: boolean }): null {
  const current = useRecitationSession({ surah: 112, startVerse: 1, modelPath: 'file:///m.onnx', live, onResult, onLive, keep });
  useLayoutEffect(() => {
    session = current;
  });
  return null;
}

const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const open = async (live: boolean, keep?: boolean) => act(async () => root.render(createElement(Probe, { live, keep })));
const speak = (from: number, to: number) => {
  for (let i = from; i < to; i++) mockSpoken.push(i);
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  mockMic.length = mockSpoken.length = mockCues.length = mockDeleted.length = mockSaved.length = 0;
  mockWrong = -1;
  mockBroken.save = false;
  mockRecorder.stops = 0;
  mockRecorder.running = false;
  onResult.mockClear();
  onLive.mockClear();
  root = createRoot();
});

afterEach(async () => {
  await act(async () => root.unmount());
  jest.useRealTimers();
});

describe('useRecitationSession', () => {
  it('ohne Live-Rückmeldung: wertet nach dem Stopp aus; die Aufnahme bleibt, bis man das Ergebnis verlässt', async () => {
    await open(false);
    await act(async () => session.start());
    expect(session).toMatchObject({ state: { phase: 'recording' }, liveStatus: 'off' });
    speak(0, text.length);
    await wait(5000);
    await act(async () => session.stop());
    await wait(1000);
    if (session.state.phase !== 'result') throw new Error(session.state.phase);
    expect(session.state.result).toMatchObject({ recitedCount: text.length, correctCount: text.length });
    expect(onResult).toHaveBeenLastCalledWith(session.state.result, 1);
    expect(onLive.mock.calls.every(([update]) => update === null)).toBe(true);
    expect(mockCues).toEqual(['verse']);
    expect(mockSaved).toEqual([]);
    expect(session.resultUri).toBe(mockRecorder.uri);
    expect(mockDeleted).toEqual([]);

    await act(async () => session.reset());
    expect(mockDeleted).toContain(mockRecorder.uri);
    expect(session.resultUri).toBeNull();
  });

  /** Einmal ganz rezitieren und auswerten. */
  const recite = async (keep?: boolean) => {
    await open(false, keep);
    await act(async () => session.start());
    speak(0, text.length);
    await act(async () => session.stop());
    await wait(1000);
    expect(session.state.phase).toBe('result');
  };

  it('nicht gespeichert: Die nächste Aufnahme löscht die alte', async () => {
    await recite();
    await act(async () => session.start());
    expect(mockDeleted).toEqual([mockRecorder.uri]);
    expect(session.resultUri).toBeNull();
  });

  it('nicht gespeichert: Verlassen des Bildschirms löscht sie', async () => {
    await recite();
    await act(async () => root.render(createElement(Fragment)));
    expect(mockDeleted).toContain(mockRecorder.uri);
  });

  it('liefert zu jedem Wort die Zeit in der Aufnahme', async () => {
    await recite();
    if (session.state.phase !== 'result') throw new Error(session.state.phase);
    expect(session.state.result.times).toHaveLength(session.state.result.words.length);
    expect(session.state.result.times?.[0]?.startMs).toBe(0);
  });

  it('mit „Aufnahmen speichern“: die ausgewertete Aufnahme wird behalten', async () => {
    await open(false, true);
    await act(async () => session.start());
    speak(0, text.length);
    await act(async () => session.stop());
    await wait(1000);
    expect(mockSaved).toEqual([[mockRecorder.uri, 112, text.length]]);
    expect(session.resultUri).toBe(mockKept);
    await act(async () => root.render(createElement(Fragment)));
    expect(mockDeleted).not.toContain(mockKept);
  });

  it('Speichern scheitert: anhören geht trotzdem, danach wird sie gelöscht', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockBroken.save = true;
    await recite(true);
    expect(session.resultUri).toBe(mockRecorder.uri);
    expect(mockDeleted).toEqual([]);
    await act(async () => session.reset());
    expect(mockDeleted).toContain(mockRecorder.uri);
    warn.mockRestore();
  });

  it('live: grün, was richtig war; ein Fehler gibt genau einen Ton und wird rot, am Ende kommt kein zweiter', async () => {
    mockWrong = 5;
    await open(true);
    await act(async () => session.start());
    expect(session.liveStatus).toBe('listening');
    speak(0, 5);
    await wait(2700);
    if (session.state.phase !== 'recording' || !session.state.live) throw new Error('keine Live-Anzeige');
    expect(session.state.live.display.correctCount).toBe(5);
    expect(mockCues).toEqual(['verse']);

    speak(5, 12);
    await wait(2700);
    const wrong = session.state.live.display.words[5];
    expect(onLive.mock.calls.flatMap(([update]) => update?.newMistakes ?? [])).toEqual([
      { key: wordKey(wrong.verse, wrong.wordIndex), verse: wrong.verse, wordIndex: wrong.wordIndex, kind: 'wrong' },
    ]);
    expect(mockCues).toEqual(['verse', 'mistake']);

    await act(async () => session.stop());
    await wait(1000);
    const final: AlignmentResult = onResult.mock.lastCall[0];
    expect(final.words.filter((w) => w.status === 'wrong')).toHaveLength(1);
    expect(mockCues.filter((c) => c === 'mistake')).toHaveLength(1);
    expect(mockMic).toEqual(['an', 'aus']);
    expect(session.liveStatus).toBe('off');
  });

  it('nichts gesagt: „nichts verstanden“', async () => {
    await open(true);
    await act(async () => session.start());
    await wait(1000);
    await act(async () => session.stop());
    await wait(1000);
    expect(session.state.phase).toBe('empty');
  });

  it('scheitert die Auswertung, bleibt die Aufnahme für einen zweiten Versuch', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await open(false);
    await act(async () => session.start());
    speak(0, text.length);
    mockBroken.on = true;
    await act(async () => session.stop());
    await wait(1000);
    expect(session.state).toMatchObject({ phase: 'error', canRetry: true });
    expect(mockDeleted).toEqual([]);

    mockBroken.on = false;
    await act(async () => session.retry());
    await wait(1000);
    expect(session.state.phase).toBe('result');
    expect(session.resultUri).toBe(mockRecorder.uri);
    expect(mockDeleted).toEqual([]);
    warn.mockRestore();
  });

  it('wer nach einem Fehler neu anfängt, lässt keine Aufnahme liegen', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await open(false);
    await act(async () => session.start());
    speak(0, text.length);
    mockBroken.on = true;
    await act(async () => session.stop());
    await wait(1000);
    mockBroken.on = false;
    await act(async () => session.reset());
    expect(mockDeleted).toContain(mockRecorder.uri);
    warn.mockRestore();
  });

  it('Zurücksetzen während der Auswertung: kein spätes Ergebnis', async () => {
    await open(false);
    await act(async () => session.start());
    speak(0, text.length);
    await act(async () => {
      session.stop();
      session.reset();
    });
    await wait(2000);
    expect(session.state.phase).toBe('idle');
    expect(onResult.mock.calls.every(([result]) => result === null)).toBe(true);
    expect(mockDeleted).toContain(mockRecorder.uri);
  });

  it('kommt lange kein Ton an, pausiert die Live-Rückmeldung; ausgewertet wird trotzdem', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await open(true);
    await act(async () => session.start());
    await wait(12_000);
    expect(session.liveStatus).toBe('paused');
    warn.mockRestore();
    speak(0, text.length);
    await act(async () => session.stop());
    await wait(1000);
    expect(session.state.phase).toBe('result');
  });
});

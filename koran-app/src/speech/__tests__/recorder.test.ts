/**
 * Aufnahme auf Android: `quran-ear` nimmt auf, expo-audio fragt nur nach der Mikrofon-Erlaubnis.
 * Beide sind hier nachgestellt.
 */
import { act, createElement, useLayoutEffect } from 'react';
import { createRoot, type Root } from 'test-renderer';

import type { RecitationRecorder } from '../recorder';

const mockEar = {
  recording: false,
  durationMs: 0,
  startRecording: jest.fn<Promise<void>, [string]>(),
  stopRecording: jest.fn<Promise<void>, []>(),
};
const mockAudio = {
  granted: true,
  /** Solange gesetzt, ist der Erlaubnis-Dialog offen. */
  dialog: null as Promise<void> | null,
  modes: [] as boolean[],
};
const mockDeleted: string[] = [];
const mockCache: Record<string, string[]> = {};
const mockAwake = { on: 0, off: 0 };

jest.mock('react-native', () => ({ Platform: { OS: 'android' }, Linking: { openSettings: jest.fn() } }));
jest.mock('../support', () => ({ isSpeechSupported: () => true, unsupportedReason: () => '' }));
jest.mock('../../../modules/recording-haptics', () => ({ setAllowHapticsDuringRecording: jest.fn() }));
jest.mock('../../../modules/quran-ear', () => ({
  startRecording: (path: string) => mockEar.startRecording(path),
  stopRecording: () => mockEar.stopRecording(),
  recordingState: () => ({ recording: mockEar.recording, durationMs: mockEar.durationMs, meteringDb: -30 }),
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: async () => void mockAwake.on++,
  deactivateKeepAwake: async () => void mockAwake.off++,
}));
jest.mock('expo-audio', () => {
  const response = () => ({ granted: mockAudio.granted, status: mockAudio.granted ? 'granted' : 'denied' });
  return {
    getRecordingPermissionsAsync: async () => ({ granted: false, status: 'undetermined' }),
    requestRecordingPermissionsAsync: async () => {
      await mockAudio.dialog;
      return response();
    },
    setAudioModeAsync: async ({ allowsRecording }: { allowsRecording: boolean }) => void mockAudio.modes.push(allowsRecording),
    useAudioRecorder: () => {
      throw new Error('expo-audio darf auf Android nicht aufnehmen');
    },
  };
});
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  Directory: class {
    path: string;
    constructor(...parts: string[]) {
      this.path = parts.join('/');
    }
    get exists() {
      return this.path in mockCache;
    }
    list() {
      const { File } = jest.requireMock('expo-file-system');
      return mockCache[this.path].map((name) => new File(this.path, name));
    }
  },
  File: class {
    uri: string;
    exists = true;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    get name() {
      return this.uri.split('/').pop();
    }
    delete() {
      mockDeleted.push(this.uri);
    }
  },
}));

import { deleteStrayRecordings, MAX_RECORDING_MS, RECORDER_MESSAGES, STOP_TAIL_MS, useRecitationRecorder } from '../recorder';

let root: Root;
let recorder: RecitationRecorder;
const onAutoStop = jest.fn<void, [string | null]>();

function Probe(): null {
  const current = useRecitationRecorder({ onAutoStop });
  useLayoutEffect(() => {
    recorder = current;
  });
  return null;
}

const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const start = () => act(async () => void (await recorder.start()));
/** Tippt auf „Stopp“ und wartet den Nachlauf ab. */
const stop = () =>
  act(async () => {
    const stopping = recorder.stop();
    await jest.advanceTimersByTimeAsync(STOP_TAIL_MS);
    return stopping;
  });

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  onAutoStop.mockClear();
  mockEar.recording = false;
  mockEar.durationMs = 0;
  mockEar.startRecording.mockReset().mockImplementation(async () => {
    mockEar.recording = true;
  });
  mockEar.stopRecording.mockReset().mockImplementation(async () => {
    mockEar.recording = false;
  });
  mockAudio.granted = true;
  mockAudio.dialog = null;
  mockAudio.modes = [];
  mockDeleted.length = 0;
  mockAwake.on = mockAwake.off = 0;
  root = createRoot();
  await act(async () => root.render(createElement(Probe)));
});

afterEach(async () => {
  await act(async () => root.unmount());
  jest.useRealTimers();
});

describe('Aufnahme auf Android', () => {
  it('Start und Stopp: nimmt in den Cache-Ordner auf, zeigt Dauer und Pegel, liefert die Datei', async () => {
    await start();
    const uri = mockEar.startRecording.mock.calls[0][0];
    expect(uri).toMatch(/^file:\/\/\/cache\/rezitation-\d+\.wav$/);
    expect(recorder).toMatchObject({ status: 'recording', permission: 'granted', recordingUri: uri });
    expect(mockAudio.modes).toEqual([true]);
    expect(mockAwake).toEqual({ on: 1, off: 0 });

    mockEar.durationMs = 1500;
    await wait(100);
    expect(recorder.durationMs).toBe(1500);
    expect(recorder.level).toBeCloseTo(0.5);

    expect(await stop()).toBe(uri);
    expect(recorder).toMatchObject({ status: 'idle', recordingUri: null, autoStopped: false, durationMs: 0 });
    expect(mockAudio.modes).toEqual([true, false]);
    expect(mockAwake).toEqual({ on: 1, off: 1 });
    expect(onAutoStop).not.toHaveBeenCalled();
  });

  it('nach „Stopp“ läuft das Mikrofon kurz weiter, damit das letzte Wort ganz drauf ist', async () => {
    await start();
    let stopping: Promise<string | null> = Promise.resolve(null);
    await act(async () => void (stopping = recorder.stop()));
    expect(recorder.status).toBe('stopping');
    await wait(STOP_TAIL_MS - 1);
    expect(mockEar.recording).toBe(true);
    await wait(1);
    expect(mockEar.recording).toBe(false);
    expect(await stopping).toBe(mockEar.startRecording.mock.calls[0][0]);
    expect(recorder.status).toBe('idle');
  });

  it('verwerfen: das Mikrofon geht sofort aus, auch mitten im Nachlauf', async () => {
    await start();
    await act(async () => void (await recorder.stop(true)));
    expect(mockEar.recording).toBe(false);

    await start();
    await act(async () => {
      void recorder.stop();
      await jest.advanceTimersByTimeAsync(STOP_TAIL_MS / 2);
      expect(mockEar.recording).toBe(true);
      await recorder.stop(true);
    });
    expect(mockEar.recording).toBe(false);
    expect(recorder.status).toBe('idle');
  });

  it('nach 5 Minuten endet die Aufnahme von selbst und wird ausgeliefert', async () => {
    await start();
    await wait(MAX_RECORDING_MS - 1000);
    expect(recorder.status).toBe('recording');
    await wait(1000);
    expect(recorder).toMatchObject({ status: 'idle', autoStopped: true });
    expect(onAutoStop.mock.calls).toEqual([[mockEar.startRecording.mock.calls[0][0]]]);
    expect(mockEar.recording).toBe(false);
  });

  it('Unterbrechung (Anruf, App im Hintergrund): das bis dahin Gesagte wird ausgeliefert', async () => {
    await start();
    await wait(5000);
    mockEar.recording = false; // Das Modul hört selbst auf, wenn das System das Mikrofon entzieht.
    await wait(100);
    expect(recorder).toMatchObject({ status: 'idle', autoStopped: true });
    expect(onAutoStop).toHaveBeenCalledTimes(1);
  });

  it('Stopp, während die Aufnahme gerade von selbst endet: liefert die Datei genau einmal, über stop()', async () => {
    await start();
    let finish = () => {};
    mockEar.stopRecording.mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)));
    mockEar.recording = false;
    await wait(100);
    expect(recorder.status).toBe('stopping');
    let stopped: string | null = null;
    await act(async () => {
      const pending = recorder.stop();
      finish();
      stopped = await pending;
    });
    expect(stopped).toBe(mockEar.startRecording.mock.calls[0][0]);
    expect(onAutoStop).not.toHaveBeenCalled();
  });

  it('Erlaubnis verweigert: kein Fehler, keine Aufnahme', async () => {
    mockAudio.granted = false;
    await start();
    expect(recorder).toMatchObject({ status: 'idle', permission: 'denied' });
    expect(mockEar.startRecording).not.toHaveBeenCalled();
  });

  it('Mikrofon belegt: deutsche Meldung, danach geht es wieder', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    mockEar.startRecording.mockRejectedValueOnce(new Error('busy'));
    await act(async () => void (await expect(recorder.start()).rejects.toThrow(RECORDER_MESSAGES.startFailed)));
    warn.mockRestore();
    expect(recorder.status).toBe('idle');
    expect(mockAudio.modes).toEqual([true, false]);
    await start();
    expect(recorder.status).toBe('recording');
  });

  it('Stopp bei offenem Erlaubnis-Dialog: danach startet keine Aufnahme mehr', async () => {
    let allow = () => {};
    mockAudio.dialog = new Promise((resolve) => (allow = resolve));
    await act(async () => {
      const starting = recorder.start();
      expect(await recorder.stop()).toBeNull();
      allow();
      await starting;
    });
    expect(recorder.status).toBe('idle');
    expect(mockEar.startRecording).not.toHaveBeenCalled();
  });

  it('Stopp, während das Mikrofon gerade angeht: beendet die Aufnahme und löscht sie', async () => {
    let running = () => {};
    mockEar.startRecording.mockImplementation(async () => {
      await new Promise<void>((resolve) => (running = resolve));
      mockEar.recording = true;
    });
    await act(async () => {
      const starting = recorder.start();
      await jest.advanceTimersByTimeAsync(0);
      await recorder.stop();
      running();
      await starting;
    });
    expect(recorder.status).toBe('idle');
    expect(mockEar.recording).toBe(false);
    expect(mockDeleted).toEqual([mockEar.startRecording.mock.calls[0][0]]);
    expect(mockAudio.modes).toEqual([true, false]);
  });

  it('Bildschirm verlassen: beendet und löscht eine laufende Aufnahme', async () => {
    await start();
    await act(async () => root.unmount());
    expect(mockEar.recording).toBe(false);
    expect(mockDeleted).toEqual([mockEar.startRecording.mock.calls[0][0]]);
    expect(mockAwake).toEqual({ on: 1, off: 1 });
    expect(mockAudio.modes).toEqual([true, false]);
    root = createRoot();
  });

  it('eine neue Aufnahme löscht die vorige Datei', async () => {
    await start();
    await stop();
    await start();
    expect(mockDeleted).toEqual([mockEar.startRecording.mock.calls[0][0]]);
  });
});

describe('Aufräumen beim Start der App', () => {
  it('löscht liegen gebliebene Aufnahmen im Cache und sonst nichts', () => {
    mockCache['file:///cache'] = ['rezitation-1700000000000.wav', 'bild.png', 'rezitation-notiz.txt'];
    mockCache['file:///cache/ExpoAudio'] = ['recording-0A1B.wav'];
    deleteStrayRecordings();
    expect(mockDeleted).toEqual(['file:///cache/rezitation-1700000000000.wav', 'file:///cache/ExpoAudio/recording-0A1B.wav']);
  });

  it('ohne Unterordner (Android) geht es auch', () => {
    delete mockCache['file:///cache/ExpoAudio'];
    mockCache['file:///cache'] = ['rezitation-1.wav'];
    deleteStrayRecordings();
    expect(mockDeleted).toEqual(['file:///cache/rezitation-1.wav']);
  });
});

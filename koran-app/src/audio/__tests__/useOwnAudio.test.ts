/** Eigene Aufnahme anhören, mit nachgestelltem Player: Er springt und spielt nur, was die App ihm sagt. */
import { act, createElement, useLayoutEffect } from 'react';
import { createRoot, type Root } from 'test-renderer';

import { claimAudio, currentAudioOwner, resetAudioFocus, setRecordingActive } from '../audioFocus';
import { AUDIO_MESSAGES } from '../errors';
import { useOwnAudio, type OwnAudio } from '../useOwnAudio';

type Status = { currentTime?: number; isLoaded?: boolean; didJustFinish?: boolean; error?: string | null };
const mockLog: string[] = [];
const mockPlayer = {
  listener: null as ((status: Status) => void) | null,
  addListener(_event: string, listener: (status: Status) => void) {
    mockPlayer.listener = listener;
    return { remove: () => (mockPlayer.listener = null) };
  },
  replace: ({ uri }: { uri: string }) => void mockLog.push(`replace ${uri}`),
  seekTo: async (s: number, before?: number, after?: number) => void mockLog.push(`seek ${s} ${before} ${after}`),
  play: () => void mockLog.push('play'),
  pause: () => void mockLog.push('pause'),
};
jest.mock('expo-audio', () => ({ useAudioPlayer: () => mockPlayer, setAudioModeAsync: async () => undefined }));

let root: Root;
let own: OwnAudio;
function Probe(): null {
  const current = useOwnAudio();
  useLayoutEffect(() => {
    own = current;
  });
  return null;
}
const status = (s: Status) => act(async () => mockPlayer.listener?.({ currentTime: 0, isLoaded: true, didJustFinish: false, error: null, ...s }));
const play = (...args: Parameters<OwnAudio['play']>) => act(async () => void own.play(...args));
const A = 'file:///a.wav';

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  resetAudioFocus();
  root = createRoot();
  await act(async () => root.render(createElement(Probe)));
  mockLog.length = 0;
});
afterEach(async () => {
  await act(async () => root.unmount());
  jest.useRealTimers();
});

/** Lädt, springt und spielt; danach ist das Protokoll leer. */
async function playing(range?: { startMs: number; endMs?: number }) {
  await play(A, 'k', range);
  await status({});
  mockLog.length = 0;
}

describe('useOwnAudio', () => {
  it('lädt die Datei, springt genau zur Stelle und spielt erst dann', async () => {
    await play(A, '1:2', { startMs: 1500, endMs: 3000 });
    expect(own.playingKey).toBe('1:2');
    await status({ isLoaded: false });
    expect(mockLog).toEqual(['pause', `replace ${A}`]);
    await status({});
    expect(mockLog.slice(2)).toEqual(['seek 1.5 0 0', 'play']);
  });

  it('endet am Ende des Ausschnitts; eine alte Stelle direkt nach dem Springen zählt nicht', async () => {
    await playing({ startMs: 1500, endMs: 3000 });
    await status({ currentTime: 9 });
    expect(own.playingKey).toBe('k');
    await status({ currentTime: 1.6 });
    await status({ currentTime: 2.95 });
    expect(own.playingKey).toBe('k');
    await status({ currentTime: 3.02 });
    expect(own.playingKey).toBeNull();
    expect(mockLog).toEqual(['pause']);
    expect(currentAudioOwner()).toBeNull();
  });

  it('meldet der Player nichts mehr, endet der Ausschnitt trotzdem', async () => {
    await playing({ startMs: 0, endMs: 1000 });
    await act(async () => void jest.advanceTimersByTime(1900));
    expect(own.playingKey).toBe('k');
    await act(async () => void jest.advanceTimersByTime(200));
    expect(own.playingKey).toBeNull();
  });

  it('dieselbe Datei nochmal: springt sofort, ohne neu zu laden; der alte Ausschnitt beendet den neuen nicht', async () => {
    await playing({ startMs: 0, endMs: 1000 });
    await play(A, 'b', { startMs: 5000, endMs: 9000 });
    expect(mockLog).toEqual(['pause', 'seek 5 0 0', 'play']);
    await act(async () => void jest.advanceTimersByTime(3000));
    expect(own.playingKey).toBe('b');
  });

  it('zweiter Tipp, bevor die Datei geladen ist: springt erst nach dem Laden, und zwar zur zweiten Stelle', async () => {
    await play(A, 'a', { startMs: 1000, endMs: 2000 });
    await play(A, 'b', { startMs: 5000, endMs: 6000 });
    expect(mockLog.filter((x) => x.startsWith('seek'))).toEqual([]);
    await status({});
    expect(mockLog.slice(-2)).toEqual(['seek 5 0 0', 'play']);
    expect(own.playingKey).toBe('b');
  });

  it('ohne Ende: spielt bis zum Schluss und sagt, wo es gerade ist', async () => {
    await playing({ startMs: 2000 });
    expect(own.positionMs).toBe(2000);
    await status({ currentTime: 4.2 });
    expect(own.positionMs).toBe(4200);
    await status({ didJustFinish: true });
    expect(own).toMatchObject({ playingKey: null, positionMs: null });
  });

  it('während einer Aufnahme bleibt es still, eine beginnende Aufnahme hält an', async () => {
    await playing();
    await act(async () => setRecordingActive(true));
    expect(own.playingKey).toBeNull();
    mockLog.length = 0;
    await play(A, 'k');
    expect(own).toMatchObject({ playingKey: null, error: AUDIO_MESSAGES.busy });
    expect(mockLog).toEqual([]);
  });

  it('übernimmt ein anderer den Ton, ist Schluss', async () => {
    await playing();
    await act(async () => void claimAudio('word', () => undefined));
    expect(own.playingKey).toBeNull();
    expect(currentAudioOwner()).toBe('word');
  });

  it('Datei nicht abspielbar: verständliche Meldung, beim nächsten Mal wird neu geladen', async () => {
    await play(A, 'k');
    await status({ isLoaded: false, error: 'boom' });
    expect(own).toMatchObject({ playingKey: null, error: AUDIO_MESSAGES.ownAudio });
    mockLog.length = 0;
    await play(A, 'k');
    expect(mockLog).toContain(`replace ${A}`);
  });
});

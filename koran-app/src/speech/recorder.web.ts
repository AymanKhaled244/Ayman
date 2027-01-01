/** Web-Fassung von `recorder.ts`: gleiche Schnittstelle, Aufnahme über `web/microphone.ts`. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { openMicrophone, toWav, type Microphone } from './web/microphone';
import { setRunning } from './web/live';

export type RecorderStatus = 'idle' | 'recording' | 'stopping';
export type MicPermission = 'unknown' | 'granted' | 'denied';

export interface RecitationRecorder {
  status: RecorderStatus;
  durationMs: number;
  level: number;
  permission: MicPermission;
  start(): Promise<void>;
  stop(now?: boolean): Promise<string | null>;
  autoStopped: boolean;
  recordingUri: string | null;
}

export interface RecitationRecorderOptions {
  onAutoStop?: (uri: string | null) => void;
}

export const MAX_RECORDING_MS = 5 * 60 * 1000;
export const STOP_TAIL_MS = 400;

export const RECORDER_MESSAGES = {
  startFailed: 'Die Aufnahme konnte nicht gestartet werden. Bitte schließe andere Apps, die das Mikrofon nutzen, und versuche es erneut.',
} as const;

/** Im Browser gibt es keinen Weg in die Einstellungen; neu laden lässt Safari noch einmal fragen. */
export function openAppSettings(): Promise<void> {
  location.reload();
  return Promise.resolve();
}

export function deleteRecording(uri: string | null | undefined): void {
  if (uri?.startsWith('blob:')) URL.revokeObjectURL(uri);
}

export function deleteStrayRecordings(): void {
  // Aufnahmen liegen nur im Arbeitsspeicher
}

interface Run {
  uri: string;
  microphone: Microphone;
  startedAt: number;
}

const setAudioSession = (type: 'auto' | 'playback'): void => {
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = type;
};

export function useRecitationRecorder({ onAutoStop }: RecitationRecorderOptions = {}): RecitationRecorder {
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [permission, setPermission] = useState<MicPermission>('unknown');
  const [autoStopped, setAutoStopped] = useState(false);
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const [meter, setMeter] = useState({ durationMs: 0, level: 0 });
  const run = useRef<Run | null>(null);
  const wanted = useRef(false);
  const finishing = useRef<Promise<string | null> | null>(null);
  const waiting = useRef<string | null>(null);
  const cutTail = useRef<(() => void) | null>(null);
  const onAutoStopRef = useRef(onAutoStop);
  useLayoutEffect(() => {
    onAutoStopRef.current = onAutoStop;
  });

  const finish = useCallback((auto: boolean, tail: boolean): Promise<string | null> => {
    const current = run.current;
    if (!current) return Promise.resolve(null);
    finishing.current ??= (async () => {
      setStatus('stopping');
      setRecordingUri(null);
      if (tail) {
        await new Promise<void>((resolve) => {
          cutTail.current = resolve;
          setTimeout(resolve, STOP_TAIL_MS);
        });
        cutTail.current = null;
      }
      current.microphone.close();
      run.current = null;
      setRunning(null);
      const uri = URL.createObjectURL(toWav(current.microphone.parts));
      setAutoStopped(auto);
      setStatus('idle');
      if (auto && wanted.current) {
        waiting.current = uri;
        onAutoStopRef.current?.(uri);
      }
      return uri;
    })().finally(() => {
      finishing.current = null;
    });
    return finishing.current;
  }, []);

  const start = useCallback(async (): Promise<void> => {
    if (run.current || finishing.current) return;
    wanted.current = true;
    waiting.current = null;
    setAutoStopped(false);
    setAudioSession('auto'); // 'playback' sperrt das Mikrofon
    const context = new AudioContext(); // noch im Tippen, sonst bleibt er am iPhone stumm
    let microphone: Microphone;
    try {
      microphone = await openMicrophone(context, () => void finish(true, false));
    } catch (error) {
      context.close().catch(() => undefined);
      const name = (error as { name?: string }).name;
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setPermission('denied');
        return;
      }
      throw new Error(RECORDER_MESSAGES.startFailed);
    }
    setPermission('granted');
    if (!wanted.current) {
      microphone.close();
      return;
    }
    const uri = `live:${Date.now()}`;
    run.current = { uri, microphone, startedAt: Date.now() };
    setRunning({ uri, parts: microphone.parts });
    setRecordingUri(uri);
    setStatus('recording');
  }, [finish]);

  const stop = useCallback(
    async (now = false): Promise<string | null> => {
      wanted.current = false;
      if (now) cutTail.current?.();
      if (finishing.current) return finishing.current;
      if (run.current) return finish(false, !now);
      const uri = waiting.current;
      waiting.current = null;
      return uri;
    },
    [finish],
  );

  const recording = status === 'recording';
  useEffect(() => {
    if (!recording) return undefined;
    const timer = setInterval(() => {
      const current = run.current;
      if (!current) return;
      const durationMs = Date.now() - current.startedAt;
      setMeter({ durationMs, level: current.microphone.level() });
      if (durationMs >= MAX_RECORDING_MS) void finish(true, false);
    }, 100);
    return () => clearInterval(timer);
  }, [finish, recording]);

  // Bildschirm verlassen: Mikrofon sofort zu.
  useEffect(
    () => () => {
      wanted.current = false;
      run.current?.microphone.close();
      run.current = null;
      setRunning(null);
    },
    [],
  );

  return useMemo(
    () => ({ status, permission, autoStopped, recordingUri, start, stop, durationMs: recording ? meter.durationMs : 0, level: recording ? meter.level : 0 }),
    [autoStopped, meter, permission, recording, recordingUri, start, status, stop],
  );
}

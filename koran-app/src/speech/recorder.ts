/**
 * Aufnahme der Rezitation als WAV: 16 kHz, mono, 16 bit – genau das, was das Buchstaben-Modell braucht.
 *
 * iOS: expo-audio (AVAudioRecorder). Android: eigenes Modul `quran-ear`, weil expo-audio dort
 * kein WAV schreiben kann; die Mikrofon-Erlaubnis läuft auf beiden über expo-audio.
 *
 * expo-audio wird erst geladen, wenn die Spracherkennung unterstützt wird (in Jest
 * stürzt schon der Import ab; in Web/Expo Go ist Aufnehmen ohne Erkennung sinnlos).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';

import type { RecordingOptions } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

import * as quranEar from '../../modules/quran-ear';
import { setAllowHapticsDuringRecording } from '../../modules/recording-haptics';
import { isSpeechSupported, unsupportedReason } from './support';

type ExpoAudioModule = typeof import('expo-audio');
type FileSystemModule = typeof import('expo-file-system');

export type RecorderStatus = 'idle' | 'recording' | 'stopping';
export type MicPermission = 'unknown' | 'granted' | 'denied';

export interface RecitationRecorder {
  status: RecorderStatus;
  /** Dauer der laufenden Aufnahme in ms */
  durationMs: number;
  /** Lautstärke 0..1 (−60 dB → 0, 0 dB → 1) */
  level: number;
  permission: MicPermission;
  /**
   * Startet die Aufnahme. Fragt beim ersten Mal nach der Mikrofon-Erlaubnis.
   * Wird die Erlaubnis verweigert, kehrt `start()` OHNE Fehler zurück und
   * `permission` ist 'denied' (Oberfläche zeigt dann den Weg zu den Einstellungen,
   * siehe `openAppSettings()`). Andere Probleme → Error mit deutscher Meldung.
   */
  start(): Promise<void>;
  /**
   * Stoppt die Aufnahme und liefert die WAV-URI (file://…) oder null. Nimmt vorher noch `STOP_TAIL_MS` lang
   * auf; `now` lässt das weg, wenn die Aufnahme sowieso verworfen wird (Zurücksetzen, Verlassen).
   */
  stop(now?: boolean): Promise<string | null>;
  /** true, wenn die letzte Aufnahme automatisch beendet wurde (5-Minuten-Grenze oder Unterbrechung). */
  autoStopped: boolean;
  /**
   * Datei der LAUFENDEN Aufnahme (wächst während der Aufnahme, für die Live-Erkennung).
   * `null`, solange nicht aufgenommen wird.
   */
  recordingUri: string | null;
}

export interface RecitationRecorderOptions {
  /**
   * Wird aufgerufen, wenn die Aufnahme ohne `stop()` endet: nach 5 Minuten oder
   * bei einer Unterbrechung (z. B. Anruf). Bekommt die WAV-URI.
   */
  onAutoStop?: (uri: string | null) => void;
}

/** Maximale Aufnahmedauer: danach wird automatisch gestoppt. */
export const MAX_RECORDING_MS = 5 * 60 * 1000;

/**
 * Nachlauf nach „Stopp“: Was man kurz vor dem Tippen spricht, steckt noch im Puffer des Mikrofons.
 * Ohne Nachlauf fehlt das Ende des letzten Worts.
 */
export const STOP_TAIL_MS = 400;

export const RECORDER_MESSAGES = {
  startFailed:
    'Die Aufnahme konnte nicht gestartet werden. Bitte schließe andere Apps, die das Mikrofon nutzen, und versuche es erneut.',
  stopFailed: 'Die Aufnahme konnte nicht beendet werden. Bitte versuche es erneut.',
} as const;

/** Nur iOS: WAV LinearPCM 16 kHz mono 16 bit little-endian, mit Pegelmessung. */
export const RECORDING_OPTIONS: RecordingOptions = {
  extension: '.wav',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 256000, // 16000 Hz · 16 bit · 1 Kanal
  isMeteringEnabled: true,
  ios: {
    extension: '.wav',
    outputFormat: 'lpcm', // IOSOutputFormat.LINEARPCM
    audioQuality: 127, // AudioQuality.MAX
    sampleRate: 16000,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  // Pflichtangaben für expo-audio; auf Android und im Web wird damit nie aufgenommen.
  android: {
    extension: '.m4a',
    outputFormat: 'mpeg4',
    audioEncoder: 'aac',
    sampleRate: 16000,
  },
  web: {
    mimeType: 'audio/webm',
    bitsPerSecond: 128000,
  },
};

/** Pegel in dB (−160…0) → 0..1, linear zwischen −60 dB und 0 dB. */
export function meteringToLevel(db: number | null | undefined): number {
  if (typeof db !== 'number' || !Number.isFinite(db)) return 0;
  const level = (db + 60) / 60;
  return Math.min(1, Math.max(0, level));
}

/** Öffnet die Einstellungen der App (dort kann das Mikrofon erlaubt werden). */
export function openAppSettings(): Promise<void> {
  return Linking.openSettings();
}

/**
 * Löscht eine Aufnahme vom Gerät (z. B. nach der Auswertung). Fehler werden ignoriert.
 * Aufnahmen liegen im Cache-Ordner der App und verlassen nie das Gerät.
 */
export function deleteRecording(uri: string | null | undefined): void {
  if (!uri || !isSpeechSupported()) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File } = require('expo-file-system') as FileSystemModule;
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // ignorieren
  }
}

const RECORDING_FILE = /^(rezitation|recording)-.+\.wav$/;

/**
 * Räumt beim Start der App auf: Wurde sie beendet, während noch ein Ergebnis offen war, liegt dessen
 * Aufnahme noch im Cache-Ordner (Android: direkt darin, iOS: im Unterordner von expo-audio).
 */
export function deleteStrayRecordings(): void {
  if (!isSpeechSupported()) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Directory, File, Paths } = require('expo-file-system') as FileSystemModule;
    for (const folder of [new Directory(Paths.cache), new Directory(Paths.cache, 'ExpoAudio')]) {
      if (!folder.exists) continue;
      for (const item of folder.list()) if (item instanceof File && RECORDING_FILE.test(item.name)) deleteRecording(item.uri);
    }
  } catch {
    // ignorieren
  }
}

let audioModule: ExpoAudioModule | null = null;
function expoAudio(): ExpoAudioModule {
  if (!audioModule) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    audioModule = require('expo-audio') as ExpoAudioModule;
  }
  return audioModule;
}

function mapPermission(response: { granted: boolean; status: string }): MicPermission {
  if (response.granted) return 'granted';
  if (response.status === 'denied') return 'denied';
  return 'unknown';
}

/** Audio-Sitzung zurück auf Wiedergabe, damit Abspielen danach normal klingt. */
async function resetAudioMode(): Promise<void> {
  try {
    await expoAudio().setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  } catch {
    // ignorieren
  }
}

// ---------------------------------------------------------------------------
// Aufnahmegerät je System
// ---------------------------------------------------------------------------

interface AudioSource {
  /** Beginnt eine neue Datei. */
  begin(): Promise<void>;
  /** Beendet die Aufnahme; danach ist die Datei vollständig. */
  end(): Promise<void>;
  /** Datei der laufenden bzw. letzten Aufnahme. */
  uri(): string | null;
  /** Stand der laufenden Aufnahme, etwa alle 100 ms neu. */
  state: { recording: boolean; durationMs: number; meteringDb?: number };
}

function useIosSource(active: boolean): AudioSource {
  const audio = expoAudio();
  const recorder = audio.useAudioRecorder(RECORDING_OPTIONS);
  const recState = audio.useAudioRecorderState(recorder, active ? 100 : 1000);
  const actions = useMemo(
    () => ({
      begin: async () => {
        // iOS unterdrückt Haptik während einer Aufnahme, außer man erlaubt sie ausdrücklich.
        setAllowHapticsDuringRecording(true);
        await recorder.prepareToRecordAsync();
        // forDuration als native Sicherung; der JS-Timer liefert die URI sauber aus.
        recorder.record({ forDuration: MAX_RECORDING_MS / 1000 + 1 });
      },
      end: () => recorder.stop(),
      uri: () => recorder.uri ?? null,
    }),
    [recorder],
  );
  return {
    ...actions,
    state: { recording: recState.isRecording, durationMs: recState.durationMillis ?? 0, meteringDb: recState.metering },
  };
}

function useAndroidSource(active: boolean): AudioSource {
  const [state, setState] = useState(quranEar.recordingState);
  const uriRef = useRef<string | null>(null);

  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setState(quranEar.recordingState()), 100);
    return () => clearInterval(timer);
  }, [active]);

  const actions = useMemo(
    () => ({
      begin: async () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { File, Paths } = require('expo-file-system') as FileSystemModule;
        const uri = new File(Paths.cache, `rezitation-${Date.now()}.wav`).uri;
        await quranEar.startRecording(uri);
        uriRef.current = uri;
        setState(quranEar.recordingState());
      },
      end: () => quranEar.stopRecording(),
      uri: () => uriRef.current,
    }),
    [],
  );
  return { ...actions, state };
}

/** Das System wechselt nicht zur Laufzeit → Hook-Reihenfolge bleibt stabil. */
const useAudioSource = Platform.OS === 'android' ? useAndroidSource : useIosSource;

/** Ohne das geht der Bildschirm nach kurzer Zeit aus; Android nimmt der App dann auch das Mikrofon weg. */
const KEEP_AWAKE_TAG = 'rezitation';

// ---------------------------------------------------------------------------
// Echte Aufnahme (installierte App)
// ---------------------------------------------------------------------------

function useNativeRecitationRecorder(options?: RecitationRecorderOptions): RecitationRecorder {
  const audio = expoAudio();
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [permission, setPermission] = useState<MicPermission>('unknown');
  const [autoStopped, setAutoStopped] = useState(false);
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const recording = status === 'recording';
  const { begin, end, uri: sourceUri, state: source } = useAudioSource(recording);

  const statusRef = useRef<RecorderStatus>('idle');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenRecordingRef = useRef(false);
  const pendingUriRef = useRef<string | null>(null);
  const lastUriRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  /** Von `start()` bis `stop()`/Verlassen des Bildschirms: Soll gerade aufgenommen werden? */
  const wantedRef = useRef(false);
  const startingRef = useRef<Promise<void> | null>(null);
  const finishingRef = useRef<Promise<string | null> | null>(null);
  /** Beendet einen laufenden Nachlauf sofort. */
  const cutTailRef = useRef<(() => void) | null>(null);
  const onAutoStop = options?.onAutoStop;
  const onAutoStopRef = useRef(onAutoStop);
  useLayoutEffect(() => {
    onAutoStopRef.current = onAutoStop;
  }, [onAutoStop]);

  const updateStatus = useCallback((next: RecorderStatus) => {
    statusRef.current = next;
    if (mountedRef.current) setStatus(next);
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!recording) return undefined;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    };
  }, [recording]);

  // Erlaubnis beim Start einmal abfragen (ohne Dialog).
  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    audio
      .getRecordingPermissionsAsync()
      .then((response) => {
        if (!cancelled) setPermission(mapPermission(response));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [audio]);

  const finishNow = useCallback(
    async (reason: 'manual' | 'auto', tail: boolean): Promise<string | null> => {
      updateStatus('stopping');
      clearTimer();
      if (mountedRef.current) setRecordingUri(null);
      if (tail) {
        await new Promise<void>((resolve) => {
          cutTailRef.current = resolve;
          timerRef.current = setTimeout(resolve, STOP_TAIL_MS);
        });
        cutTailRef.current = null;
        clearTimer();
      }
      let uri: string | null = null;
      try {
        await end();
        uri = sourceUri();
      } catch (error) {
        uri = sourceUri();
        if (reason === 'manual' && !uri) {
          await resetAudioMode();
          updateStatus('idle');
          throw new Error(RECORDER_MESSAGES.stopFailed);
        }
        if (__DEV__) console.warn('[speech] Aufnahme-Stopp fehlgeschlagen', error);
      }
      await resetAudioMode();
      seenRecordingRef.current = false;
      lastUriRef.current = uri;
      if (mountedRef.current) {
        setAutoStopped(reason === 'auto');
      }
      updateStatus('idle');
      // Kam währenddessen `stop()`, liefert das die Datei aus.
      if (reason === 'auto' && wantedRef.current) {
        pendingUriRef.current = uri;
        onAutoStopRef.current?.(uri);
      }
      return uri;
    },
    [end, sourceUri, clearTimer, updateStatus],
  );

  /** Gemeinsamer Stopp-Pfad für Knopf, 5-Minuten-Grenze und Unterbrechung. */
  const finish = useCallback(
    (reason: 'manual' | 'auto', tail = false): Promise<string | null> => {
      finishingRef.current ??= finishNow(reason, tail).finally(() => {
        finishingRef.current = null;
      });
      return finishingRef.current;
    },
    [finishNow],
  );

  const startNow = useCallback(async (): Promise<void> => {
    const response = await audio.requestRecordingPermissionsAsync();
    const mapped = mapPermission(response);
    setPermission(mapped === 'unknown' ? 'denied' : mapped);
    if (!response.granted || !wantedRef.current) return;

    // Die vorige Aufnahme wird nicht mehr gebraucht → vom Gerät löschen.
    deleteRecording(lastUriRef.current);
    lastUriRef.current = null;
    pendingUriRef.current = null;
    seenRecordingRef.current = false;
    setAutoStopped(false);
    try {
      // .playAndRecord: der sanfte Fehler-Ton darf während der Aufnahme mitspielen.
      await audio.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await begin();
    } catch (error) {
      if (__DEV__) console.warn('[speech] Aufnahme-Start fehlgeschlagen', error);
      await resetAudioMode();
      updateStatus('idle');
      throw new Error(RECORDER_MESSAGES.startFailed);
    }
    if (!wantedRef.current) {
      await end().catch(() => undefined);
      deleteRecording(sourceUri());
      await resetAudioMode();
      return;
    }
    updateStatus('recording');
    setRecordingUri(sourceUri());
    clearTimer();
    timerRef.current = setTimeout(() => {
      void finish('auto');
    }, MAX_RECORDING_MS);
  }, [audio, begin, end, sourceUri, finish, clearTimer, updateStatus]);

  const start = useCallback((): Promise<void> => {
    if (statusRef.current !== 'idle') return Promise.resolve();
    wantedRef.current = true;
    startingRef.current ??= startNow().finally(() => {
      startingRef.current = null;
    });
    return startingRef.current;
  }, [startNow]);

  const stop = useCallback(async (now = false): Promise<string | null> => {
    wantedRef.current = false;
    if (now) cutTailRef.current?.();
    if (statusRef.current !== 'idle') return finish('manual', !now);
    // Nach automatischem Stopp: die fertige Aufnahme einmalig ausliefern.
    const pending = pendingUriRef.current;
    pendingUriRef.current = null;
    return pending;
  }, [finish]);

  // Unterbrechung erkennen (Anruf, Siri, App im Hintergrund): Das Gerät nimmt nicht mehr auf,
  // obwohl wir "recording" sind → wie automatischer Stopp behandeln.
  useEffect(() => {
    if (status !== 'recording') return;
    if (source.recording) {
      seenRecordingRef.current = true;
    } else if (seenRecordingRef.current) {
      void finish('auto');
    }
  }, [status, source.recording, finish]);

  // Beim Verlassen des Bildschirms: Aufnahme beenden und löschen, Audio-Modus zurücksetzen.
  useEffect(() => {
    return () => {
      mountedRef.current = false;
      wantedRef.current = false;
      cutTailRef.current?.();
      clearTimer();
      if (statusRef.current === 'recording') {
        statusRef.current = 'idle';
        end()
          .catch(() => undefined)
          .finally(() => {
            deleteRecording(sourceUri());
            void resetAudioMode();
          });
      }
    };
  }, [end, sourceUri, clearTimer]);

  return {
    status,
    durationMs: recording ? Math.max(0, source.durationMs) : 0,
    level: recording ? meteringToLevel(source.meteringDb) : 0,
    permission,
    start,
    stop,
    autoStopped,
    recordingUri: recording ? recordingUri : null,
  };
}

// ---------------------------------------------------------------------------
// Ersatz ohne Spracherkennung (Web, Expo Go, Jest)
// ---------------------------------------------------------------------------

function useUnsupportedRecitationRecorder(_options?: RecitationRecorderOptions): RecitationRecorder {
  const start = useCallback(async (): Promise<void> => {
    throw new Error(unsupportedReason());
  }, []);
  const stop = useCallback(async (): Promise<string | null> => null, []);
  return {
    status: 'idle',
    durationMs: 0,
    level: 0,
    permission: 'unknown',
    start,
    stop,
    autoStopped: false,
    recordingUri: null,
  };
}

/**
 * React-Hook für die Aufnahme der Rezitation.
 * Die Umgebung ändert sich zur Laufzeit nicht, deshalb wird die Variante einmal
 * beim Laden gewählt (Hook-Reihenfolge bleibt stabil).
 */
export const useRecitationRecorder: (options?: RecitationRecorderOptions) => RecitationRecorder =
  isSpeechSupported() ? useNativeRecitationRecorder : useUnsupportedRecitationRecorder;

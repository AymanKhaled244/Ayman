/**
 * Aufnahme der Rezitation mit expo-audio.
 *
 * iOS: AVAudioRecorder, WAV (LinearPCM), 16 kHz, mono, 16 bit, little-endian,
 * Ganzzahl – genau das Format, das whisper.cpp erwartet (keine Umrechnung nötig).
 *
 * Android: TODO – MediaRecorder kann kein WAV schreiben. Später entweder
 * `useAudioStream` + `startFileRecordingAsync({ format: 'wav' })` aus expo-audio
 * (liefert PCM-WAV; whisper.rn rechnet die Abtastrate selbst um) oder die eigene
 * Aufnahme von whisper.rn verwenden. Bis dahin wirft `start()` auf Android einen
 * deutschen Fehler.
 *
 * expo-audio wird erst geladen, wenn die Spracherkennung unterstützt wird (in Jest
 * stürzt schon der Import ab; in Web/Expo Go ist Aufnehmen ohne Erkennung sinnlos).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';

import type { RecordingOptions } from 'expo-audio';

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
  /** Stoppt die Aufnahme und liefert die WAV-URI (file://…) oder null. */
  stop(): Promise<string | null>;
  /** URI der letzten fertigen Aufnahme (auch nach automatischem Stopp). */
  lastUri: string | null;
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

export const RECORDER_MESSAGES = {
  androidNotYet:
    'Die Aufnahme für die Prüfung ist auf Android noch nicht fertig. Lesen und Auswendiglernen ohne Prüfung gehen trotzdem.',
  startFailed:
    'Die Aufnahme konnte nicht gestartet werden. Bitte schließe andere Apps, die das Mikrofon nutzen, und versuche es erneut.',
  stopFailed: 'Die Aufnahme konnte nicht beendet werden. Bitte versuche es erneut.',
} as const;

/** iOS: WAV LinearPCM 16 kHz mono 16 bit little-endian, mit Pegelmessung. */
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
  // TODO(android): MediaRecorder liefert kein WAV – wird nicht benutzt, start() wirft vorher.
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

/** Pegel in dB (iOS: −160…0) → 0..1, linear zwischen −60 dB und 0 dB. */
export function meteringToLevel(db: number | null | undefined): number {
  if (typeof db !== 'number' || !Number.isFinite(db)) return 0;
  const level = (db + 60) / 60;
  return Math.min(1, Math.max(0, level));
}

/** Öffnet die App-Einstellungen von iOS (dort kann das Mikrofon erlaubt werden). */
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
// Echte Aufnahme (iOS-/Android-Build mit whisper.rn)
// ---------------------------------------------------------------------------

function useNativeRecitationRecorder(options?: RecitationRecorderOptions): RecitationRecorder {
  const audio = expoAudio();
  const recorder = audio.useAudioRecorder(RECORDING_OPTIONS);
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [permission, setPermission] = useState<MicPermission>('unknown');
  const [lastUri, setLastUri] = useState<string | null>(null);
  const [autoStopped, setAutoStopped] = useState(false);
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const recState = audio.useAudioRecorderState(recorder, status === 'recording' ? 100 : 1000);

  const statusRef = useRef<RecorderStatus>('idle');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenRecordingRef = useRef(false);
  const pendingUriRef = useRef<string | null>(null);
  const lastUriRef = useRef<string | null>(null);
  const onAutoStopRef = useRef(options?.onAutoStop);
  onAutoStopRef.current = options?.onAutoStop;
  const mountedRef = useRef(true);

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

  /** Gemeinsamer Stopp-Pfad für Knopf, 5-Minuten-Grenze und Unterbrechung. */
  const finish = useCallback(
    async (reason: 'manual' | 'auto'): Promise<string | null> => {
      if (statusRef.current !== 'recording') return null;
      updateStatus('stopping');
      clearTimer();
      if (mountedRef.current) setRecordingUri(null);
      let uri: string | null = null;
      try {
        await recorder.stop();
        uri = recorder.uri ?? null;
      } catch (error) {
        uri = recorder.uri ?? null;
        if (reason === 'manual' && !uri) {
          await resetAudioMode();
          updateStatus('idle');
          throw new Error(RECORDER_MESSAGES.stopFailed);
        }
        if (__DEV__) console.warn('[speech] recorder.stop fehlgeschlagen', error);
      }
      await resetAudioMode();
      seenRecordingRef.current = false;
      lastUriRef.current = uri;
      if (mountedRef.current) {
        setLastUri(uri);
        setAutoStopped(reason === 'auto');
      }
      updateStatus('idle');
      if (reason === 'auto') {
        pendingUriRef.current = uri;
        onAutoStopRef.current?.(uri);
      }
      return uri;
    },
    [recorder, clearTimer, updateStatus],
  );

  const start = useCallback(async (): Promise<void> => {
    if (Platform.OS === 'android') {
      // TODO(android): WAV-Aufnahme über useAudioStream oder whisper.rn einbauen.
      throw new Error(RECORDER_MESSAGES.androidNotYet);
    }
    if (statusRef.current !== 'idle') return;

    const response = await audio.requestRecordingPermissionsAsync();
    const mapped = mapPermission(response);
    setPermission(mapped === 'unknown' ? 'denied' : mapped);
    if (!response.granted) return;

    // Die vorige Aufnahme wird nicht mehr gebraucht → vom Gerät löschen.
    deleteRecording(lastUriRef.current);
    lastUriRef.current = null;
    pendingUriRef.current = null;
    seenRecordingRef.current = false;
    setAutoStopped(false);
    try {
      // .playAndRecord: der sanfte Fehler-Ton darf während der Aufnahme mitspielen.
      await audio.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      // iOS unterdrückt Haptik während einer Aufnahme, außer man erlaubt sie ausdrücklich.
      setAllowHapticsDuringRecording(true);
      await recorder.prepareToRecordAsync();
      // forDuration als native Sicherung; der JS-Timer liefert die URI sauber aus.
      recorder.record({ forDuration: MAX_RECORDING_MS / 1000 + 1 });
    } catch (error) {
      if (__DEV__) console.warn('[speech] Aufnahme-Start fehlgeschlagen', error);
      await resetAudioMode();
      updateStatus('idle');
      throw new Error(RECORDER_MESSAGES.startFailed);
    }
    updateStatus('recording');
    setRecordingUri(recorder.uri ?? null);
    clearTimer();
    timerRef.current = setTimeout(() => {
      void finish('auto');
    }, MAX_RECORDING_MS);
  }, [audio, recorder, finish, clearTimer, updateStatus]);

  const stop = useCallback(async (): Promise<string | null> => {
    if (statusRef.current === 'recording') return finish('manual');
    // Nach automatischem Stopp: die fertige Aufnahme einmalig ausliefern.
    const pending = pendingUriRef.current;
    pendingUriRef.current = null;
    return pending;
  }, [finish]);

  // Unterbrechung erkennen (Anruf, Siri, Medien-Reset): Recorder läuft nicht mehr,
  // obwohl wir "recording" sind → wie automatischer Stopp behandeln.
  useEffect(() => {
    if (status !== 'recording') return;
    if (recState.isRecording) {
      seenRecordingRef.current = true;
    } else if (seenRecordingRef.current) {
      void finish('auto');
    }
  }, [status, recState.isRecording, finish]);

  // Beim Verlassen des Bildschirms: Aufnahme beenden, Audio-Modus zurücksetzen.
  useEffect(() => {
    return () => {
      mountedRef.current = false;
      clearTimer();
      if (statusRef.current === 'recording') {
        statusRef.current = 'idle';
        recorder
          .stop()
          .catch(() => undefined)
          .finally(() => {
            void resetAudioMode();
          });
      }
    };
  }, [recorder, clearTimer]);

  const recording = status === 'recording';
  return {
    status,
    durationMs: recording ? Math.max(0, recState.durationMillis ?? 0) : 0,
    level: recording ? meteringToLevel(recState.metering) : 0,
    permission,
    start,
    stop,
    lastUri,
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
    lastUri: null,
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

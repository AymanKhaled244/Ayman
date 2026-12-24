/**
 * Die eigene Aufnahme anhören: einen Ausschnitt (Ergebnis) oder ab einer Stelle bis zum Schluss („Meine Aufnahmen“).
 * Ein Player; teilt sich den Ton mit Wort-Audio und Rezitation (`audioFocus`). Spielt nie während einer Aufnahme.
 */
import { useAudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';

import { claimAudio, isRecordingActive, releaseAudio, subscribeRecording } from './audioFocus';
import { enterPlaybackMode, leavePlaybackMode } from './audioMode';
import { AUDIO_MESSAGES } from './errors';

/** So oft meldet der Player seine Stelle; so genau endet ein Ausschnitt. */
const TICK_MS = 50;
/** Feiner braucht die Anzeige die Stelle nicht. */
const POSITION_STEP_MS = 200;
/** Kommt keine Meldung mehr, endet der Ausschnitt spätestens so lange nach seiner Dauer. */
const OVERTIME_MS = 1000;

interface Run {
  uri: string;
  startMs: number;
  /** ohne: bis zum Schluss */
  endMs?: number;
  phase: 'loading' | 'seeking' | 'playing';
  /** Der Player war schon im Ausschnitt. Direkt nach dem Springen kann er noch die alte Stelle melden. */
  inside: boolean;
}

export interface OwnAudio {
  /** Spielt `uri` ab `startMs`. `false`, wenn es nicht ging (Grund steht in `error`). */
  play(uri: string, key: string, range?: { startMs: number; endMs?: number }): boolean;
  stop(): void;
  /** `key` vom letzten `play`, solange es klingt */
  playingKey: string | null;
  /** Stelle in ms, nur beim Anhören bis zum Schluss */
  positionMs: number | null;
  error: string | null;
  clearError(): void;
}

export function useOwnAudio(): OwnAudio {
  const player = useAudioPlayer(null, { updateInterval: TICK_MS });
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [positionMs, setPositionMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useRef<Run | null>(null);
  const loadedUri = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);

  /** Still, ohne den Audio-Modus anzufassen (jemand anderes übernimmt gerade). */
  const halt = useCallback(() => {
    run.current = null;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    try {
      player.pause();
    } catch {
      // Player schon freigegeben
    }
    if (!mounted.current) return;
    setPlayingKey(null);
    setPositionMs(null);
  }, [player]);

  const stop = useCallback(() => {
    if (!run.current) return;
    halt();
    releaseAudio(halt);
    void leavePlaybackMode();
  }, [halt]);

  const fail = useCallback(() => {
    loadedUri.current = null;
    if (mounted.current) setError(AUDIO_MESSAGES.ownAudio);
    stop();
  }, [stop]);

  /** Die Datei ist geladen: zur Stelle springen, dann spielen. */
  const begin = useCallback(
    (current: Run) => {
      current.phase = 'seeking';
      const start = () => {
        if (run.current !== current) return;
        current.phase = 'playing';
        player.play();
        if (current.endMs !== undefined) timer.current = setTimeout(stop, current.endMs - current.startMs + OVERTIME_MS);
      };
      // Ohne die Nullen springt iOS nur ungefähr.
      player.seekTo(current.startMs / 1000, 0, 0).then(start, start).catch(fail);
    },
    [fail, player, stop],
  );

  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (status) => {
      const current = run.current;
      if (!current) return;
      if (status.error) fail();
      else if (current.phase === 'loading') {
        if (status.isLoaded) {
          loadedUri.current = current.uri;
          begin(current);
        }
      } else if (current.phase === 'playing') {
        const at = status.currentTime * 1000;
        const { startMs, endMs } = current;
        if (status.didJustFinish) stop();
        else if (endMs === undefined) setPositionMs((last) => (last !== null && Math.abs(at - last) < POSITION_STEP_MS ? last : Math.max(startMs, at)));
        else if (at >= startMs - TICK_MS && at < endMs) current.inside = true;
        else if (current.inside && at >= endMs) stop();
      }
    });
    return () => sub.remove();
  }, [begin, fail, player, stop]);

  // Aufnahme beginnt → sofort still.
  useEffect(() => subscribeRecording((recording) => recording && halt()), [halt]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stop();
    };
  }, [stop]);

  const play = useCallback<OwnAudio['play']>(
    (uri, key, range = { startMs: 0 }) => {
      if (isRecordingActive() || !claimAudio('own', halt)) {
        setError(AUDIO_MESSAGES.busy);
        return false;
      }
      halt();
      const next: Run = { uri, ...range, phase: 'loading', inside: false };
      run.current = next;
      setError(null);
      setPlayingKey(key);
      if (range.endMs === undefined) setPositionMs(range.startMs);
      void enterPlaybackMode('word').then(() => {
        if (run.current !== next) return;
        try {
          if (loadedUri.current === uri) begin(next);
          else {
            // Erst mit „geladen“ gemerkt: Sonst springt ein schneller zweiter Tipp in einer halb geladenen Datei.
            loadedUri.current = null;
            player.replace({ uri });
          }
        } catch {
          fail();
        }
      });
      return true;
    },
    [begin, fail, halt, player],
  );

  const clearError = useCallback(() => setError(null), []);

  return { play, stop, playingKey, positionMs, error, clearError };
}

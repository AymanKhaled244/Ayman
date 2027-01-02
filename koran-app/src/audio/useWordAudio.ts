/**
 * Wort antippen → Aussprache hören (wie auf quran.com). Ein einziger Player für alle Wörter;
 * jede neue Wahl ersetzt die vorige. Spielt nie während einer Aufnahme.
 *
 *   const word = useWordAudio();
 *   word.playWord({ surah, verse, wordIndex });
 *   word.playingKey === wordKey(verse, wordIndex)  // gerade klingendes Wort (für leichte Markierung)
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { RefWord } from '@/types';

import { claimAudio, isRecordingActive, releaseAudio, subscribeRecording } from './audioFocus';
import { enterPlaybackMode, leavePlaybackMode } from './audioMode';
import { AUDIO_MESSAGES, classifyPlaybackError } from './errors';
import { wordLimit } from './requestLimit';
import { wordAudioUrl } from './urls';
import { useAudioPlayer } from './player';

export interface WordAudio {
  /** Spielt das Wort. `false`, wenn es nicht ging (Grund steht dann in `error`). */
  playWord(word: Pick<RefWord, 'surah' | 'verse' | 'wordIndex'>): boolean;
  stop(): void;
  /** "verse:wordIndex" des gerade klingenden Wortes, sonst null */
  playingKey: string | null;
  /** Deutsche Meldung, falls das letzte Abspielen nicht ging */
  error: string | null;
  clearError(): void;
}

export function useWordAudio(): WordAudio {
  const player = useAudioPlayer(null, { updateInterval: 250 });
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);
  const mountedRef = useRef(true);

  const stop = useCallback(() => {
    try {
      player.pause();
    } catch {
      // ignorieren
    }
    startedRef.current = false;
    if (mountedRef.current) setPlayingKey(null);
  }, [player]);

  // Status: Ende/Fehler erkennen. Nur bei Änderungen neu zeichnen.
  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (status) => {
      if (!startedRef.current) return;
      if (status.error) {
        startedRef.current = false;
        setPlayingKey(null);
        setError(AUDIO_MESSAGES[classifyPlaybackError(status.error)]);
        releaseAudio(stop);
        return;
      }
      if (status.didJustFinish) {
        startedRef.current = false;
        setPlayingKey(null);
        releaseAudio(stop);
        void leavePlaybackMode();
      }
    });
    return () => sub.remove();
  }, [player, stop]);

  // Aufnahme beginnt → sofort still.
  useEffect(() => subscribeRecording((rec) => rec && stop()), [stop]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      releaseAudio(stop);
    };
  }, [stop]);

  const playWord = useCallback(
    (word: Pick<RefWord, 'surah' | 'verse' | 'wordIndex'>): boolean => {
      if (isRecordingActive()) {
        setError(AUDIO_MESSAGES.busy);
        return false;
      }
      const url = wordAudioUrl(word.surah, word.verse, word.wordIndex);
      if (!url) {
        setError(AUDIO_MESSAGES.noWordAudio);
        return false;
      }
      if (!wordLimit.take()) return false;
      if (!claimAudio('word', stop)) {
        setError(AUDIO_MESSAGES.busy);
        return false;
      }
      setError(null);
      setPlayingKey(`${word.verse}:${word.wordIndex}`);
      startedRef.current = true;
      void enterPlaybackMode('word').then(() => {
        if (!startedRef.current) return;
        try {
          player.replace({ uri: url });
          player.play();
        } catch {
          startedRef.current = false;
          if (mountedRef.current) {
            setPlayingKey(null);
            setError(AUDIO_MESSAGES.playback);
          }
        }
      });
      return true;
    },
    [player, stop],
  );

  const clearError = useCallback(() => setError(null), []);

  return { playWord, stop, playingKey, error, clearError };
}

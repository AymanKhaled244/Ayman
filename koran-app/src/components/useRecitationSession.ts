import { useCallback, useEffect, useReducer, useRef } from 'react';

import { getRefWords } from '@/quran';
import { cleanTranscript, evaluateRecitation } from '@/recitation';
import { deleteRecording, transcribe, useRecitationRecorder } from '@/speech';
import {
  INITIAL_SESSION,
  isSessionBusy,
  pickVerseWindow,
  sessionReducer,
  type SessionState,
} from '@/state/recitationSession';
import type { AlignmentResult } from '@/types';

interface Options {
  surah: number;
  startVerse: number;
  modelPath: string;
  /** Wortanzahl je Vers (Index 0 = Vers 1), für das Abgleich-Fenster. */
  verseWordCounts: readonly number[];
  /** Wird bei jedem neuen Ergebnis aufgerufen; `null`, sobald es verworfen wird. */
  onResult?: (result: AlignmentResult | null, startVerse: number) => void;
}

export interface RecitationSession {
  state: SessionState;
  busy: boolean;
  durationMs: number;
  level: number;
  permission: 'unknown' | 'granted' | 'denied';
  start(): void;
  stop(): void;
  reset(): void;
}

const START_TIMEOUT_MS = 4000;

/**
 * Verbindet Aufnahme → Erkennung → Bereinigung → Abgleich. Die Logik der
 * Zustandsübergänge steckt im reinen `sessionReducer`; hier passiert nur das Asynchrone.
 */
export function useRecitationSession({
  surah,
  startVerse,
  modelPath,
  verseWordCounts,
  onResult,
}: Options): RecitationSession {
  const [state, dispatch] = useReducer(sessionReducer, INITIAL_SESSION);
  // Aufnahme endet von selbst (5-Minuten-Grenze, Anruf) → trotzdem auswerten.
  const onAutoStopRef = useRef<(uri: string | null) => void>(() => {});
  const recorder = useRecitationRecorder({ onAutoStop: (uri) => onAutoStopRef.current(uri) });

  // Jede neue Runde / jedes Zurücksetzen erhöht das Token → späte Antworten verfallen.
  const token = useRef(0);
  const recorderRef = useRef(recorder);
  recorderRef.current = recorder;
  const stateRef = useRef(state);
  stateRef.current = state;
  const params = useRef({ surah, startVerse, modelPath, verseWordCounts });
  params.current = { surah, startVerse, modelPath, verseWordCounts };
  /** Startvers der laufenden Runde (beim Start festgehalten). */
  const runStart = useRef(startVerse);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  // starting → recording | permission, sobald der Rekorder Bescheid gibt.
  useEffect(() => {
    if (state.phase !== 'starting') return;
    if (recorder.status === 'recording') dispatch({ type: 'RECORDING' });
    else if (recorder.permission === 'denied') dispatch({ type: 'PERMISSION_DENIED' });
  }, [state.phase, recorder.status, recorder.permission]);

  // Ergebnis nach außen melden (zum Einfärben der Wörter).
  useEffect(() => {
    if (state.phase === 'result') onResultRef.current?.(state.result, state.startVerse);
    else if (state.phase === 'starting' || state.phase === 'idle') onResultRef.current?.(null, runStart.current);
  }, [state]);

  const start = useCallback(() => {
    if (isSessionBusy(stateRef.current)) return;
    const my = ++token.current;
    runStart.current = params.current.startVerse;
    dispatch({ type: 'START' });
    recorderRef.current
      .start()
      .then(() => {
        setTimeout(() => {
          if (token.current === my && stateRef.current.phase === 'starting') {
            if (recorderRef.current.permission === 'denied') dispatch({ type: 'PERMISSION_DENIED' });
            else dispatch({ type: 'FAIL', message: 'Die Aufnahme ist nicht gestartet. Bitte versuch es nochmal.' });
          }
        }, START_TIMEOUT_MS);
      })
      .catch((e: unknown) => {
        if (token.current !== my) return;
        if (recorderRef.current.permission === 'denied') {
          dispatch({ type: 'PERMISSION_DENIED' });
        } else {
          // Der Rekorder liefert verständliche deutsche Meldungen (z. B. in Expo Go).
          const message =
            e instanceof Error && e.message ? e.message : 'Die Aufnahme konnte nicht starten. Bitte versuch es nochmal.';
          dispatch({ type: 'FAIL', message });
        }
      });
  }, []);

  /** Aufnahme auswerten: Erkennung → Bereinigung → Abgleich. Löscht die WAV danach. */
  const evaluate = useCallback((uriPromise: Promise<string | null>, my: number) => {
    let recorded: string | null = null;
    (async () => {
      recorded = await uriPromise;
      if (token.current !== my) return;
      if (!recorded) {
        dispatch({ type: 'EMPTY' });
        return;
      }
      const { surah: s, modelPath: path, verseWordCounts: counts } = params.current;
      const from = runStart.current;
      const raw = await transcribe(recorded, path);
      if (token.current !== my) return;
      const text = cleanTranscript(raw ?? '').trim();
      if (!text) {
        dispatch({ type: 'EMPTY' });
        return;
      }
      const heard = text.split(/\s+/).length;
      const to = pickVerseWindow(counts, from, heard);
      // evaluateRecitation: entfernt eine vorangestellte Basmala und erkennt
      // Halluzinationen bei Stille ("nichts erkannt").
      const evaluation = evaluateRecitation(getRefWords(s, from, to), text);
      if (evaluation.nothingRecognized) {
        dispatch({ type: 'EMPTY' });
        return;
      }
      const { cleanedTranscript: _t, nothingRecognized: _n, ...result } = evaluation;
      dispatch({ type: 'RESULT', result, transcript: text, startVerse: from });
    })()
      .catch((e: unknown) => {
        if (token.current !== my) return;
        console.warn('[recitation] evaluation failed', e);
        const message =
          e instanceof Error && e.message ? e.message : 'Das Auswerten hat nicht geklappt. Bitte versuch es nochmal.';
        dispatch({ type: 'FAIL', message });
      })
      .finally(() => {
        // Aufnahmen nicht ansammeln – sie verlassen ohnehin nie das Gerät.
        if (recorded) deleteRecording(recorded);
      });
  }, []);

  const stop = useCallback(() => {
    const phase = stateRef.current.phase;
    if (phase !== 'recording' && phase !== 'starting') return;
    const my = token.current;
    dispatch({ type: 'STOP' });
    evaluate(recorderRef.current.stop(), my);
  }, [evaluate]);

  onAutoStopRef.current = (uri: string | null) => {
    const phase = stateRef.current.phase;
    if (phase !== 'recording' && phase !== 'starting') {
      if (uri) deleteRecording(uri);
      return;
    }
    const my = token.current;
    dispatch({ type: 'STOP' });
    evaluate(Promise.resolve(uri), my);
  };

  const reset = useCallback(() => {
    token.current++;
    if (recorderRef.current.status === 'recording') {
      recorderRef.current
        .stop()
        .then((uri) => deleteRecording(uri))
        .catch(() => {});
    }
    dispatch({ type: 'RESET' });
  }, []);

  // Beim Verlassen eine laufende Aufnahme beenden.
  useEffect(
    () => () => {
      token.current++;
      if (recorderRef.current.status === 'recording') {
        recorderRef.current
          .stop()
          .then((uri) => deleteRecording(uri))
          .catch(() => {});
      }
    },
    [],
  );

  return {
    state,
    busy: isSessionBusy(state),
    durationMs: recorder.durationMs,
    level: recorder.level,
    permission: recorder.permission,
    start,
    stop,
    reset,
  };
}

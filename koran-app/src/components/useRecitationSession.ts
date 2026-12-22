import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import { cueMistake, cueVerseDone, preloadCues, type CueSettings } from '@/feedback/cues';
import { getRefWords } from '@/quran';
import {
  cleanTranscript,
  evaluateRecitation,
  INITIAL_LIVE_FEEDBACK,
  uncompletedCleanVerses,
  uncuedMistakes,
  updateLiveFeedback,
  type LiveFeedbackState,
  type LiveFeedbackUpdate,
} from '@/recitation';
import {
  abortLiveTranscription,
  createGrowingWavReader,
  deleteRecording,
  isSpeechSupported,
  LiveTranscriber,
  prewarmWhisper,
  transcribe,
  transcribePcm,
  useRecitationRecorder,
} from '@/speech';
import {
  INITIAL_SESSION,
  isSessionBusy,
  pickVerseWindow,
  sessionReducer,
  type SessionState,
} from '@/state/recitationSession';
import type { AlignmentResult } from '@/types';

/** Live-Rückmeldung: aus (Einstellung/Gerät), hört mit, oder pausiert (zu langsam/Fehler). */
export type LiveStatus = 'off' | 'listening' | 'paused';

/** Erster Live-Schritt nach so viel Aufnahme, danach etwa in diesem Takt. */
export const LIVE_STEP_MS = 2500;
/** Kommt in dieser Zeit kein Audio aus der wachsenden Datei an → Live aus. */
const LIVE_NO_AUDIO_GIVE_UP_MS = 8000;

/**
 * War die Live-Erkennung auf diesem Gerät schon einmal zu langsam, bleibt sie für
 * den Rest der App-Sitzung aus (spart Akku auf älteren iPhones; Auswertung nach
 * dem Stopp funktioniert wie gewohnt).
 */
let liveTooSlowThisSession = false;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface Options {
  surah: number;
  startVerse: number;
  modelPath: string;
  /** Wortanzahl je Vers (Index 0 = Vers 1), für das Abgleich-Fenster. */
  verseWordCounts: readonly number[];
  /** Wird bei jedem neuen Ergebnis aufgerufen; `null`, sobald es verworfen wird. */
  onResult?: (result: AlignmentResult | null, startVerse: number) => void;
  /** Live-Rückmeldung während der Aufnahme (Einstellung „Live-Rückmeldung“). */
  live?: boolean;
  /** Töne/Vibration (Einstellungen). */
  cues?: CueSettings;
  /** Jeder Live-Zwischenstand; `null`, sobald er verworfen wird. */
  onLive?: (update: LiveFeedbackUpdate | null, startVerse: number) => void;
}

const NO_CUES: CueSettings = { sounds: false, haptics: false, mistakeSound: 1 };

export interface RecitationSession {
  state: SessionState;
  busy: boolean;
  durationMs: number;
  level: number;
  permission: 'unknown' | 'granted' | 'denied';
  liveStatus: LiveStatus;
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
  live = false,
  cues = NO_CUES,
  onLive,
}: Options): RecitationSession {
  const [state, dispatch] = useReducer(sessionReducer, INITIAL_SESSION);
  const [liveStatus, setLiveStatus] = useState<LiveStatus>('off');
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
  const onLiveRef = useRef(onLive);
  onLiveRef.current = onLive;
  const cuesRef = useRef(cues);
  cuesRef.current = cues;
  /** Welche Fehler/Verse in dieser Runde schon eine Rückmeldung bekamen. */
  const feedbackRef = useRef<LiveFeedbackState>(INITIAL_LIVE_FEEDBACK);
  /** Ergebnis, für das der Abschluss-Ton schon kam (nicht doppelt spielen). */
  const cuedResultRef = useRef<AlignmentResult | null>(null);

  const liveWanted = live && isSpeechSupported() && !liveTooSlowThisSession;

  // Modell und Töne vorladen, damit die erste Rückmeldung nicht wartet.
  useEffect(() => {
    if (liveWanted) prewarmWhisper(modelPath);
  }, [liveWanted, modelPath]);
  useEffect(() => {
    preloadCues(cues);
  }, [cues]);

  // starting → recording | permission, sobald der Rekorder Bescheid gibt.
  useEffect(() => {
    if (state.phase !== 'starting') return;
    if (recorder.status === 'recording') dispatch({ type: 'RECORDING' });
    else if (recorder.permission === 'denied') dispatch({ type: 'PERMISSION_DENIED' });
  }, [state.phase, recorder.status, recorder.permission]);

  // Ergebnis nach außen melden (zum Einfärben der Wörter).
  useEffect(() => {
    if (state.phase === 'result') {
      onResultRef.current?.(state.result, state.startVerse);
      onLiveRef.current?.(null, state.startVerse);
      // Abschluss-Rückmeldung: Fehler, für die live noch kein Ton kam (oder ohne
      // Live-Modus), sonst ein leiser Klang für fehlerfreie, ganz rezitierte Verse.
      if (cuedResultRef.current !== state.result) {
        cuedResultRef.current = state.result;
        if (uncuedMistakes(feedbackRef.current, state.result).length > 0) cueMistake(cuesRef.current);
        else if (uncompletedCleanVerses(feedbackRef.current, state.result).length > 0) cueVerseDone(cuesRef.current);
      }
    } else if (state.phase === 'starting' || state.phase === 'idle') {
      onLiveRef.current?.(null, runStart.current);
      onResultRef.current?.(null, runStart.current);
    } else if (state.phase === 'empty' || state.phase === 'error' || state.phase === 'permission') {
      onLiveRef.current?.(null, runStart.current);
    }
  }, [state]);

  // ----- Live-Rückmeldung während der Aufnahme ---------------------------------
  const recordingUri = recorder.recordingUri;
  const isRecording = state.phase === 'recording';
  useEffect(() => {
    if (!isRecording || !liveWanted || !recordingUri) return undefined;
    const my = token.current;
    const from = runStart.current;
    const reader = createGrowingWavReader(recordingUri);
    const transcriber = new LiveTranscriber(
      {
        readNew: () => reader.readNew(),
        transcribe: (samples) => transcribePcm(samples, params.current.modelPath),
        now: () => Date.now(),
      },
      // Ein Schritt darf kaum länger rechnen als sein Takt, sonst kommt die Rückmeldung zu spät.
      { maxStepMs: LIVE_STEP_MS + 500 },
    );
    let cancelled = false;
    const alive = () => !cancelled && token.current === my;
    const pause = (reason: string, error?: unknown) => {
      if (!alive()) return;
      if (__DEV__) console.warn(`[recitation] Live-Rückmeldung pausiert (${reason})`, error ?? '');
      setLiveStatus('paused');
    };
    setLiveStatus('listening');

    (async () => {
      const startedAt = Date.now();
      let gotAudio = false;
      let lastEvaluation: AlignmentResult | null = null;
      await sleep(LIVE_STEP_MS);
      while (alive()) {
        const stepStart = Date.now();
        const step = await transcriber.step();
        if (!alive()) return;
        if (step.newAudioMs > 0) gotAudio = true;
        if (!gotAudio && Date.now() - startedAt > LIVE_NO_AUDIO_GIVE_UP_MS) {
          pause('keine Audiodaten während der Aufnahme');
          return;
        }
        if (transcriber.tooSlow) {
          liveTooSlowThisSession = true;
          pause(`zu langsam: ${Math.round(step.processingMs)} ms Rechenzeit je Schritt`);
          return;
        }
        if (step.changed) {
          lastEvaluation = null;
          if (step.transcript) {
            const { surah: s, verseWordCounts: counts } = params.current;
            const heard = step.transcript.split(/\s+/).length;
            const to = pickVerseWindow(counts, from, heard);
            const evaluation = evaluateRecitation(getRefWords(s, from, to), step.transcript, {
              strictWords: false, // live werden Wörter oft angeschnitten
            });
            if (!evaluation.nothingRecognized) lastEvaluation = evaluation;
          }
        }
        // Auch bei unverändertem Text (Pause) weiterzählen: ein Fehler muss in zwei
        // Zwischenständen hintereinander auftauchen, bevor er bestätigt wird.
        if (lastEvaluation) {
          const update = updateLiveFeedback(feedbackRef.current, lastEvaluation);
          feedbackRef.current = update.state;
          dispatch({ type: 'LIVE', live: { display: update.display, startVerse: from } });
          onLiveRef.current?.(update, from);
          if (update.newMistakes.length > 0) cueMistake(cuesRef.current);
          else if (update.newCompletedVerses.length > 0) cueVerseDone(cuesRef.current);
        }
        const wait = LIVE_STEP_MS - (Date.now() - stepStart);
        if (wait > 0) await sleep(wait);
      }
    })().catch((e: unknown) => pause('Fehler', e));

    return () => {
      cancelled = true;
      reader.close();
    };
  }, [isRecording, liveWanted, recordingUri]);

  useEffect(() => {
    if (state.phase === 'idle' || state.phase === 'starting') setLiveStatus('off');
  }, [state.phase]);

  const start = useCallback(() => {
    if (isSessionBusy(stateRef.current)) return;
    const my = ++token.current;
    runStart.current = params.current.startVerse;
    feedbackRef.current = INITIAL_LIVE_FEEDBACK;
    cuedResultRef.current = null;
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
    // Laufende Live-Erkennung abbrechen, damit die genaue Auswertung sofort startet.
    abortLiveTranscription();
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
    abortLiveTranscription();
    evaluate(Promise.resolve(uri), my);
  };

  const reset = useCallback(() => {
    token.current++;
    abortLiveTranscription();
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
      abortLiveTranscription();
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
    liveStatus,
    start,
    stop,
    reset,
  };
}

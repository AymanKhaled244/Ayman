import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';

import { cueMistake, cueRecording, cueVerseDone, preloadCues, type CueSettings } from '@/feedback/cues';
import { keepMistakes } from '@/recitation/tries';
import {
  INITIAL_LIVE_FEEDBACK,
  LiveAligner,
  uncompletedCleanVerses,
  uncuedMistakes,
  updateLiveFeedback,
  type LiveFeedbackState,
  type LiveFeedbackUpdate,
} from '@/recitation';
import { saveRecording } from '@/recordings/store';
import {
  abortLive,
  createGrowingWavReader,
  deleteRecording,
  hearLive,
  isSpeechSupported,
  LiveTranscriber,
  liveWaitMs,
  prewarmModel,
  recognizeRecording,
  useRecitationRecorder,
} from '@/speech';
import { muteStart } from '@/speech/pcm';
import { INITIAL_SESSION, isSessionBusy, sessionReducer, type SessionState } from '@/state/recitationSession';
import type { AlignmentResult } from '@/types';

/** Live-Rückmeldung: aus (Einstellung/Gerät), hört mit, oder pausiert (zu langsam/Fehler). */
export type LiveStatus = 'off' | 'listening' | 'paused';

/** Rechnet ein Schritt länger, kommt die Rückmeldung zu spät. */
const LIVE_MAX_STEP_MS = 3000;
/** Erster Live-Schritt nach so viel Aufnahme */
const LIVE_START_MS = 1000;
/** Kommt in dieser Zeit kein Audio aus der wachsenden Datei an → Live aus. */
const LIVE_NO_AUDIO_GIVE_UP_MS = 8000;

/** Hängen geblieben und dann so lange still: Die nächsten zwei Wörter werden gezeigt (nur beim Verdecken). */
const HINT_MS = 5000;
/** So lange sagt niemand etwas: Die Aufnahme endet von selbst. */
export const SILENCE_STOP_MS = 15_000;
/** Lautstärke (0..1), ab der jemand spricht, falls die Live-Erkennung nicht läuft */
const SPEAKING_LEVEL = 0.35;
/** So lange hört das Mikrofon am Anfang den Startton mit. */
const START_CUE_MS = 500;
/** So viele Schritte hintereinander dürfen scheitern (z. B. kurz zu wenig Speicher), bevor Live für diese Aufnahme aufgibt. */
const LIVE_MAX_ERRORS = 4;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface Options {
  surah: number;
  startVerse: number;
  modelPath: string;
  /** Wird bei jedem neuen Ergebnis aufgerufen; `null`, sobald es verworfen wird. */
  onResult?: (result: AlignmentResult | null, startVerse: number) => void;
  /** Live-Rückmeldung während der Aufnahme (Einstellung „Live-Rückmeldung“). */
  live?: boolean;
  /** Töne/Vibration (Einstellungen). */
  cues?: CueSettings;
  /** Ausgewertete Aufnahmen behalten (Einstellung „Aufnahmen speichern“). */
  keep?: boolean;
  /** Jeder Live-Zwischenstand; `null`, sobald er verworfen wird. */
  onLive?: (update: LiveFeedbackUpdate | null, startVerse: number) => void;
  /** Der Text ist verdeckt: Wer hängen bleibt, bekommt die nächsten zwei Wörter gezeigt. */
  hidden?: boolean;
  /** Wörter (`vers:wort`), die sich jemand zeigen ließ: zählen als Fehler. */
  helped?: () => ReadonlyMap<string, 'missing'>;
}

const NO_CUES: CueSettings = { sounds: false, haptics: false, mistakeSound: 1 };

export interface RecitationSession {
  state: SessionState;
  busy: boolean;
  durationMs: number;
  level: number;
  permission: 'unknown' | 'granted' | 'denied';
  liveStatus: LiveStatus;
  /** Aufnahme zum gezeigten Ergebnis (zum Anhören), `null` = gibt es nicht (mehr) */
  resultUri: string | null;
  /** Aufnahme endete ohne Tippen (5-Minuten-Grenze, Anruf). */
  autoStopped: boolean;
  start(): void;
  stop(): void;
  /** Fehlgeschlagene Auswertung mit derselben Aufnahme wiederholen (`state.canRetry`). */
  retry(): void;
  reset(): void;
}

const START_TIMEOUT_MS = 4000;

/**
 * Verbindet Aufnahme → Erkennung → Ergebnis. Die Logik der
 * Zustandsübergänge steckt im reinen `sessionReducer`; hier passiert nur das Asynchrone.
 */
export function useRecitationSession({
  surah,
  startVerse,
  modelPath,
  onResult,
  live = false,
  cues = NO_CUES,
  onLive,
  keep = false,
  hidden = false,
  helped,
}: Options): RecitationSession {
  const [state, dispatch] = useReducer(sessionReducer, INITIAL_SESSION);
  /** Aufnahme, in der die Live-Rückmeldung aufgegeben wurde. */
  const [pausedUri, setPausedUri] = useState<string | null>(null);
  const [resultUri, setResultUri] = useState<string | null>(null);
  // Aufnahme endet von selbst (5-Minuten-Grenze, Anruf) → trotzdem auswerten.
  const onAutoStopRef = useRef<(uri: string | null) => void>(() => {});
  const recorder = useRecitationRecorder({ onAutoStop: (uri) => onAutoStopRef.current(uri) });

  // Jede neue Runde / jedes Zurücksetzen erhöht das Token → späte Antworten verfallen.
  const token = useRef(0);
  const recorderRef = useRef(recorder);
  const stateRef = useRef(state);
  const params = useRef({ surah, startVerse, modelPath, keep });
  /** Startvers der laufenden Runde (beim Start festgehalten). */
  const runStart = useRef(startVerse);
  const onResultRef = useRef(onResult);
  const onLiveRef = useRef(onLive);
  const cuesRef = useRef(cues);
  const hiddenRef = useRef(hidden);
  const helpedRef = useRef(helped);
  /**
   * Aufnahme, die noch gebraucht wird: zum Ergebnis (Anhören, wenn nicht gespeichert wird) oder nach einem
   * Fehler („Nochmal auswerten“). Wird beim Verlassen und vor der nächsten Aufnahme gelöscht.
   */
  const heldUri = useRef<string | null>(null);
  /** Welche Fehler/Verse in dieser Runde schon eine Rückmeldung bekamen. */
  const feedbackRef = useRef<LiveFeedbackState>(INITIAL_LIVE_FEEDBACK);
  /** Ergebnis, für das der Abschluss-Ton schon kam (nicht doppelt spielen). */
  const cuedResultRef = useRef<AlignmentResult | null>(null);

  // Immer der Stand der letzten Anzeige, für alles Asynchrone. Steht vor allen anderen Effekten.
  useLayoutEffect(() => {
    recorderRef.current = recorder;
    stateRef.current = state;
    params.current = { surah, startVerse, modelPath, keep };
    onResultRef.current = onResult;
    onLiveRef.current = onLive;
    cuesRef.current = cues;
    hiddenRef.current = hidden;
    helpedRef.current = helped;
  });

  const liveWanted = live && isSpeechSupported();

  // Modell und Töne vorladen, damit die erste Rückmeldung nicht wartet.
  useEffect(() => {
    prewarmModel(modelPath);
  }, [modelPath]);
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

  // Ton, sobald das Mikrofon wirklich läuft. Der am Ende kommt in `evaluate`, wenn es zu ist: Sonst nähme es ihn mit auf.
  const phase = state.phase;
  const lastPhase = useRef(phase);
  useEffect(() => {
    const before = lastPhase.current;
    lastPhase.current = phase;
    if (phase === 'recording' && before !== 'recording') cueRecording(true, cuesRef.current);
  }, [phase]);

  /** Beendet die Aufnahme wie ein Tipp auf den Knopf. */
  const stopRef = useRef<() => void>(() => {});

  // ----- Live-Rückmeldung während der Aufnahme ---------------------------------
  const recordingUri = recorder.recordingUri;
  const isRecording = state.phase === 'recording';
  useEffect(() => {
    if (!isRecording || !liveWanted || !recordingUri) return undefined;
    const my = token.current;
    const from = runStart.current;
    const reader = createGrowingWavReader(recordingUri);
    const hear = (samples: Int16Array) => hearLive(samples, params.current.modelPath);
    let read = 0;
    const transcriber = new LiveTranscriber(
      {
        readNew: async () => {
          const fresh = await reader.readNew();
          read += fresh.length;
          return muteStart(fresh, cuesRef.current.sounds ? START_CUE_MS : 0, read - fresh.length);
        },
        hear,
        aligner: new LiveAligner(params.current.surah, from, hear),
        now: () => Date.now(),
      },
      { maxStepMs: LIVE_MAX_STEP_MS },
    );
    let cancelled = false;
    const alive = () => !cancelled && token.current === my;
    const pause = (reason: string, error?: unknown) => {
      if (!alive()) return;
      if (__DEV__) console.warn(`[recitation] Live-Rückmeldung pausiert (${reason})`, error ?? '');
      setPausedUri(recordingUri);
    };

    (async () => {
      const startedAt = Date.now();
      let gotAudio = false;
      let shownLook = '';
      let errors = 0;
      await sleep(LIVE_START_MS);
      while (alive()) {
        const step = await transcriber.step().catch((e: unknown) => {
          if (!alive() || ++errors >= LIVE_MAX_ERRORS) throw e;
          return null;
        });
        if (!alive()) return;
        if (!step) {
          await sleep(1000);
          continue;
        }
        errors = 0;
        if (step.newAudioMs > 0) gotAudio = true;
        if (!gotAudio && Date.now() - startedAt > LIVE_NO_AUDIO_GIVE_UP_MS) {
          pause('keine Audiodaten während der Aufnahme');
          return;
        }
        if (transcriber.tooSlow) {
          pause(`zu langsam: ${Math.round(step.processingMs)} ms Rechenzeit je Schritt`);
          return;
        }
        if (step.quietMs >= SILENCE_STOP_MS) {
          stopRef.current();
          return;
        }
        // Auch ohne neuen Ton (Pause) weiterzählen: Ein Fehler wird erst nach einer Weile bestätigt.
        if (step.evaluation && (step.evaluation.correctCount > 0 || step.evaluation.here)) {
          const update = updateLiveFeedback(feedbackRef.current, step.evaluation, Date.now() - startedAt, { hintMs: hiddenRef.current ? HINT_MS : 0 }, step.quietMs);
          feedbackRef.current = update.state;
          // Mehrmals pro Sekunde derselbe Stand: nicht jedes Mal neu zeichnen.
          const look = update.display.words.map((w) => w.status[0]).join('');
          if (look !== shownLook || update.newMistakes.length > 0) {
            shownLook = look;
            dispatch({ type: 'LIVE', live: { display: update.display, startVerse: from } });
            onLiveRef.current?.(update, from);
          }
          if (update.newMistakes.length > 0) cueMistake(cuesRef.current);
          else if (update.newCompletedVerses.length > 0) cueVerseDone(cuesRef.current);
        }
        await sleep(liveWaitMs(step.processingMs));
      }
    })().catch((e: unknown) => pause('Fehler', e));

    return () => {
      cancelled = true;
      reader.close();
    };
  }, [isRecording, liveWanted, recordingUri]);

  const liveStatus: LiveStatus =
    !isRecording || !recordingUri ? 'off' : pausedUri === recordingUri ? 'paused' : liveWanted ? 'listening' : 'off';

  const dropHeld = useCallback(() => {
    if (heldUri.current) deleteRecording(heldUri.current);
    heldUri.current = null;
  }, []);

  const start = useCallback(() => {
    if (isSessionBusy(stateRef.current)) return;
    dropHeld();
    const my = ++token.current;
    runStart.current = params.current.startVerse;
    feedbackRef.current = INITIAL_LIVE_FEEDBACK;
    cuedResultRef.current = null;
    setResultUri(null);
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
  }, [dropHeld]);

  /** Aufnahme auswerten. Danach wird die WAV gespeichert, für das Ergebnis aufgehoben oder gelöscht. */
  const evaluate = useCallback((uriPromise: Promise<string | null>, my: number, ends = true) => {
    let recorded: string | null = null;
    (async () => {
      recorded = await uriPromise;
      if (token.current !== my) return;
      if (ends) cueRecording(false, cuesRef.current);
      if (!recorded) {
        dispatch({ type: 'EMPTY', reason: 'short' });
        return;
      }
      const { surah: s, modelPath: path } = params.current;
      const from = runStart.current;
      const outcome = await recognizeRecording(recorded, path, {
        surah: s,
        startVerse: from,
        muteMs: cuesRef.current.sounds ? START_CUE_MS : 0,
        cancelled: () => token.current !== my,
      });
      if (token.current !== my) return;
      if (outcome.kind === 'result') {
        const result = keepMistakes(outcome.result, new Map([...(helpedRef.current?.() ?? []), ...feedbackRef.current.cued]));
        dispatch({ type: 'RESULT', result, startVerse: from });
        let saved: string | null = null;
        if (params.current.keep) {
          // Schlägt das Speichern fehl (z. B. Speicher voll), bleibt das Ergebnis trotzdem stehen.
          saved = await saveRecording(recorded, s, result).catch((e: unknown) => {
            if (__DEV__) console.warn('[recitation] Aufnahme nicht gespeichert', e);
            return null;
          });
          if (token.current !== my) return;
        }
        if (!saved) heldUri.current = recorded;
        setResultUri(saved ?? recorded);
      } else if (outcome.kind === 'nothing') dispatch({ type: 'EMPTY', reason: outcome.reason });
    })()
      .catch((e: unknown) => {
        if (token.current !== my) return;
        if (__DEV__) console.warn('[recitation] evaluation failed', e);
        const message =
          e instanceof Error && e.message ? e.message : 'Das Auswerten hat nicht geklappt. Bitte versuch es nochmal.';
        heldUri.current = recorded;
        dispatch({ type: 'FAIL', message, canRetry: recorded !== null });
      })
      .finally(() => {
        // Zwischendateien nicht ansammeln. Behaltene Aufnahmen sind hier schon verschoben.
        if (recorded && recorded !== heldUri.current) deleteRecording(recorded);
      });
  }, []);

  const stop = useCallback(() => {
    const phase = stateRef.current.phase;
    if (phase !== 'recording' && phase !== 'starting') return;
    const my = token.current;
    dispatch({ type: 'STOP' });
    // Laufende Live-Erkennung abbrechen, damit die genaue Auswertung sofort startet.
    abortLive();
    evaluate(recorderRef.current.stop(), my);
  }, [evaluate]);

  useLayoutEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  // Ohne Live-Erkennung sagt nur die Lautstärke, ob noch jemand spricht.
  const spokeAt = useRef(0);
  const { level, durationMs } = recorder;
  useEffect(() => {
    if (!isRecording || liveStatus === 'listening' || durationMs < spokeAt.current) spokeAt.current = durationMs;
    else if (level >= SPEAKING_LEVEL) spokeAt.current = durationMs;
    else if (durationMs - spokeAt.current >= SILENCE_STOP_MS) stopRef.current();
  }, [durationMs, isRecording, level, liveStatus]);

  useEffect(() => {
    onAutoStopRef.current = (uri: string | null) => {
      const phase = stateRef.current.phase;
      if (phase !== 'recording' && phase !== 'starting') {
        if (uri) deleteRecording(uri);
        return;
      }
      const my = token.current;
      dispatch({ type: 'STOP' });
      abortLive();
      evaluate(Promise.resolve(uri), my);
    };
  }, [evaluate]);

  const retry = useCallback(() => {
    const uri = heldUri.current;
    if (stateRef.current.phase !== 'error' || !uri) return;
    heldUri.current = null;
    dispatch({ type: 'RETRY' });
    evaluate(Promise.resolve(uri), ++token.current, false);
  }, [evaluate]);

  const reset = useCallback(() => {
    token.current++;
    dropHeld();
    abortLive();
    recorderRef.current
      .stop(true)
      .then((uri) => deleteRecording(uri))
      .catch(() => {});
    dispatch({ type: 'RESET' });
  }, [dropHeld]);

  // Beim Verlassen eine laufende Aufnahme beenden.
  useEffect(
    () => () => {
      token.current++;
      dropHeld();
      abortLive();
      recorderRef.current
        .stop(true)
        .then((uri) => deleteRecording(uri))
        .catch(() => {});
    },
    [dropHeld],
  );

  return {
    state,
    busy: isSessionBusy(state),
    durationMs: recorder.durationMs,
    level: recorder.level,
    permission: recorder.permission,
    liveStatus,
    resultUri: state.phase === 'result' ? resultUri : null,
    autoStopped: recorder.autoStopped,
    start,
    stop,
    retry,
    reset,
  };
}

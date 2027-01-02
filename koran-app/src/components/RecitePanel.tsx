import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { CueSettings } from '@/feedback/cues';
import type { LiveFeedbackUpdate } from '@/recitation';
import { openAppSettings } from '@/speech';
import { useSettings } from '@/state/settings';
import { emptyMessage, omittedHint, summarizeResult, type Mistake } from '@/state/recitationSession';
import type { AlignmentResult } from '@/types';
import { useTheme } from '@/theme';
import { Button } from './Button';
import { GateMessage } from './ModelGate';
import { RecordButton, type RecordButtonStatus } from './RecordButton';
import { useRecitationSession } from './useRecitationSession';

const HINT_MS = 4000;

interface RecitePanelProps {
  surah: number;
  startVerse: number;
  modelPath: string;
  onResult: (result: AlignmentResult | null, startVerse: number) => void;
  /** Live-Zwischenstände während der Aufnahme (nur mit „Live-Rückmeldung“). */
  onLive?: (update: LiveFeedbackUpdate | null, startVerse: number) => void;
  onBusyChange: (busy: boolean) => void;
  /**
   * Fehler nach der Aufnahme; `close` geht zurück zur Leiste, `recordingUri` ist die Aufnahme zum Anhören. `checking`: Das ist erst der
   * Stand vom Mitlesen, die genaue Auswertung läuft noch.
   */
  renderReview: (mistakes: Mistake[], close: () => void, recordingUri: string | null, checking: boolean) => ReactNode;
  /** Die Runde ist zu Ende, diese Markierungen bleiben auf der Seite. */
  onKeep: (result: AlignmentResult) => void;
  /** Die Fehlerliste ist da (`true`) oder weg */
  onReview: (open: boolean) => void;
  /** Kurze Meldung, wenn es nichts zu zeigen gibt */
  onNotice: (text: string) => void;
  /** Der Text ist verdeckt */
  hidden?: boolean;
  /** Hilfe-Knöpfe während der Aufnahme */
  help?: { left: ReactNode; right: ReactNode };
  /** Wörter, die man sich zeigen ließ */
  helped?: () => ReadonlyMap<string, 'missing'>;
  /** Runde Knöpfe links und rechts neben der Aufnahme, solange nichts läuft */
  before?: ReactNode;
  after?: ReactNode;
}

/** Unterer Bereich zum Rezitieren: Hinweis, großer Knopf, danach das Ergebnis. */
export function RecitePanel({
  surah,
  startVerse,
  modelPath,
  onResult,
  onLive,
  onBusyChange,
  renderReview,
  onKeep,
  onReview,
  onNotice,
  hidden,
  help,
  helped,
  before,
  after,
}: RecitePanelProps) {
  const t = useTheme();
  const { settings } = useSettings();
  const cues = useMemo<CueSettings>(
    () => ({ sounds: settings.sounds, haptics: settings.haptics, mistakeSound: settings.mistakeSound }),
    [settings.sounds, settings.haptics, settings.mistakeSound],
  );
  const session = useRecitationSession({
    surah,
    startVerse,
    modelPath,
    onResult,
    onLive,
    live: settings.liveFeedback,
    cues,
    keep: settings.saveRecordings,
    hidden,
    helped,
  });
  const { state, busy, reset, start, stop } = session;

  useEffect(() => {
    onBusyChange(busy);
  }, [busy, onBusyChange]);

  useEffect(() => () => onBusyChange(false), [onBusyChange]);

  // Neuer Startvers → altes Ergebnis verwerfen.
  useEffect(() => {
    reset();
  }, [startVerse, reset]);

  // Nichts zu zeigen: gleich zurück zur Leiste, mit einer kurzen Meldung.
  const mistakes = useMemo(() => {
    if (state.phase === 'result') return summarizeResult(state.result).mistakes;
    return state.phase === 'transcribing' && state.live ? summarizeResult(state.live.display).mistakes : [];
  }, [state]);
  const open = mistakes.length > 0;
  useEffect(() => {
    onReview(open);
    return () => onReview(false);
  }, [open, onReview]);
  useEffect(() => {
    if (state.phase === 'result' && mistakes.length === 0) {
      onKeep(state.result);
      onNotice('Alles richtig, Mashallah!');
      reset();
    } else if (state.phase === 'empty') {
      const { title, text } = emptyMessage(state.reason, startVerse);
      onNotice(`${title}. ${text}`);
      reset();
    }
  }, [mistakes, onKeep, onNotice, reset, startVerse, state]);
  // „Vers 3 ausgelassen“ nur kurz: Die Markierung auf der Seite bleibt ja.
  const omitted = state.phase === 'recording' ? omittedHint(state.live) : null;
  const [oldHint, setOldHint] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setOldHint(omitted), omitted ? HINT_MS : 0);
    return () => clearTimeout(timer);
  }, [omitted]);
  const close = (): void => {
    if (state.phase === 'result') onKeep(state.result);
    else if (state.phase === 'transcribing' && state.live) onKeep(state.live.display);
    reset();
  };

  const permissionDenied = state.phase === 'permission' || (state.phase === 'idle' && session.permission === 'denied');

  const sheet = { gap: t.space.xs, paddingHorizontal: t.space.lg, paddingTop: t.space.sm };

  if (permissionDenied) {
    return (
      <View style={sheet}>
        <GateMessage
          icon="warning"
          tone="warning"
          title="Mikrofon ist nicht erlaubt"
          text="Damit die App zuhören kann, erlaube das Mikrofon in den Einstellungen deines Handys.">
          <Button label="Einstellungen öffnen" icon="settings" onPress={() => void openAppSettings().catch(() => {})} />
          <Button label="Nochmal versuchen" variant="plain" onPress={start} />
        </GateMessage>
      </View>
    );
  }

  if (state.phase === 'transcribing' && open) return <View style={sheet}>{renderReview(mistakes, close, null, true)}</View>;

  switch (state.phase) {
    case 'result':
      return open ? <View style={sheet}>{renderReview(mistakes, close, session.resultUri, false)}</View> : null;
    case 'empty':
      return null;
    case 'error':
      return (
        <View style={sheet}>
          <GateMessage icon="warning" tone="warning" title="Das hat nicht geklappt" text={state.message}>
            {state.canRetry ? <Button label="Nochmal auswerten" icon="retry" onPress={session.retry} /> : null}
            <Button label={state.canRetry ? 'Neu aufnehmen' : 'Nochmal'} variant={state.canRetry ? 'plain' : undefined} icon="retry" onPress={reset} />
          </GateMessage>
        </View>
      );
    default: {
      const status: RecordButtonStatus =
        state.phase === 'recording' ? 'recording' : state.phase === 'transcribing' ? 'transcribing' : state.phase === 'starting' ? 'starting' : 'idle';
      const message = (omitted === oldHint ? null : omitted) ?? (status === 'recording' && session.liveStatus === 'paused' ? 'Punkte nach dem Stopp' : null);
      return (
        <RecordButton
          status={status}
          level={session.level}
          durationMs={session.durationMs}
          onPress={status === 'recording' || status === 'starting' ? stop : start}
          message={message}
          before={before}
          after={after}
          help={help}
          onSkip={close}
        />
      );
    }
  }
}

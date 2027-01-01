import { useEffect, useMemo, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { CueSettings } from '@/feedback/cues';
import type { LiveFeedbackUpdate } from '@/recitation';
import { openAppSettings } from '@/speech';
import { useSettings } from '@/state/settings';
import { emptyMessage, omittedHint } from '@/state/recitationSession';
import type { AlignmentResult } from '@/types';
import { useTheme } from '@/theme';
import { Button } from './Button';
import { GateMessage } from './ModelGate';
import { RecordButton, type RecordButtonStatus } from './RecordButton';
import { useRecitationSession } from './useRecitationSession';

interface RecitePanelProps {
  surah: number;
  startVerse: number;
  modelPath: string;
  onResult: (result: AlignmentResult | null, startVerse: number) => void;
  /** Live-Zwischenstände während der Aufnahme (nur mit „Live-Rückmeldung“). */
  onLive?: (update: LiveFeedbackUpdate | null, startVerse: number) => void;
  onBusyChange: (busy: boolean) => void;
  /** Inhalt nach der Auswertung; `again` setzt auf „bereit“ zurück, `recordingUri` ist die Aufnahme zum Anhören. */
  renderResult: (result: AlignmentResult, startVerse: number, again: () => void, recordingUri: string | null) => ReactNode;
  /** Text über dem Knopf, solange nicht aufgenommen wird. */
  idleHint: string;
  /** Text während der Aufnahme. */
  recordingHint: string;
  /** Optionale Knöpfe links/rechts neben dem Aufnahmeknopf (z. B. Tipp). */
  left?: ReactNode;
  right?: ReactNode;
  /** Gleich großer Knopf neben der Aufnahme (Vers anhören) */
  listen?: ReactNode;
}

/** Unterer Bereich zum Rezitieren: Hinweis, großer Knopf, danach das Ergebnis. */
export function RecitePanel({
  surah,
  startVerse,
  modelPath,
  onResult,
  onLive,
  onBusyChange,
  renderResult,
  idleHint,
  recordingHint,
  left,
  right,
  listen,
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

  const permissionDenied = state.phase === 'permission' || (state.phase === 'idle' && session.permission === 'denied');

  if (permissionDenied) {
    return (
      <GateMessage
        icon="warning"
        tone="warning"
        title="Mikrofon ist nicht erlaubt"
        text="Damit die App zuhören kann, erlaube das Mikrofon in den Einstellungen deines Handys.">
        <Button label="Einstellungen öffnen" icon="settings" onPress={() => void openAppSettings().catch(() => {})} />
        <Button label="Nochmal versuchen" variant="plain" onPress={start} />
      </GateMessage>
    );
  }

  switch (state.phase) {
    case 'result':
      return (
        <View style={{ gap: t.space.xs }}>
          {session.autoStopped ? (
            <Text style={[t.type.footnote, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.4}>
              Die Aufnahme hat von selbst geendet (höchstens 5 Minuten am Stück).
            </Text>
          ) : null}
          {renderResult(state.result, state.startVerse, reset, session.resultUri)}
        </View>
      );
    case 'empty':
      return (
        <GateMessage icon="ear" {...emptyMessage(state.reason, startVerse)}>
          <Button label="Nochmal" icon="retry" onPress={reset} />
        </GateMessage>
      );
    case 'error':
      return (
        <GateMessage icon="warning" tone="warning" title="Das hat nicht geklappt" text={state.message}>
          {state.canRetry ? <Button label="Nochmal auswerten" icon="retry" onPress={session.retry} /> : null}
          <Button label={state.canRetry ? 'Neu aufnehmen' : 'Nochmal'} variant={state.canRetry ? 'plain' : undefined} icon="retry" onPress={reset} />
        </GateMessage>
      );
    default: {
      const status: RecordButtonStatus =
        state.phase === 'recording' ? 'recording' : state.phase === 'transcribing' ? 'transcribing' : state.phase === 'starting' ? 'starting' : 'idle';
      const omitted = state.phase === 'recording' ? omittedHint(state.live) : null;
      const hint =
        omitted ??
        (status === 'recording'
          ? session.liveStatus === 'paused'
            ? 'Lies einfach weiter. Die Fehler siehst du nach dem Stopp.'
            : recordingHint
          : status === 'transcribing'
            ? 'Ich höre mir deine Rezitation an.'
            : idleHint);
      return (
        <View style={{ gap: t.space.sm }}>
          <RecordButton
            status={status}
            beside={listen}
            level={session.level}
            durationMs={session.durationMs}
            onPress={status === 'recording' || status === 'starting' ? stop : start}
            hint={
              <Text
                style={[omitted ? t.type.headline : t.type.subhead, listen && status === 'idle' ? styles.centered : null, { color: omitted ? t.colors.missing : t.colors.inkMuted }]}
                maxFontSizeMultiplier={1.5}
                accessibilityLiveRegion="polite">
                {hint}
              </Text>
            }
          />
          {status === 'idle' && (left || right) ? (
            <View style={[styles.row, { gap: t.space.xl }]}>
              {left}
              {right}
            </View>
          ) : null}
        </View>
      );
    }
  }
}

const styles = StyleSheet.create({
  centered: {
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
  },
});

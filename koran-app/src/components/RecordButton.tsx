import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatDuration } from '@/state/format';
import { useTheme } from '@/theme';
import { Icon } from './Icon';
import { BAR_HEIGHT } from './BarAction';

const SIZE = 48;

export type RecordButtonStatus = 'idle' | 'starting' | 'recording' | 'transcribing';

interface RecordButtonProps {
  status: RecordButtonStatus;
  /** Lautstärke 0..1 */
  level: number;
  durationMs: number;
  onPress: () => void;
  disabled?: boolean;
  /** Nur was gerade wichtig ist, z. B. „Vers 3 ausgelassen“ */
  message?: string | null;
  /** Knöpfe links und rechts, solange nichts aufgenommen wird */
  before?: ReactNode;
  after?: ReactNode;
  /** Hilfe links und rechts, während die Aufnahme läuft (beim Verdecken) */
  help?: { left: ReactNode; right: ReactNode };
  /** Beendet das Warten auf die Auswertung */
  onSkip?: () => void;
}

const LABELS: Record<RecordButtonStatus, string> = {
  idle: 'Aufnahme starten',
  starting: 'Aufnahme startet',
  recording: 'Aufnahme beenden',
  transcribing: 'Wird ausgewertet',
};

/** Der rote Punkt in der Mitte der Leiste. Beim Aufnehmen bleibt nur er übrig, mit einem Ring, der der Stimme folgt. */
export function RecordButton({ status, level, durationMs, onPress, disabled, message, before, after, help, onSkip }: RecordButtonProps) {
  const t = useTheme();
  const c = t.colors;
  const recording = status === 'recording';
  const busy = status === 'transcribing' || status === 'starting';
  const [levelAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(levelAnim, {
      toValue: recording ? Math.min(1, Math.max(0, level)) : 0,
      duration: 120,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [level, recording, levelAnim]);

  const button = (
    <View>
      {recording ? (
        <Animated.View
          style={[styles.ring, { borderColor: c.recording, transform: [{ scale: levelAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.2] }) }] }]}
        />
      ) : null}
      <Pressable
        onPress={onPress}
        disabled={disabled || busy}
        accessibilityRole="button"
        accessibilityLabel={LABELS[status]}
        accessibilityState={{ disabled: !!disabled || busy, busy }}
        accessibilityHint={status === 'idle' ? 'Danach rezitieren und zum Beenden erneut tippen' : undefined}
        style={({ pressed }) => [
          styles.circle,
          { backgroundColor: busy ? c.sunken : c.recording, opacity: disabled ? 0.45 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] },
        ]}>
        {busy ? (
          <ActivityIndicator color={c.accent} size="small" />
        ) : recording ? (
          <View style={[styles.stop, { backgroundColor: c.onRecording }]} />
        ) : (
          <Icon name="mic" size={25} color={c.onRecording} />
        )}
      </Pressable>
    </View>
  );

  if (status === 'idle') {
    return (
      <View style={styles.row}>
        {before}
        <View style={styles.middle}>
          {button}
        </View>
        {after}
      </View>
    );
  }

  if (recording && help) {
    return (
      <View style={styles.row}>
        {message ? (
          <View style={styles.above}>
            <View style={[styles.pill, { backgroundColor: c.bg }]}>
              <Text style={[t.type.subhead, { color: c.missing, fontFamily: t.fonts.bold }]} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.2}>
                {message}
              </Text>
            </View>
          </View>
        ) : null}
        {help.left}
        <View style={styles.middle}>{button}</View>
        {help.right}
      </View>
    );
  }

  const text = message ?? (recording ? formatDuration(durationMs) : status === 'transcribing' ? 'Wird geprüft …' : '');
  return (
    <View style={styles.live}>
      {button}
      {status === 'transcribing' && onSkip ? (
        <Pressable onPress={onSkip} accessibilityRole="button" accessibilityLabel="Nicht warten" hitSlop={10} style={({ pressed }) => [styles.skip, { opacity: pressed ? 0.6 : 1 }]}>
          <Icon name="clear" size={26} color={c.inkMuted} />
        </Pressable>
      ) : null}
      {text ? (
        <View style={[styles.note, { backgroundColor: c.bg }]}>
          <Text
            style={[t.type.subhead, styles.digits, { color: message ? c.missing : c.inkMuted, fontFamily: message ? t.fonts.bold : t.fonts.regular }]}
            accessibilityLiveRegion={message || !recording ? 'polite' : 'none'}
            maxFontSizeMultiplier={1.2}>
            {text}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  middle: {
    flex: 1,
    alignItems: 'center',
  },
  live: {
    height: BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circle: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 3,
  },
  stop: {
    width: 18,
    height: 18,
  },
  /** Neben dem Knopf, damit über ihm der ganze Platz der Seite gehört */
  note: {
    position: 'absolute',
    left: '50%',
    marginLeft: SIZE / 2 + 16,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  above: {
    position: 'absolute',
    bottom: '100%',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingBottom: 4,
  },
  pill: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  skip: {
    position: 'absolute',
    right: '50%',
    marginRight: SIZE / 2 + 24,
  },
  digits: {
    fontVariant: ['tabular-nums'],
  },
});

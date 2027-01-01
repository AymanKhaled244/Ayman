import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatDuration } from '@/state/format';
import { useTheme } from '@/theme';
import { Icon } from './Icon';

export type RecordButtonStatus = 'idle' | 'starting' | 'recording' | 'transcribing';

interface RecordButtonProps {
  status: RecordButtonStatus;
  /** Lautstärke 0..1 */
  level: number;
  durationMs: number;
  onPress: () => void;
  disabled?: boolean;
  size?: number;
  /** Was jetzt zu tun ist */
  hint?: ReactNode;
  /** Gleich großer Knopf links daneben, solange nichts aufgenommen wird (Anhören) */
  beside?: ReactNode;
  /** Kleine Zeile unter „Aufnehmen“, nur mit `beside` */
  caption?: string;
}

/** Der rote Punkt: tippen und rezitieren. Während der Aufnahme mit Stopp-Quadrat und einem Ring, der der Stimme folgt. Text links, Knopf rechts. */
export function RecordButton({ status, level, durationMs, onPress, disabled, hint, beside, caption, size = 76 }: RecordButtonProps) {
  const t = useTheme();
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

  const label =
    status === 'recording'
      ? 'Aufnahme beenden'
      : status === 'transcribing'
        ? 'Wird ausgewertet'
        : status === 'starting'
          ? 'Aufnahme startet'
          : 'Aufnahme starten';

  const title =
    status === 'recording'
      ? formatDuration(durationMs)
      : status === 'transcribing'
        ? 'Wird ausgewertet …'
        : status === 'starting'
          ? 'Einen Moment …'
          : 'Aufnahme starten';

  const button = (
    <View style={styles.button}>
      {recording ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ring,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              borderColor: t.colors.recording,
              transform: [{ scale: levelAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.2] }) }],
            },
          ]}
        />
      ) : null}
      <Pressable
        onPress={onPress}
        disabled={disabled || busy}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!disabled || busy, busy }}
        accessibilityHint={status === 'idle' ? 'Danach rezitieren und zum Beenden erneut tippen' : undefined}
        style={({ pressed }) => ({
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: busy ? t.colors.sunken : t.colors.recording,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.45 : 1,
          transform: [{ scale: pressed ? 0.94 : 1 }],
        })}>
        {busy ? (
          <ActivityIndicator color={t.colors.accent} size="large" />
        ) : recording ? (
          <View style={[styles.stop, { backgroundColor: t.colors.onRecording }]} />
        ) : (
          <Icon name="mic" size={size * 0.42} color={t.colors.onRecording} />
        )}
      </Pressable>
    </View>
  );

  if (status === 'idle' && beside) {
    return (
      <View style={styles.pairWrap}>
        {hint}
        <View style={styles.pair}>
          {beside}
          <View style={styles.half}>
            {button}
            <Text style={[t.type.headline, styles.halfLabel, { color: t.colors.ink }]} maxFontSizeMultiplier={1.4} importantForAccessibility="no">
              Aufnehmen
            </Text>
            {caption ? (
              <Text style={[t.type.subhead, styles.caption, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.4}>
                {caption}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text
          style={[recording ? styles.time : t.type.title3, { color: t.colors.ink, fontFamily: t.fonts.bold }]}
          maxFontSizeMultiplier={1.4}
          accessibilityLiveRegion={recording ? 'none' : 'polite'}>
          {title}
        </Text>
        {hint}
      </View>
      {button}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  pairWrap: {
    gap: 14,
  },
  pair: {
    flexDirection: 'row',
    gap: 16,
  },
  half: {
    flex: 1,
    alignItems: 'center',
  },
  halfLabel: {
    marginTop: 8,
  },
  caption: {
    minHeight: 32,
    paddingTop: 5,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  time: {
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderWidth: 3,
  },
  stop: {
    width: 24,
    height: 24,
  },
});

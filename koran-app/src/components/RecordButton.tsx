import { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatDuration } from '@/state/format';
import { useTheme } from '@/theme';
import { Icon } from './Icon';
import { useReduceMotion } from './useReduceMotion';

export type RecordButtonStatus = 'idle' | 'starting' | 'recording' | 'transcribing';

interface RecordButtonProps {
  status: RecordButtonStatus;
  /** Lautstärke 0..1 */
  level: number;
  durationMs: number;
  onPress: () => void;
  disabled?: boolean;
  size?: number;
}

/**
 * Großer runder Aufnahmeknopf. Ruhig grün mit Mikrofon; während der Aufnahme
 * rot mit Stopp-Quadrat, einem atmenden Ring und einem Ring, der der Stimme folgt.
 */
export function RecordButton({ status, level, durationMs, onPress, disabled, size = 84 }: RecordButtonProps) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const recording = status === 'recording';
  const busy = status === 'transcribing' || status === 'starting';

  const levelAnim = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(levelAnim, {
      toValue: recording ? Math.min(1, Math.max(0, level)) : 0,
      duration: 120,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [level, recording, levelAnim]);

  useEffect(() => {
    if (!recording || reduceMotion) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1600,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [recording, reduceMotion, pulse]);

  const ring = size + 28;
  const label =
    status === 'recording'
      ? 'Aufnahme beenden'
      : status === 'transcribing'
        ? 'Wird ausgewertet'
        : status === 'starting'
          ? 'Aufnahme startet'
          : 'Aufnahme starten';

  const caption =
    status === 'recording'
      ? `${formatDuration(durationMs)} · Tippen zum Beenden`
      : status === 'transcribing'
        ? 'Wird ausgewertet …'
        : status === 'starting'
          ? 'Einen Moment …'
          : 'Tippen und rezitieren';

  const fill = recording ? t.colors.recording : busy ? t.colors.sunken : t.colors.accent;

  return (
    <View style={styles.wrap}>
      <View style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center' }}>
        {recording ? (
          <>
            {!reduceMotion ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.ring,
                  {
                    width: size,
                    height: size,
                    borderRadius: size / 2,
                    borderColor: t.colors.recording,
                    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
                    transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.32] }) }],
                  },
                ]}
              />
            ) : null}
            <Animated.View
              pointerEvents="none"
              style={[
                styles.level,
                {
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  backgroundColor: t.colors.recording,
                  opacity: 0.18,
                  transform: [{ scale: levelAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.3] }) }],
                },
              ]}
            />
          </>
        ) : null}
        <Pressable
          onPress={onPress}
          disabled={disabled || busy}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled: !!disabled || busy, busy }}
          accessibilityHint={status === 'idle' ? 'Danach rezitieren und zum Beenden erneut tippen' : undefined}
          style={({ pressed }) => [
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: fill,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: disabled ? 0.45 : 1,
              transform: [{ scale: pressed ? 0.96 : 1 }],
              shadowColor: t.colors.shadow,
              shadowOpacity: busy ? 0 : t.scheme === 'dark' ? 0.5 : 0.18,
              shadowRadius: 10,
              shadowOffset: { width: 0, height: 4 },
              elevation: busy ? 0 : 3,
            },
          ]}>
          {busy ? (
            <ActivityIndicator color={t.colors.inkMuted} size="large" />
          ) : recording ? (
            <View style={[styles.stop, { backgroundColor: t.colors.onRecording }]} />
          ) : (
            <Icon name="mic" size={size * 0.4} color={t.colors.onAccent} />
          )}
        </Pressable>
      </View>
      <Text
        style={[
          t.type.subhead,
          { color: recording ? t.colors.ink : t.colors.inkMuted, fontVariant: ['tabular-nums'], fontWeight: '500' },
        ]}
        maxFontSizeMultiplier={1.5}
        accessibilityLiveRegion="polite">
        {caption}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 2,
  },
  ring: {
    position: 'absolute',
    borderWidth: 2,
  },
  level: {
    position: 'absolute',
  },
  stop: {
    width: 26,
    height: 26,
    borderRadius: 5,
  },
});

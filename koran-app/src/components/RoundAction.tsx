import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';

interface RoundActionProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  onLongPress?: () => void;
  /** Macht die Beschriftung zum eigenen Knopf (z. B. Rezitator wählen) */
  onLabel?: () => void;
  labelHint?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  disabled?: boolean;
  /** Eingeschaltet, z. B. „Verdecken“ */
  on?: boolean;
  tone?: 'accent' | 'soft';
}

export const ROUND_SIZE = 62;

/** Runder Knopf in der Leiste unter der Mushaf-Seite, so groß wie die Aufnahme. */
export function RoundAction({ icon, label, onPress, onLongPress, onLabel, labelHint, accessibilityLabel, accessibilityHint, disabled, on, tone = 'soft' }: RoundActionProps) {
  const t = useTheme();
  const c = t.colors;
  const filled = tone === 'accent' || on;
  const text = (
    <Text style={[t.type.subhead, styles.label, { color: onLabel ? c.accent : c.ink, fontFamily: t.fonts.bold }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
      {label}
    </Text>
  );
  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: !!disabled, selected: on }}
        style={({ pressed }) => [
          styles.circle,
          { backgroundColor: filled ? c.accent : c.bg, opacity: disabled ? 0.4 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] },
        ]}>
        <Icon name={icon} size={29} color={filled ? c.onAccent : c.accent} />
      </Pressable>
      {onLabel ? (
        <Pressable onPress={onLabel} accessibilityRole="button" accessibilityLabel={labelHint ?? label} hitSlop={8} style={({ pressed }) => [styles.labelRow, { opacity: pressed ? 0.6 : 1 }]}>
          {text}
          <Icon name="chevronRight" size={14} color={c.accent} />
        </Pressable>
      ) : (
        <View style={styles.labelRow}>{text}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
  },
  circle: {
    width: ROUND_SIZE,
    height: ROUND_SIZE,
    borderRadius: ROUND_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 30,
    maxWidth: '100%',
  },
  label: {
    flexShrink: 1,
  },
});

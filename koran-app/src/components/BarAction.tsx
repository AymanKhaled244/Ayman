import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';

interface BarActionProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  disabled?: boolean;
  /** Eingeschaltet, z. B. „Verdecken“ */
  on?: boolean;
}

/** Höhe der Leiste unter der Mushaf-Seite, ohne den Rand des Handys */
export const BAR_HEIGHT = 56;

/** Kleiner Knopf in der Leiste unter der Mushaf-Seite: Symbol, darunter das Wort. */
export function BarAction({ icon, label, onPress, accessibilityLabel, accessibilityHint, disabled, on }: BarActionProps) {
  const t = useTheme();
  const c = t.colors;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, selected: on }}
      style={({ pressed }) => [styles.action, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}>
      <Icon name={icon} size={25} color={on ? c.accent : c.onBand} />
      <Text style={[styles.label, { color: on ? c.accent : c.onBand, fontFamily: t.fonts.bold }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: {
    flex: 1,
    height: BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  label: {
    fontSize: 12,
    lineHeight: 15,
    maxWidth: '100%',
  },
});

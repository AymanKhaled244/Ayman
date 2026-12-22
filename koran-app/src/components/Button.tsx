import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'plain' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  /** Vorgelesener Text, falls er vom sichtbaren Text abweichen soll. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  /** Volle Breite (Standard) oder nur so breit wie der Inhalt. */
  stretch?: boolean;
}

/** Großer, klarer Knopf in Pillenform (mind. 52 pt hoch). */
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  loading,
  accessibilityLabel,
  accessibilityHint,
  style,
  stretch = true,
}: ButtonProps) {
  const t = useTheme();
  const c = t.colors;
  const inactive = disabled || loading;

  const palette = {
    primary: { bg: c.accent, fg: c.onAccent, border: 'transparent' },
    secondary: { bg: c.accentSoft, fg: c.accent, border: 'transparent' },
    plain: { bg: 'transparent', fg: c.accent, border: 'transparent' },
    danger: { bg: c.wrongSoft, fg: c.wrong, border: 'transparent' },
  }[variant];

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      hitSlop={variant === 'plain' ? 4 : 0}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderRadius: t.radius.pill,
          opacity: inactive ? 0.45 : pressed ? 0.86 : 1,
          transform: [{ scale: pressed && !inactive ? 0.98 : 1 }],
          boxShadow: variant === 'primary' && !inactive ? t.elevation.button : undefined,
          alignSelf: stretch ? 'stretch' : 'flex-start',
          paddingHorizontal: variant === 'plain' ? t.space.xs : t.space.lg,
        },
        style,
      ]}>
      <View style={styles.row}>
        {loading ? (
          <ActivityIndicator color={palette.fg} />
        ) : icon ? (
          <Icon name={icon} size={20} color={palette.fg} />
        ) : null}
        <Text
          style={[t.type.headline, styles.label, { color: palette.fg }]}
          maxFontSizeMultiplier={1.6}
          numberOfLines={2}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  label: {
    textAlign: 'center',
    flexShrink: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
  },
});

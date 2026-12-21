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

/** Großer, klarer Knopf (mind. 52 pt hoch). */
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
    secondary: { bg: c.surface, fg: c.accent, border: c.hairline },
    plain: { bg: 'transparent', fg: c.accent, border: 'transparent' },
    danger: { bg: c.surface, fg: c.wrong, border: c.hairline },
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
          borderRadius: t.radius.md,
          opacity: inactive ? 0.45 : pressed ? 0.8 : 1,
          transform: [{ scale: pressed && !inactive ? 0.985 : 1 }],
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
          style={[t.type.headline, { color: palette.fg }]}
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
  },
});

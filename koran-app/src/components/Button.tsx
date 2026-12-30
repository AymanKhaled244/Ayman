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

/** Hauptknopf als volle Fläche, Text links, Symbol rechts. `plain` ist eine Zeile mit feiner Linie. Mindestens 52 pt hoch. */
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
  const line = variant === 'plain' || variant === 'danger';

  const palette = {
    primary: { bg: c.accent, fg: c.onAccent, border: 'transparent' },
    secondary: { bg: c.accentSoft, fg: c.onAccentSoft, border: 'transparent' },
    plain: { bg: 'transparent', fg: c.ink, border: c.hairline },
    danger: { bg: 'transparent', fg: c.wrong, border: c.hairline },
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
          borderBottomColor: palette.border,
          borderBottomWidth: line ? 1 : 0,
          borderRadius: line ? 0 : t.radius.md,
          opacity: inactive ? 0.4 : pressed ? 0.75 : 1,
          alignSelf: stretch ? 'stretch' : 'flex-start',
          paddingHorizontal: line ? 0 : t.space.lg,
        },
        style,
      ]}>
      <View style={styles.row}>
        <Text style={[t.type.headline, styles.label, { color: palette.fg, fontSize: 18 }]} maxFontSizeMultiplier={1.6} numberOfLines={2}>
          {label}
        </Text>
        {loading ? <ActivityIndicator color={palette.fg} /> : icon ? <Icon name={icon} size={22} color={palette.fg} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    justifyContent: 'center',
  },
  label: {
    flexShrink: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
  },
});

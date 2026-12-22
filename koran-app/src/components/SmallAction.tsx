import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';

interface SmallActionProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
}

/** Weicher Neben-Knopf mit Beschriftung darunter (z. B. „Tipp“ neben dem Aufnahmeknopf). */
export function SmallAction({ icon, label, onPress, disabled, accessibilityHint }: SmallActionProps) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.wrap, { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}>
      <View style={[styles.circle, { backgroundColor: t.colors.sunken }]}>
        <Icon name={icon} size={24} color={t.colors.ink} />
      </View>
      <Text style={[t.type.footnote, { color: t.colors.inkMuted, fontFamily: t.fonts.semibold }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 4,
    minWidth: 64,
    minHeight: 48,
  },
  circle: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

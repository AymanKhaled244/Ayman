import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';

interface SmallActionProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
}

/** Kleine Nebenaktion, z. B. „Tipp“ unter der Aufnahme. */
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
      style={({ pressed }) => [styles.wrap, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}>
      <Icon name={icon} size={22} color={t.colors.accent} />
      <Text style={[t.type.headline, { color: t.colors.accent }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
  },
});

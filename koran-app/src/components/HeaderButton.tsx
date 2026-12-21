import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';

interface HeaderButtonProps {
  label: string;
  onPress: () => void;
  icon?: IconName;
  /** Text statt Icon zeigen */
  showLabel?: boolean;
}

/** Knopf für die Kopfzeile, mindestens 44 × 44 pt Tippfläche. */
export function HeaderButton({ label, onPress, icon, showLabel }: HeaderButtonProps) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [styles.button, { opacity: pressed ? 0.6 : 1 }]}>
      {icon && !showLabel ? (
        <Icon name={icon} size={24} color={t.colors.accent} />
      ) : (
        <Text style={[t.type.headline, { color: t.colors.accent }]} maxFontSizeMultiplier={1.3}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
});

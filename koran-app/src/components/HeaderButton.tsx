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

/** Knopf für die Kopfzeile, mindestens 48 × 48 dp Tippfläche. */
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
        <Icon name={icon} size={22} color={t.colors.ink} />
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
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
});

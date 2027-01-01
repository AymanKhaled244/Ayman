import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';
import { Icon } from '../Icon';

interface ListenButtonProps {
  verse: number;
  /** Kurzer Name des Rezitators, darunter antippbar */
  reciter: string;
  onPress: () => void;
  onChangeReciter: () => void;
  size?: number;
}

/** Der grüne Punkt mit Ohr, Gegenstück zum roten Aufnahmeknopf: anhören ab dem gewählten Vers. */
export function ListenButton({ verse, reciter, onPress, onChangeReciter, size = 64 }: ListenButtonProps) {
  const t = useTheme();
  const c = t.colors;
  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Ab Vers ${verse} anhören`}
        accessibilityHint={`Rezitation von ${reciter}`}
        style={({ pressed }) => [
          styles.circle,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: c.accent, transform: [{ scale: pressed ? 0.94 : 1 }] },
        ]}>
        <Icon name="ear" size={size * 0.5} color={c.onAccent} />
      </Pressable>
      <Pressable
        onPress={onChangeReciter}
        accessibilityRole="button"
        accessibilityLabel={`Rezitator ändern, jetzt ${reciter}`}
        hitSlop={{ top: 4, bottom: 8, left: 8, right: 8 }}
        style={({ pressed }) => [styles.reciter, { opacity: pressed ? 0.6 : 1 }]}>
        <Text style={[t.type.subhead, styles.name, { color: c.accent, fontFamily: t.fonts.bold }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
          {reciter}
        </Text>
        <Icon name="chevronRight" size={15} color={c.accent} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
  },
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  reciter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 32,
    maxWidth: '100%',
  },
  name: {
    flexShrink: 1,
  },
});

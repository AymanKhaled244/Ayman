import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';
import { Icon } from '../Icon';

interface ListenButtonProps {
  status: 'idle' | 'loading' | 'playing';
  verse: number;
  /** Kurzer Name des Rezitators, darunter antippbar */
  reciter: string;
  onPress: () => void;
  onChangeReciter: () => void;
  size?: number;
}

/** Der grüne Punkt mit Ohr, Gegenstück zum roten Aufnahmeknopf: den Vers vorhören. */
export function ListenButton({ status, verse, reciter, onPress, onChangeReciter, size = 76 }: ListenButtonProps) {
  const t = useTheme();
  const c = t.colors;
  const active = status !== 'idle';
  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={active ? 'Anhören beenden' : `Vers ${verse} anhören`}
        accessibilityHint={`Rezitation von ${reciter}`}
        accessibilityState={{ busy: status === 'loading' }}
        style={({ pressed }) => [
          styles.circle,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: c.accent, transform: [{ scale: pressed ? 0.94 : 1 }] },
        ]}>
        {status === 'loading' ? (
          <ActivityIndicator color={c.onAccent} size="large" />
        ) : status === 'playing' ? (
          <View style={[styles.stop, { backgroundColor: c.onAccent }]} />
        ) : (
          <Icon name="ear" size={size * 0.46} color={c.onAccent} />
        )}
      </Pressable>
      <Text style={[t.type.headline, { color: c.ink }]} maxFontSizeMultiplier={1.4} importantForAccessibility="no">
        {active ? 'Stopp' : 'Anhören'}
      </Text>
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
    marginBottom: 8,
  },
  stop: {
    width: 24,
    height: 24,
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

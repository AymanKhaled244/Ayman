import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

interface CardProps {
  children: ReactNode;
  /** 'accent' = zart grün hinterlegt (Hinweise), 'plain' = Papierkarte */
  tone?: 'plain' | 'accent';
  style?: StyleProp<ViewStyle>;
}

/** Weiche, runde Karte auf dem Porzellan-Grund – nur ein Hauch Schatten. */
export function Card({ children, tone = 'plain', style }: CardProps) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: tone === 'accent' ? t.colors.accentSoft : t.colors.surface,
          // Nachts trägt der Schatten nicht – dort hält eine Haarlinie die Kante.
          borderColor: tone === 'accent' || t.scheme === 'light' ? 'transparent' : t.colors.hairline,
          borderRadius: t.radius.xl - 2,
          padding: t.space.md + 2,
          boxShadow: tone === 'accent' ? undefined : t.elevation.card,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});

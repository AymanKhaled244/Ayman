import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

interface CardProps {
  children: ReactNode;
  /** 'accent' = zart grün hinterlegt (Hinweise), 'plain' = Papierkarte */
  tone?: 'plain' | 'accent';
  style?: StyleProp<ViewStyle>;
}

/** Ruhige Papierkarte mit Haarlinie – keine Schatten-Effekthascherei. */
export function Card({ children, tone = 'plain', style }: CardProps) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: tone === 'accent' ? t.colors.accentSoft : t.colors.surface,
          borderColor: tone === 'accent' ? 'transparent' : t.colors.hairline,
          borderRadius: t.radius.lg,
          padding: t.space.md,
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

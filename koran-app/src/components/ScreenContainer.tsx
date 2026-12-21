import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

interface ScreenContainerProps {
  children: ReactNode;
  /** Inhalt scrollt (Standard) – sonst einfache Fläche. */
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * Papierfläche für einen Bildschirm. Oben sorgt der (undurchsichtige) Header für
 * Abstand, unten halten wir den Home-Indikator frei.
 */
export function ScreenContainer({ children, scroll = true, contentStyle }: ScreenContainerProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const padding = {
    paddingHorizontal: t.space.lg,
    paddingTop: t.space.md,
    paddingBottom: Math.max(insets.bottom, t.space.md) + t.space.xl,
    gap: t.space.lg,
  };

  if (!scroll) {
    return <View style={[styles.flex, { backgroundColor: t.colors.bg }, padding, contentStyle]}>{children}</View>;
  }
  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: t.colors.bg }]}
      contentContainerStyle={[padding, contentStyle]}
      // Header ist undurchsichtig; unteren Abstand setzen wir selbst (kein doppelter Inset).
      contentInsetAdjustmentBehavior="never"
      keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});

import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

/** Grundfläche für einen Bildschirm; unten halten wir den Home-Indikator frei. */
export function ScreenContainer({ children, contentStyle }: { children: ReactNode; contentStyle?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: t.colors.bg }]}
      contentContainerStyle={[
        {
          paddingHorizontal: t.space.lg,
          paddingTop: t.space.xl,
          paddingBottom: Math.max(insets.bottom, t.space.md) + t.space.xl,
          gap: t.space.xl + t.space.xs,
        },
        contentStyle,
      ]}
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

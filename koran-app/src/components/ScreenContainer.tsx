import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import { Sky } from './Sky';

interface ScreenContainerProps {
  children: ReactNode;
  /** Inhalt scrollt (Standard) – sonst einfache Fläche. */
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  /** Morgenhimmel oben (setzt die Kopfzeile fort). Standard: an. */
  sky?: boolean;
}

/**
 * Grundfläche für einen Bildschirm. Oben setzt der Himmel die Kopfzeile in
 * Morgenröte fort, unten halten wir den Home-Indikator frei.
 */
export function ScreenContainer({ children, scroll = true, contentStyle, sky = true }: ScreenContainerProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const padding = {
    paddingHorizontal: t.space.lg,
    paddingTop: t.space.md,
    paddingBottom: Math.max(insets.bottom, t.space.md) + t.space.xl,
    gap: t.space.lg,
  };

  const backdrop = sky ? <Sky height={260} sun={false} /> : null;

  if (!scroll) {
    return (
      <View style={[styles.flex, { backgroundColor: t.colors.bg }, padding, contentStyle]}>
        {backdrop}
        {children}
      </View>
    );
  }
  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: t.colors.bg }]}
      contentContainerStyle={[padding, contentStyle]}
      // Header ist undurchsichtig; unteren Abstand setzen wir selbst (kein doppelter Inset).
      contentInsetAdjustmentBehavior="never"
      keyboardShouldPersistTaps="handled">
      {backdrop}
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});

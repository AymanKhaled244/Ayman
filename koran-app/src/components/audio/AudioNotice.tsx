import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

interface AudioNoticeProps {
  /** Meldung (z. B. `useWordAudio().error`); `null` = nichts anzeigen */
  message: string | null;
  onDismiss: () => void;
  /** Automatisch ausblenden nach … ms (Standard 3500) */
  autoHideMs?: number;
  style?: StyleProp<ViewStyle>;
}

/** Kleiner, ruhiger Hinweis als schwebende Pille (z. B. „Keine Internetverbindung“) – blendet sich selbst aus. */
export function AudioNotice({ message, onDismiss, autoHideMs = 3500, style }: AudioNoticeProps) {
  const t = useTheme();
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onDismiss, autoHideMs);
    return () => clearTimeout(timer);
  }, [message, onDismiss, autoHideMs]);

  if (!message) return null;
  return (
    <Pressable
      onPress={onDismiss}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityHint="Hinweis schließen"
      style={[
        styles.wrap,
        {
          backgroundColor: t.colors.surface,
          borderColor: t.scheme === 'dark' ? t.colors.hairline : 'transparent',
          borderRadius: t.radius.pill,
          paddingHorizontal: t.space.md,
          paddingVertical: t.space.xs + 2,
          boxShadow: t.elevation.raised,
        },
        style,
      ]}>
      <Text style={[t.type.subhead, { color: t.colors.ink, textAlign: 'center' }]} maxFontSizeMultiplier={1.5}>
        {message}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'center',
    maxWidth: 360,
    minHeight: 40,
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
});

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

/** Kleiner, ruhiger Hinweis (z. B. „Keine Internetverbindung“) – blendet sich selbst aus. */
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
      style={[
        styles.wrap,
        {
          backgroundColor: t.colors.surface,
          borderColor: t.colors.hairline,
          borderRadius: t.radius.md,
          padding: t.space.sm,
        },
        style,
      ]}>
      <Text style={[t.type.footnote, { color: t.colors.ink }]} maxFontSizeMultiplier={1.5}>
        {message}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});

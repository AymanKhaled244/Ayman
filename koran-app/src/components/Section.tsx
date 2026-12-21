import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { useTheme } from '@/theme';
import { Card } from './Card';

interface SectionProps {
  title: string;
  children: ReactNode;
  /** Kleiner Erklärtext unter der Karte. */
  footer?: string;
}

/** Abschnitt im Stil gruppierter iOS-Listen: Überschrift, Karte, optional Fußnote. */
export function Section({ title, children, footer }: SectionProps) {
  const t = useTheme();
  return (
    <View style={{ gap: t.space.xs }}>
      <Text
        accessibilityRole="header"
        style={[t.type.subhead, { color: t.colors.inkMuted, fontWeight: '600', marginLeft: t.space.xxs }]}
        maxFontSizeMultiplier={1.5}>
        {title}
      </Text>
      <Card>{children}</Card>
      {footer ? (
        <Text
          style={[t.type.footnote, { color: t.colors.inkMuted, marginHorizontal: t.space.xxs }]}
          maxFontSizeMultiplier={1.5}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

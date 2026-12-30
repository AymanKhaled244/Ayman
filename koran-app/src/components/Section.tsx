import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { useTheme } from '@/theme';
import { Card } from './Card';

interface SectionProps {
  title: string;
  children: ReactNode;
  /** Kleiner Erklärtext darunter. */
  footer?: string;
}

export function Section({ title, children, footer }: SectionProps) {
  const t = useTheme();
  return (
    <View style={{ gap: t.space.sm }}>
      <Text accessibilityRole="header" style={[t.type.title3, { color: t.colors.ink }]} maxFontSizeMultiplier={1.5}>
        {title}
      </Text>
      <Card>{children}</Card>
      {footer ? (
        <Text style={[t.type.footnote, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.5}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

/** Zusammengehöriges unter einer kräftigen Tintenlinie. Keine Kachel, kein Schatten. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ borderTopWidth: 2, borderTopColor: t.colors.ink, paddingTop: t.space.sm + 2 }, style]}>{children}</View>;
}

import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

/** Zusammengehöriges unter einer feinen Linie. Keine Kachel, kein Schatten. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ borderTopWidth: 1, borderTopColor: t.colors.hairline, paddingTop: t.space.sm + 2 }, style]}>{children}</View>;
}

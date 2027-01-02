import { View } from 'react-native';

import { useTheme } from '@/theme';
import type { WordStatus } from '@/types';

export type DotKind = Exclude<WordStatus, 'pending'> | 'verse' | 'stuck';

/**
 * Rückmeldung als Tinten-Punkt. Form und Farbe zusammen, damit es auch ohne Farbsehen geht: richtig = voller Punkt,
 * falsch = volle Raute (der Punkt der Rohrfeder), Aussprache prüfen = offene Raute, ausgelassen = leerer Ring, unsicher = Strich.
 */
export function WordDot({ kind, size = 12 }: { kind: DotKind; size?: number }) {
  const { colors: c } = useTheme();
  const line = Math.max(2, size * 0.2);
  const shape = {
    correct: { width: size * 0.58, height: size * 0.58, borderRadius: size, backgroundColor: c.correct },
    wrong: { width: size * 0.82, height: size * 0.82, backgroundColor: c.wrong, transform: [{ rotate: '45deg' }] },
    stuck: { width: size * 0.82, height: size * 0.82, backgroundColor: c.wrong, transform: [{ rotate: '45deg' }] },
    vowel: { width: size * 0.82, height: size * 0.82, borderWidth: line, borderColor: c.vowel, transform: [{ rotate: '45deg' }] },
    missing: { width: size, height: size, borderRadius: size, borderWidth: line, borderColor: c.missing },
    verse: { width: size, height: size, borderRadius: size, borderWidth: line, borderColor: c.missing },
    unsure: { width: size, height: 2, backgroundColor: c.inkMuted },
  }[kind];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size * 1.2, height: size * 1.2, alignItems: 'center', justifyContent: 'center' }}>
      <View style={shape} />
    </View>
  );
}

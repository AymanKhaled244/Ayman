import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

interface SkyProps {
  /** Höhe des Himmels in pt (ab Oberkante des Elternelements). */
  height: number;
  /** Sonnen-Lichthof oben rechts zeigen. */
  sun?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Morgenhimmel – das Erkennungszeichen von „Morgenlicht“: Morgenröte, die in den
 * Porzellan-Grund übergeht, dazu ein weicher Sonnenschein. Nachts: Abendglut.
 * Liegt absolut hinter dem Inhalt und ist für Bedienhilfen unsichtbar.
 */
export function Sky({ height, sun = true, style }: SkyProps) {
  const t = useTheme();
  const glow = Math.round(Math.min(340, height * 0.95));
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.sky, { height, backgroundImage: t.gradients.sky }, style]}>
      {sun ? (
        <View
          style={[
            styles.sun,
            {
              width: glow,
              height: glow,
              borderRadius: glow / 2,
              right: -glow * 0.32,
              top: -glow * 0.22,
              backgroundImage: t.gradients.sun,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sky: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    overflow: 'hidden',
  },
  sun: {
    position: 'absolute',
  },
});

/** Kleines Markenzeichen: aufgehende Sonne über einer Horizontlinie in Smaragd. */
export function SunMark({ size = 64 }: { size?: number }) {
  const t = useTheme();
  const sunSize = Math.round(size * 0.72);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, alignItems: 'center' }}>
      <View style={{ width: size, height: sunSize / 2 + 2, overflow: 'hidden', alignItems: 'center' }}>
        <View
          style={{
            width: sunSize,
            height: sunSize,
            borderRadius: sunSize / 2,
            backgroundImage: `linear-gradient(180deg, ${t.colors.sun} 0%, ${t.colors.dawn} 100%)`,
          }}
        />
      </View>
      <View style={{ width: size, height: 3, borderRadius: 1.5, backgroundColor: t.colors.accent }} />
      <View style={{ width: size * 0.56, height: 3, borderRadius: 1.5, marginTop: 4, backgroundColor: t.colors.accent, opacity: 0.45 }} />
    </View>
  );
}

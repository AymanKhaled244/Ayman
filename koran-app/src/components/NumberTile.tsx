import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

export type NumberTileTone = 'soft' | 'quiet' | 'solid';

interface NumberTileProps {
  number: number;
  size?: number;
  /**
   * soft  = zart grün (Standard, z. B. Sure-Nummer)
   * quiet = neutral (Vers noch nicht gelernt)
   * solid = Smaragd gefüllt (ausgewählt bzw. ganz gelernt)
   */
  tone?: NumberTileTone;
}

/** Weiche, runde Kachel mit einer Zahl – Sure- und Vers-Nummern in „Morgenlicht“. */
export function NumberTile({ number, size = 42, tone = 'soft' }: NumberTileProps) {
  const t = useTheme();
  const c = t.colors;
  const bg = tone === 'solid' ? c.accent : tone === 'quiet' ? c.sunken : c.accentSoft;
  const fg = tone === 'solid' ? c.onAccent : tone === 'quiet' ? c.inkMuted : c.accent;
  const digits = String(number).length;
  const fontSize = Math.round(size * (digits >= 3 ? 0.36 : 0.42));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.tile, { width: size, height: size, borderRadius: Math.round(size * 0.34), backgroundColor: bg }]}>
      <Text
        allowFontScaling={false}
        style={{
          fontFamily: t.fonts.bold,
          fontSize,
          lineHeight: Math.round(fontSize * 1.2),
          color: fg,
          fontVariant: ['tabular-nums'],
          letterSpacing: digits >= 3 ? -0.3 : 0,
        }}>
        {number}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

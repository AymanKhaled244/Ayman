import { StyleSheet, Text, View } from 'react-native';

import { plural } from '@/state/format';
import { useTheme } from '@/theme';
import type { SurahInfo } from '@/types';
import { Medallion, OrnamentRule } from './Medallion';

interface SurahHeaderProps {
  info: SurahInfo;
  learned: number;
  /** Basmala-Text oder `null` (Sure 1 und 9). */
  basmala: string | null;
}

/** Kopf einer Sure wie auf der ersten Seite eines Mushaf: Medaillon, Name, Basmala. */
export function SurahHeader({ info, learned, basmala }: SurahHeaderProps) {
  const t = useTheme();
  const complete = learned > 0 && learned >= info.verseCount;
  const meta = [
    plural(info.verseCount, 'Vers', 'Verse'),
    info.revelation === 'meccan' ? 'mekkanisch' : 'medinensisch',
    learned > 0 ? `${learned} gelernt` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={[styles.wrap, { paddingHorizontal: t.space.lg, paddingTop: t.space.lg, paddingBottom: t.space.sm }]}>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={`Sure ${info.number}: ${info.nameTransliterated}, ${info.nameGerman}. ${meta}.`}
        style={styles.center}>
        <Medallion number={info.number} size={60} complete={complete} />
        <Text
          style={[styles.arabic, { fontFamily: t.quran.fontFamily, color: t.colors.ink }]}
          maxFontSizeMultiplier={1.3}>
          {info.nameArabic}
        </Text>
        <Text style={[t.type.title3, styles.centerText, { color: t.colors.ink }]} maxFontSizeMultiplier={1.5}>
          {info.nameTransliterated} · {info.nameGerman}
        </Text>
        <Text style={[t.type.subhead, styles.centerText, { color: t.colors.inkMuted, marginTop: 2 }]} maxFontSizeMultiplier={1.5}>
          {meta}
        </Text>
      </View>
      <View style={{ marginTop: t.space.md, marginBottom: basmala ? t.space.xs : t.space.md }}>
        <OrnamentRule width={170} />
      </View>
      {basmala ? (
        <Text
          style={{
            fontFamily: t.quran.fontFamily,
            fontSize: t.quran.fontSize,
            lineHeight: t.quran.lineHeight,
            color: t.colors.ink,
            textAlign: 'center',
            writingDirection: 'rtl',
          }}
          maxFontSizeMultiplier={1.4}>
          {basmala}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'stretch',
  },
  center: {
    alignItems: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
  arabic: {
    fontSize: 38,
    lineHeight: 70,
    writingDirection: 'rtl',
    marginTop: 4,
  },
});

import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { plural } from '@/state/format';
import { quranOverhang, useTheme } from '@/theme';
import type { SurahInfo } from '@/types';

interface SurahHeaderProps {
  info: SurahInfo;
  learned: number;
  /** Basmala-Text oder `null` (Sure 1 und 9). */
  basmala: string | null;
}

/** Kopf einer Sure: der arabische Name groß auf Safran, darunter die Bedeutung (die Umschrift steht in der Kopfzeile). */
export function SurahHeader({ info, learned, basmala }: SurahHeaderProps) {
  const t = useTheme();
  const { width, height } = useWindowDimensions();
  // Kleine iPhones (SE, mini): etwas kompakter, damit mehr Verse ins Bild passen.
  const size = Math.min(104, width * 0.21) * (height < 740 ? 0.75 : 1);
  const meta = `${info.nameGerman}, ${plural(info.verseCount, 'Vers', 'Verse')}`;
  const progress = learned <= 0 ? null : learned >= info.verseCount ? 'Ganz auswendig gelernt' : `${learned} von ${info.verseCount} gelernt`;

  return (
    <View>
      <View
        style={{ paddingHorizontal: t.space.lg, paddingBottom: t.space.md, backgroundColor: t.colors.band }}
        accessible
        accessibilityRole="header"
        accessibilityLabel={`Sure ${info.number}: ${info.nameTransliterated}. ${meta}.${learned > 0 ? ` ${learned} gelernt.` : ''}`}>
        <Text
          style={[styles.arabic, { fontFamily: t.fonts.arabic, fontSize: size, lineHeight: size * 1.5, color: t.colors.onBand }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          allowFontScaling={false}>
          {info.nameArabic}
        </Text>
        <Text style={[t.type.body, { color: t.colors.onBand }]} maxFontSizeMultiplier={1.5}>
          {meta}
          {progress ? <Text style={{ fontFamily: t.fonts.bold }}>{`. ${progress}`}</Text> : null}
        </Text>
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
            overflow: 'visible',
            paddingHorizontal: t.space.lg,
            paddingTop: t.space.sm,
            paddingBottom: quranOverhang(t.quran.fontSize),
          }}
          maxFontSizeMultiplier={1.4}>
          {basmala}
        </Text>
      ) : (
        <View style={{ height: t.space.sm }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  arabic: {
    writingDirection: 'rtl',
    textAlign: 'right',
  },
});

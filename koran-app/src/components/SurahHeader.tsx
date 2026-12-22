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

/**
 * Kopf einer Sure im Morgenlicht: arabischer Name in Kufi, Umschrift und
 * Bedeutung, darunter beginnt das weiße Blatt mit der Basmala.
 */
export function SurahHeader({ info, learned, basmala }: SurahHeaderProps) {
  const t = useTheme();
  // Kleine iPhones (SE, mini): Kopf etwas kompakter, damit mehr Verse ins Bild passen.
  const compact = useWindowDimensions().height < 740;
  const complete = learned > 0 && learned >= info.verseCount;
  const meta = [
    `Sure ${info.number}`,
    plural(info.verseCount, 'Vers', 'Verse'),
    info.revelation === 'meccan' ? 'mekkanisch' : 'medinensisch',
  ].join(' · ');

  return (
    <View>
      <View
        style={[
          styles.hero,
          {
            paddingHorizontal: t.space.lg,
            paddingTop: t.space.xs,
            paddingBottom: compact ? t.space.md : t.space.xl,
            backgroundImage: `linear-gradient(180deg, ${t.colors.dawnEnd} 0%, ${t.colors.bg} 100%)`,
          },
        ]}
        accessible
        accessibilityRole="header"
        accessibilityLabel={`Sure ${info.number}: ${info.nameTransliterated}, ${info.nameGerman}. ${meta}.${learned > 0 ? ` ${learned} gelernt.` : ''}`}>
        <Text
          style={[
            styles.arabic,
            { fontFamily: t.fonts.arabic, color: t.colors.ink },
            compact && { fontSize: 30, lineHeight: 52 },
          ]}
          maxFontSizeMultiplier={1.3}>
          {info.nameArabic}
        </Text>
        <Text style={[t.type.title2, styles.centerText, { color: t.colors.ink }]} maxFontSizeMultiplier={1.4}>
          {info.nameTransliterated} · {info.nameGerman}
        </Text>
        <Text style={[t.type.subhead, styles.centerText, { color: t.colors.inkMuted, marginTop: 4 }]} maxFontSizeMultiplier={1.5}>
          {meta}
        </Text>
        {learned > 0 ? (
          <View
            style={[
              styles.badge,
              { backgroundColor: complete ? t.colors.accent : t.colors.accentSoft, marginTop: t.space.sm },
            ]}>
            <Text
              style={[t.type.caption, { color: complete ? t.colors.onAccent : t.colors.accent }]}
              maxFontSizeMultiplier={1.4}>
              {complete ? 'Ganz auswendig gelernt' : `${learned} von ${info.verseCount} gelernt`}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Oberkante des Blatts */}
      <View
        style={[
          styles.sheetTop,
          {
            backgroundColor: t.colors.surface,
            borderTopLeftRadius: t.radius.xl + 4,
            borderTopRightRadius: t.radius.xl + 4,
            // Ohne Basmala ist die Fläche nur 12 hoch; Android zeichnet den Schatten dann als grauen Balken.
            boxShadow: basmala ? t.elevation.dock : undefined,
            paddingTop: basmala ? t.space.md : t.space.sm,
            paddingBottom: basmala ? quranOverhang(t.quran.fontSize) : 0,
          },
        ]}>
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
            }}
            maxFontSizeMultiplier={1.4}>
            {basmala}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
  arabic: {
    fontSize: 36,
    lineHeight: 64,
    writingDirection: 'rtl',
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  sheetTop: {
    minHeight: 12,
  },
});

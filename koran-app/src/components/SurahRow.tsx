import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { plural } from '@/state/format';
import { useTheme } from '@/theme';
import type { SurahInfo } from '@/types';
import { NumberTile } from './NumberTile';
import { ProgressBar } from './ProgressBar';

interface SurahRowProps {
  surah: SurahInfo;
  learned: number;
  onPress: (surah: SurahInfo) => void;
  /** Erste/letzte Zeile der Gruppe → runde Ecken oben/unten. */
  first?: boolean;
  last?: boolean;
}

/** Eine Sure in der gruppierten Liste: Nummern-Kachel, Name, arabischer Name in Kufi. */
function SurahRowBase({ surah, learned, onPress, first, last }: SurahRowProps) {
  const t = useTheme();
  const complete = learned > 0 && learned >= surah.verseCount;
  const verses = plural(surah.verseCount, 'Vers', 'Verse');
  const a11y =
    `Sure ${surah.number}: ${surah.nameTransliterated}, ${surah.nameGerman}. ${verses}.` +
    (learned > 0 ? ` ${learned} davon gelernt.` : '');
  const r = t.radius.xl - 2;

  return (
    <View style={[styles.outer, { marginHorizontal: t.space.md }]}>
      <Pressable
        onPress={() => onPress(surah)}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityHint="Öffnet die Sure"
        style={({ pressed }) => [
          styles.row,
          {
            paddingHorizontal: t.space.md - 2,
            backgroundColor: pressed ? t.colors.sunken : t.colors.surface,
            borderTopLeftRadius: first ? r : 0,
            borderTopRightRadius: first ? r : 0,
            borderBottomLeftRadius: last ? r : 0,
            borderBottomRightRadius: last ? r : 0,
          },
        ]}>
        <NumberTile number={surah.number} tone={complete ? 'solid' : 'soft'} />
        <View style={styles.middle}>
          <Text style={[t.type.headline, { color: t.colors.ink }]} maxFontSizeMultiplier={1.6} numberOfLines={1}>
            {surah.nameTransliterated}
          </Text>
          <Text style={[t.type.subhead, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.6} numberOfLines={2}>
            {surah.nameGerman}
          </Text>
          {learned > 0 ? (
            <View style={[styles.progress, { gap: t.space.xs }]}>
              <ProgressBar value={learned / surah.verseCount} height={4} style={styles.bar} />
              <Text
                style={[t.type.footnote, { color: complete ? t.colors.accent : t.colors.inkMuted, fontFamily: t.fonts.medium }]}
                maxFontSizeMultiplier={1.4}>
                {learned}/{surah.verseCount} gelernt
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.right}>
          <Text
            style={[styles.arabic, { color: t.colors.ink, fontFamily: t.fonts.arabic }]}
            maxFontSizeMultiplier={1.3}
            numberOfLines={1}>
            {surah.nameArabic}
          </Text>
          <Text style={[t.type.footnote, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.4} numberOfLines={1}>
            {verses}
          </Text>
        </View>
      </Pressable>
      {!last ? (
        <View
          style={[
            styles.separator,
            { backgroundColor: t.colors.hairline, left: t.space.md - 2 + 42 + 14, right: t.space.md - 2 },
          ]}
        />
      ) : null}
    </View>
  );
}

export const SurahRow = memo(SurahRowBase);

const styles = StyleSheet.create({
  outer: {
    position: 'relative',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 76,
    paddingVertical: 12,
    gap: 14,
  },
  middle: {
    flex: 1,
    gap: 1,
  },
  progress: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  bar: {
    flex: 1,
    width: undefined,
    maxWidth: 110,
  },
  right: {
    alignItems: 'flex-end',
    maxWidth: 140,
    gap: 1,
  },
  arabic: {
    fontSize: 19,
    lineHeight: 30,
    writingDirection: 'rtl',
    textAlign: 'right',
  },
  separator: {
    position: 'absolute',
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});

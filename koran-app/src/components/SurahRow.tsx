import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { plural } from '@/state/format';
import { useTheme } from '@/theme';
import type { SurahInfo } from '@/types';
import { Medallion } from './Medallion';
import { ProgressBar } from './ProgressBar';

interface SurahRowProps {
  surah: SurahInfo;
  learned: number;
  onPress: (surah: SurahInfo) => void;
}

function SurahRowBase({ surah, learned, onPress }: SurahRowProps) {
  const t = useTheme();
  const complete = learned > 0 && learned >= surah.verseCount;
  const verses = plural(surah.verseCount, 'Vers', 'Verse');
  const a11y =
    `Sure ${surah.number}: ${surah.nameTransliterated}, ${surah.nameGerman}. ${verses}.` +
    (learned > 0 ? ` ${learned} davon gelernt.` : '');

  return (
    <Pressable
      onPress={() => onPress(surah)}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityHint="Öffnet die Sure"
      style={({ pressed }) => [
        styles.row,
        { paddingHorizontal: t.space.lg, backgroundColor: pressed ? t.colors.sunken : 'transparent' },
      ]}>
      <Medallion number={surah.number} complete={complete} />
      <View style={styles.middle}>
        <Text style={[t.type.headline, { color: t.colors.ink }]} maxFontSizeMultiplier={1.6} numberOfLines={1}>
          {surah.nameTransliterated}
        </Text>
        <Text style={[t.type.subhead, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.6} numberOfLines={2}>
          {surah.nameGerman} · {verses}
        </Text>
        {learned > 0 ? (
          <View style={[styles.progress, { gap: t.space.xs }]}>
            <ProgressBar value={learned / surah.verseCount} height={3} style={styles.bar} />
            <Text
              style={[t.type.footnote, { color: complete ? t.colors.accent : t.colors.inkMuted, fontWeight: '500' }]}
              maxFontSizeMultiplier={1.4}>
              {learned}/{surah.verseCount} gelernt
            </Text>
          </View>
        ) : null}
      </View>
      <Text
        style={[styles.arabic, { color: t.colors.ink, fontFamily: t.quran.fontFamily }]}
        maxFontSizeMultiplier={1.3}
        numberOfLines={1}>
        {surah.nameArabic}
      </Text>
    </Pressable>
  );
}

export const SurahRow = memo(SurahRowBase);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 76,
    paddingVertical: 10,
    gap: 14,
  },
  middle: {
    flex: 1,
    gap: 2,
  },
  progress: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  bar: {
    flex: 1,
    width: undefined,
    maxWidth: 120,
  },
  arabic: {
    fontSize: 24,
    lineHeight: 46,
    writingDirection: 'rtl',
    textAlign: 'right',
    maxWidth: 130,
  },
});

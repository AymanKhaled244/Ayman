import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { plural } from '@/state/format';
import { useTheme } from '@/theme';
import type { SurahInfo } from '@/types';

import { WordDot } from './WordDot';

interface SurahRowProps {
  surah: SurahInfo;
  learned: number;
  onPress: (surah: SurahInfo) => void;
}

/** Eine Sure in der Liste: Nummer, Name und Bedeutung, rechts der arabische Name. */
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
        { marginHorizontal: t.space.lg, borderTopColor: t.colors.hairline, backgroundColor: pressed ? t.colors.sunken : 'transparent' },
      ]}>
      <Text style={[t.type.subhead, styles.number, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.3}>
        {surah.number}
      </Text>
      <View style={styles.middle}>
        <Text style={[t.type.headline, styles.name, { color: t.colors.ink }]} maxFontSizeMultiplier={1.6} numberOfLines={1}>
          {surah.nameTransliterated}
        </Text>
        <Text style={[t.type.subhead, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.6} numberOfLines={2}>
          {surah.nameGerman}, {verses}
        </Text>
        {learned > 0 ? (
          <View style={styles.learned}>
            <WordDot kind="correct" />
            <Text style={[t.type.subhead, { color: t.colors.correct, fontFamily: t.fonts.bold }]} maxFontSizeMultiplier={1.4}>
              {complete ? 'Auswendig' : `${learned} von ${surah.verseCount} gelernt`}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.arabic, { color: t.colors.ink, fontFamily: t.fonts.arabic }]} maxFontSizeMultiplier={1.2} numberOfLines={1}>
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
    minHeight: 78,
    paddingVertical: 12,
    gap: 10,
    borderTopWidth: 1,
  },
  number: {
    width: 32,
    fontVariant: ['tabular-nums'],
    alignSelf: 'flex-start',
  },
  middle: {
    flex: 1,
  },
  name: {
    fontSize: 19,
    lineHeight: 24,
  },
  learned: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  arabic: {
    fontSize: 29,
    lineHeight: 44,
    writingDirection: 'rtl',
    textAlign: 'right',
    maxWidth: 160,
  },
});

import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { plural } from '@/state/format';
import { useTheme } from '@/theme';
import type { SurahInfo } from '@/types';

import { Icon } from './Icon';

export const SURAH_ROW_HEIGHT = 76;

interface SurahRowProps {
  surah: SurahInfo;
  /** Erster Vers dieses Eintrags (im Juz beginnt eine Sure oft mittendrin) */
  from: number;
  page: number;
  learned: number;
  /** Hier wurde zuletzt gelesen */
  current: boolean;
  /** Platz in der Karte: Ecken und Trennlinie */
  first: boolean;
  last: boolean;
  onPress: (surah: number, verse: number) => void;
}

/** Eine Sure in der Liste: Nummer im Kreis, Name, Verse und Ort, rechts die Mushaf-Seite. */
function SurahRowBase({ surah, from, page, learned, current, first, last, onPress }: SurahRowProps) {
  const t = useTheme();
  const c = t.colors;
  const place = surah.revelation === 'meccan' ? 'Mekka' : 'Medina';
  const meta = from > 1 ? `ab Vers ${from} · ${place}` : `${plural(surah.verseCount, 'Vers', 'Verse')} · ${place}`;
  const progress = learned <= 0 ? null : learned >= surah.verseCount ? 'auswendig' : `${learned} gelernt`;
  return (
    <Pressable
      onPress={() => onPress(surah.number, from)}
      accessibilityRole="button"
      accessibilityLabel={`Sure ${surah.number}: ${surah.nameTransliterated}, ${surah.nameGerman}. ${meta}. Seite ${page}.${progress ? ` ${progress}.` : ''}${current ? ' Zuletzt gelesen.' : ''}`}
      style={({ pressed }) => [
        styles.row,
        {
          marginHorizontal: t.space.md,
          backgroundColor: pressed ? c.hairline : c.sunken,
          borderTopLeftRadius: first ? 18 : 0,
          borderTopRightRadius: first ? 18 : 0,
          borderBottomLeftRadius: last ? 18 : 0,
          borderBottomRightRadius: last ? 18 : 0,
        },
      ]}>
      <View style={[styles.number, { backgroundColor: current ? c.accent : c.bg }]}>
        <Text style={[t.type.footnote, styles.digits, { color: current ? c.onAccent : c.inkMuted, fontFamily: t.fonts.bold }]} allowFontScaling={false}>
          {surah.number}
        </Text>
      </View>
      <View style={[styles.content, { borderBottomColor: c.hairline, borderBottomWidth: last ? 0 : 1 }]}>
        <View style={styles.middle}>
          <Text style={[t.type.headline, styles.name, { color: c.ink }]} maxFontSizeMultiplier={1.2} numberOfLines={1}>
            {surah.nameTransliterated}
          </Text>
          <Text style={[t.type.subhead, { color: c.inkMuted }]} maxFontSizeMultiplier={1.2} numberOfLines={1}>
            {meta}
            {progress ? <Text style={{ color: c.correct, fontFamily: t.fonts.bold }}>{` · ${progress}`}</Text> : null}
          </Text>
        </View>
        <Text style={[t.type.body, styles.digits, { color: c.inkMuted }]} maxFontSizeMultiplier={1.2}>
          {page}
        </Text>
        <Icon name="chevronRight" size={18} color={c.inkFaint} />
      </View>
    </Pressable>
  );
}

export const SurahRow = memo(SurahRowBase);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: SURAH_ROW_HEIGHT,
    paddingLeft: 14,
    gap: 14,
    overflow: 'hidden',
  },
  number: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digits: {
    fontVariant: ['tabular-nums'],
  },
  content: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 14,
  },
  middle: {
    flex: 1,
  },
  name: {
    fontSize: 18,
    lineHeight: 24,
  },
});

import { useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { JuzIndex } from '@/components/JuzIndex';
import { SegmentedControl, type SegmentOption } from '@/components/SegmentedControl';
import { SURAH_ROW_HEIGHT, SurahRow } from '@/components/SurahRow';
import { getSurah, getSurahs } from '@/quran';
import { JUZ_COUNT, juzParts, PAGE_COUNT, pageOf, pageParts } from '@/quran/pages';
import { useProgress } from '@/state/progress';
import { filterSurahs, pageFromQuery } from '@/state/surahSearch';
import { useTheme } from '@/theme';
import type { SurahInfo } from '@/types';

type Grouping = 'surah' | 'juz';

const GROUPINGS: readonly SegmentOption<Grouping>[] = [
  { value: 'surah', label: 'Sure' },
  { value: 'juz', label: 'Juz' },
];

const HEADING_HEIGHT = 58;

type Item =
  | { kind: 'heading'; juz: number }
  | { kind: 'surah'; key: string; surah: SurahInfo; from: number; to: number; page: number; first: boolean; last: boolean };

const rows = (parts: readonly { surah: SurahInfo; from: number; to: number }[], group: string): Item[] =>
  parts.map((part, i) => ({
    kind: 'surah',
    key: `${group}:${part.surah.number}`,
    ...part,
    page: pageOf(part.surah.number, part.from),
    first: i === 0,
    last: i === parts.length - 1,
  }));

const whole = (surah: SurahInfo) => ({ surah, from: 1, to: surah.verseCount });

const BY_JUZ: readonly Item[] = Array.from({ length: JUZ_COUNT }, (_, i) => i + 1).flatMap((juz): Item[] => [
  { kind: 'heading', juz },
  ...rows(juzParts(juz).map(({ surah, from, to }) => ({ surah: getSurah(surah), from, to })), `juz${juz}`),
]);

const heightOf = (item: Item) => (item.kind === 'heading' ? HEADING_HEIGHT : SURAH_ROW_HEIGHT);

/** Abstand jedes Eintrags vom Anfang: So springt die Juz-Leiste sofort an die richtige Stelle. */
function offsetsOf(items: readonly Item[]): number[] {
  let at = 0;
  return items.map((item) => {
    const top = at;
    at += heightOf(item);
    return top;
  });
}

/** Alle Suren, nach Sure oder nach Juz; die Seitenzahl führt in den Mushaf. */
export default function SurahListScreen() {
  const t = useTheme();
  const c = t.colors;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const surahs = useMemo(() => getSurahs(), []);
  const [grouping, setGrouping] = useState<Grouping>('juz');
  const [query, setQuery] = useState<string | null>(null);
  const list = useRef<FlatList<Item>>(null);
  const { learnedCount, lastPosition } = useProgress();

  const searching = query !== null && query.trim().length > 0;
  const page = pageFromQuery(query ?? '', PAGE_COUNT);
  const items = useMemo<readonly Item[]>(() => {
    if (searching) return rows(filterSurahs(surahs, query).map(whole), 'suche');
    return grouping === 'juz' ? BY_JUZ : rows(surahs.map(whole), 'alle');
  }, [grouping, query, searching, surahs]);
  const offsets = useMemo(() => offsetsOf(items), [items]);

  const open = useCallback((surah: number, verse: number) => router.push(`/surah/${surah}?verse=${verse}`), [router]);
  const jump = useCallback((juz: number) => {
    const index = BY_JUZ.findIndex((item) => item.kind === 'heading' && item.juz === juz);
    list.current?.scrollToOffset({ offset: BY_JUZ.slice(0, index).reduce((n, item) => n + heightOf(item), 0), animated: false });
  }, []);
  const change = (next: Grouping) => {
    setGrouping(next);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const last = lastPosition ? getSurah(lastPosition.surah) : null;

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <View style={{ paddingTop: insets.top + t.space.xxs, paddingHorizontal: t.space.md, paddingBottom: t.space.sm, backgroundColor: c.band, gap: t.space.xs }}>
        <View style={styles.top}>
          {query === null ? (
            <Text style={[t.type.title2, styles.flex, { color: c.onBand }]} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
              Koran
            </Text>
          ) : (
            <TextInput
              autoFocus
              value={query}
              onChangeText={setQuery}
              selectionColor={c.vowel}
              placeholder="Sure oder Seite suchen"
              placeholderTextColor={c.inkMuted}
              style={[t.type.body, styles.input, webNoOutline, { color: c.ink, backgroundColor: c.bg, borderRadius: t.radius.md }]}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              accessibilityLabel="Sure suchen"
              maxFontSizeMultiplier={1.3}
            />
          )}
          <Pressable
            onPress={() => setQuery(query === null ? '' : null)}
            accessibilityRole="button"
            accessibilityLabel={query === null ? 'Suchen' : 'Suche schließen'}
            style={({ pressed }) => [styles.icon, { opacity: pressed ? 0.6 : 1 }]}>
            <Icon name={query === null ? 'search' : 'clear'} size={24} color={c.onBand} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            accessibilityLabel="Einstellungen"
            style={({ pressed }) => [styles.icon, { opacity: pressed ? 0.6 : 1 }]}>
            <Icon name="settings" size={24} color={c.onBand} />
          </Pressable>
        </View>
        {searching ? null : <SegmentedControl options={GROUPINGS} value={grouping} onChange={change} accessibilityLabel="Ordnen nach" onBand />}
        {last && lastPosition && query === null ? (
          <Pressable
            onPress={() => open(lastPosition.surah, lastPosition.verse)}
            accessibilityRole="button"
            accessibilityLabel={`Weiterlesen: ${last.nameTransliterated}, Vers ${lastPosition.verse}`}
            style={({ pressed }) => [styles.resume, { opacity: pressed ? 0.6 : 1 }]}>
            <Text style={[t.type.headline, styles.flex, { color: c.onBand }]} maxFontSizeMultiplier={1.3} numberOfLines={1}>
              Weiterlesen: {last.nameTransliterated}
            </Text>
            <Text style={[t.type.subhead, styles.digits, { color: c.onBandMuted }]} maxFontSizeMultiplier={1.3}>
              Seite {pageOf(lastPosition.surah, lastPosition.verse)}
            </Text>
            <Icon name="forward" size={20} color={c.onBand} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.flex}>
        <FlatList
          ref={list}
          data={items}
          keyExtractor={(item) => (item.kind === 'heading' ? `juz${item.juz}` : item.key)}
          getItemLayout={(_, index) => ({ length: items[index] ? heightOf(items[index]) : 0, offset: offsets[index] ?? 0, index })}
          renderItem={({ item }) =>
            item.kind === 'heading' ? (
              <View style={styles.heading}>
                <Text accessibilityRole="header" style={[t.type.title3, { color: c.ink, marginLeft: t.space.xxl }]} maxFontSizeMultiplier={1.2}>
                  Juz {item.juz}
                </Text>
              </View>
            ) : (
              <SurahRow
                surah={item.surah}
                from={item.from}
                page={item.page}
                learned={learnedCount(item.surah.number)}
                current={
                  lastPosition !== null &&
                  lastPosition.surah === item.surah.number &&
                  lastPosition.verse >= item.from &&
                  lastPosition.verse <= item.to
                }
                first={item.first}
                last={item.last}
                onPress={open}
              />
            )
          }
          ListHeaderComponent={
            page ? (
              <View style={{ paddingHorizontal: t.space.md, paddingVertical: t.space.sm }}>
                <Button
                  label={`Seite ${page} öffnen`}
                  icon="book"
                  onPress={() => {
                    const [first] = pageParts(page);
                    open(first.surah, first.from);
                  }}
                />
              </View>
            ) : grouping === 'surah' || searching ? (
              <View style={{ height: t.space.md }} />
            ) : undefined
          }
          ListEmptyComponent={
            page ? undefined : (
              <Text style={[t.type.body, { color: c.inkMuted, paddingHorizontal: t.space.lg }]}>
                Nichts gefunden. Versuch es mit einer Seite (1 bis 604) oder einem Teil des Namens, zum Beispiel „Baqara“ oder „Kuh“.
              </Text>
            )
          }
          contentInsetAdjustmentBehavior="never"
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + t.space.xxl, paddingRight: grouping === 'juz' && !searching ? 14 : 0 }}
          initialNumToRender={12}
          windowSize={9}
        />
        {grouping === 'juz' && !searching ? <JuzIndex onJump={jump} /> : null}
      </View>
    </View>
  );
}

// Im Browser zeichnet das Suchfeld selbst den Fokus-Rahmen.
const webNoOutline: TextStyle | null = Platform.OS === 'web' ? { outlineWidth: 0 } : null;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  icon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: 14,
  },
  resume: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
  },
  digits: {
    fontVariant: ['tabular-nums'],
  },
  heading: {
    height: HEADING_HEIGHT,
    justifyContent: 'flex-end',
    paddingBottom: 10,
  },
});

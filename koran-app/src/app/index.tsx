import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextStyle } from 'react-native';

import { Icon } from '@/components/Icon';
import { SurahRow } from '@/components/SurahRow';
import { getSurah, getSurahs } from '@/quran';
import { useProgress } from '@/state/progress';
import { filterSurahs } from '@/state/surahSearch';
import { useTheme } from '@/theme';
import type { SurahInfo } from '@/types';

export default function SurahListScreen() {
  const t = useTheme();
  const router = useRouter();
  const surahs = useMemo(() => getSurahs(), []);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const results = useMemo(() => filterSurahs(surahs, query), [surahs, query]);
  const { learnedCount, lastPosition } = useProgress();

  const openSurah = useCallback((s: SurahInfo) => router.push(`/surah/${s.number}`), [router]);

  const continueSurah = lastPosition ? safeSurah(lastPosition.surah) : null;

  const header = (
    <View style={{ paddingHorizontal: t.space.lg, paddingTop: t.space.xs, paddingBottom: t.space.sm, gap: t.space.md }}>
      <View
        style={[
          styles.search,
          {
            backgroundColor: t.colors.sunken,
            borderRadius: t.radius.md,
            paddingHorizontal: t.space.sm,
            borderColor: focused ? t.colors.accent : 'transparent',
          },
        ]}>
        <Icon name="search" size={20} color={t.colors.inkMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={t.colors.accent}
          cursorColor={t.colors.accent}
          placeholder="Sure suchen – Name oder Nummer"
          placeholderTextColor={t.colors.inkMuted}
          style={[t.type.body, styles.searchInput, webNoOutline, { color: t.colors.ink }]}
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="never"
          returnKeyType="search"
          accessibilityLabel="Sure suchen"
          accessibilityHint="Name auf Deutsch, Umschrift, Arabisch oder Nummer eingeben"
          maxFontSizeMultiplier={1.5}
        />
        {query ? (
          <Pressable
            onPress={() => setQuery('')}
            accessibilityRole="button"
            accessibilityLabel="Suche löschen"
            hitSlop={8}
            style={styles.clear}>
            <Icon name="clear" size={20} color={t.colors.inkMuted} />
          </Pressable>
        ) : null}
      </View>

      {continueSurah && lastPosition && !query ? (
        <Pressable
          onPress={() => router.push(`/surah/${continueSurah.number}?verse=${lastPosition.verse}`)}
          accessibilityRole="button"
          accessibilityLabel={`Weiterlesen: Sure ${continueSurah.number}, ${continueSurah.nameTransliterated}, Vers ${lastPosition.verse}`}
          style={({ pressed }) => [
            styles.continue,
            {
              backgroundColor: t.colors.accent,
              borderRadius: t.radius.lg,
              padding: t.space.md,
              opacity: pressed ? 0.88 : 1,
            },
          ]}>
          <View style={styles.flex}>
            <Text style={[t.type.subhead, { color: t.colors.onAccent, opacity: 0.85 }]} maxFontSizeMultiplier={1.5}>
              Weiterlesen
            </Text>
            <Text style={[t.type.title3, { color: t.colors.onAccent }]} maxFontSizeMultiplier={1.5} numberOfLines={2}>
              {continueSurah.nameTransliterated} · Vers {lastPosition.verse}
            </Text>
          </View>
          <Text
            style={[styles.continueArabic, { color: t.colors.onAccent, fontFamily: t.quran.fontFamily }]}
            maxFontSizeMultiplier={1.2}
            numberOfLines={1}>
            {continueSurah.nameArabic}
          </Text>
          <Icon name="chevronRight" size={20} color={t.colors.onAccent} />
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <FlatList
      data={results}
      keyExtractor={(s) => String(s.number)}
      renderItem={({ item }) => (
        <SurahRow surah={item} learned={learnedCount(item.number)} onPress={openSurah} />
      )}
      ListHeaderComponent={header}
      ItemSeparatorComponent={Separator}
      ListEmptyComponent={
        <View style={{ padding: t.space.xl, gap: t.space.xs }}>
          <Text style={[t.type.headline, { color: t.colors.ink }]}>Keine Sure gefunden</Text>
          <Text style={[t.type.body, { color: t.colors.inkMuted }]}>
            Versuch es mit der Nummer (1 bis 114) oder einem Teil des Namens, zum Beispiel „Baqara“ oder „Kuh“.
          </Text>
        </View>
      }
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: t.colors.bg }}
      contentContainerStyle={{ paddingBottom: t.space.xxl }}
      initialNumToRender={14}
      windowSize={11}
    />
  );
}

function Separator() {
  const t = useTheme();
  return <View style={[styles.separator, { backgroundColor: t.colors.hairline, marginLeft: t.space.lg + 58 }]} />;
}

function safeSurah(n: number): SurahInfo | null {
  try {
    return getSurah(n) ?? null;
  } catch {
    return null;
  }
}

// Im Browser zeichnet das Suchfeld selbst den Fokus-Rahmen (Akzentfarbe statt Browser-Standard).
const webNoOutline: TextStyle | null = Platform.OS === 'web' ? { outlineWidth: 0 } : null;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    gap: 8,
    borderWidth: 1.5,
  },
  searchInput: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 10,
  },
  clear: {
    minWidth: 32,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 76,
  },
  continueArabic: {
    fontSize: 24,
    lineHeight: 44,
    writingDirection: 'rtl',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
  },
});

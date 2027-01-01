import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { SurahRow } from '@/components/SurahRow';
import { getSurah, getSurahs } from '@/quran';
import { PAGE_COUNT, pageParts } from '@/quran/pages';
import { plural } from '@/state/format';
import { useProgress } from '@/state/progress';
import { filterSurahs, pageFromQuery } from '@/state/surahSearch';
import { useTheme } from '@/theme';
import type { SurahInfo } from '@/types';

/** Suren, die viele regelmäßig rezitieren (Freitag, vor dem Schlafen …). Drei davon werden gezeigt. */
const POPULAR = [18, 36, 67, 55] as const;

export default function SurahListScreen() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const surahs = useMemo(() => getSurahs(), []);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const results = useMemo(() => filterSurahs(surahs, query), [surahs, query]);
  const { learnedCount, lastPosition } = useProgress();

  const openSurah = useCallback((s: SurahInfo) => router.push(`/surah/${s.number}`), [router]);

  const continueSurah = lastPosition ? safeSurah(lastPosition.surah) : null;
  const totalLearned = useMemo(
    () => surahs.reduce((sum, s) => sum + learnedCount(s.number), 0),
    [surahs, learnedCount],
  );
  const searching = query.trim().length > 0;
  const page = pageFromQuery(query, PAGE_COUNT);

  // Ganz oben steht, womit es weitergeht; beim ersten Mal die Fatiha.
  const feature = continueSurah ?? surahs[0];
  const atVerse = continueSurah && lastPosition ? lastPosition.verse : null;

  const header = (
    <View>
      <View style={{ paddingTop: insets.top + t.space.xs, paddingHorizontal: t.space.lg, paddingBottom: t.space.lg, backgroundColor: t.colors.band }}>
        <View style={styles.top}>
          <Text style={[t.type.headline, { color: t.colors.onBand }]} accessibilityRole="header" maxFontSizeMultiplier={1.4}>
            Koran-App
          </Text>
          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            accessibilityLabel="Einstellungen"
            hitSlop={8}
            style={({ pressed }) => [styles.settings, { opacity: pressed ? 0.6 : 1 }]}>
            <Icon name="settings" size={24} color={t.colors.onBand} />
          </Pressable>
        </View>
        {!searching ? (
          <>
            <View accessible accessibilityLabel={`${feature.nameTransliterated}, ${feature.nameGerman}`}>
              <Text
                style={[styles.featureArabic, { color: t.colors.onBand, fontFamily: t.fonts.arabic }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                allowFontScaling={false}>
                {feature.nameArabic}
              </Text>
              <Text style={[t.type.title2, { color: t.colors.onBand }]} maxFontSizeMultiplier={1.4}>
                {feature.nameTransliterated}
              </Text>
              <Text style={[t.type.body, { color: t.colors.onBandMuted }]} maxFontSizeMultiplier={1.5}>
                {atVerse ? `Zuletzt bei Vers ${atVerse} von ${feature.verseCount}` : `${feature.nameGerman}, ${plural(feature.verseCount, 'Vers', 'Verse')}`}
              </Text>
            </View>
            <Button
              label={atVerse ? 'Weiterlesen' : `Mit ${feature.nameTransliterated} beginnen`}
              icon="forward"
              accessibilityLabel={atVerse ? `Weiterlesen: Sure ${feature.number}, ${feature.nameTransliterated}, Vers ${atVerse}` : undefined}
              onPress={() => router.push(atVerse ? `/surah/${feature.number}?verse=${atVerse}` : `/surah/${feature.number}`)}
              style={{ marginTop: t.space.md }}
            />
          </>
        ) : null}
      </View>

      <View style={[styles.search, { marginHorizontal: t.space.lg, borderBottomColor: focused ? t.colors.accent : t.colors.hairline, borderBottomWidth: focused ? 2 : 1 }]}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={t.colors.vowel}
          cursorColor={t.colors.ink}
          placeholder="Sure oder Seite suchen"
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
          <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Suche löschen" hitSlop={8} style={styles.clear}>
            <Icon name="clear" size={22} color={t.colors.inkMuted} />
          </Pressable>
        ) : (
          <Icon name="search" size={24} color={t.colors.ink} />
        )}
      </View>

      {page ? (
        <View style={{ paddingHorizontal: t.space.lg, paddingTop: t.space.md }}>
          <Button
            label={`Seite ${page} öffnen`}
            icon="book"
            onPress={() => {
              const [first] = pageParts(page);
              router.push(`/surah/${first.surah}?verse=${first.from}`);
            }}
          />
        </View>
      ) : null}

      {!searching ? (
        <View style={[styles.popular, { paddingHorizontal: t.space.lg, paddingTop: t.space.sm }]}>
          {POPULAR.filter((n) => n !== continueSurah?.number)
            .slice(0, 3)
            .map((n) => {
              const s = safeSurah(n);
              return s ? <Popular key={n} surah={s} onPress={openSurah} /> : null;
            })}
        </View>
      ) : null}

      <Text
        accessibilityRole="header"
        style={[t.type.title3, { color: t.colors.ink, paddingHorizontal: t.space.lg, paddingTop: t.space.xl, paddingBottom: t.space.sm }]}
        maxFontSizeMultiplier={1.5}>
        {searching
          ? results.length === 1
            ? '1 Treffer'
            : `${results.length} Treffer`
          : totalLearned > 0
            ? `Alle Suren, ${plural(totalLearned, 'Vers', 'Verse')} gelernt`
            : 'Alle Suren'}
      </Text>
    </View>
  );

  return (
    <FlatList
      data={results}
      keyExtractor={(s) => String(s.number)}
      renderItem={({ item }) => <SurahRow surah={item} learned={learnedCount(item.number)} onPress={openSurah} />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        <View style={{ paddingHorizontal: t.space.lg, gap: t.space.xs }}>
          <Text style={[t.type.headline, { color: t.colors.ink }]}>Keine Sure gefunden</Text>
          <Text style={[t.type.body, { color: t.colors.inkMuted }]}>
            Versuch es mit der Nummer (1 bis 114) oder einem Teil des Namens, zum Beispiel „Baqara“ oder „Kuh“.
          </Text>
        </View>
      }
      contentInsetAdjustmentBehavior="never"
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: t.colors.bg }}
      contentContainerStyle={{ paddingBottom: insets.bottom + t.space.xxl }}
      initialNumToRender={14}
      windowSize={11}
    />
  );
}

/** Schnell zu den Suren, die viele regelmäßig rezitieren. */
function Popular({ surah, onPress }: { surah: SurahInfo; onPress: (s: SurahInfo) => void }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={() => onPress(surah)}
      accessibilityRole="button"
      accessibilityLabel={`Sure ${surah.number}: ${surah.nameTransliterated}, ${surah.nameGerman}`}
      style={({ pressed }) => [styles.popularItem, { opacity: pressed ? 0.6 : 1 }]}>
      <Text style={[styles.popularArabic, { color: t.colors.ink, fontFamily: t.fonts.arabic }]} maxFontSizeMultiplier={1.2} numberOfLines={1}>
        {surah.nameArabic}
      </Text>
      <Text style={[t.type.subhead, { color: t.colors.ink }]} maxFontSizeMultiplier={1.3} numberOfLines={1}>
        {surah.nameTransliterated}
      </Text>
    </Pressable>
  );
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
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  settings: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  featureArabic: {
    fontSize: 84,
    lineHeight: 126,
    writingDirection: 'rtl',
    textAlign: 'right',
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 10,
    fontSize: 19,
    lineHeight: 24,
  },
  clear: {
    minWidth: 40,
    minHeight: 48,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  popular: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  popularItem: {
    flexShrink: 1,
    minWidth: 72,
    minHeight: 72,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  popularArabic: {
    fontSize: 34,
    lineHeight: 50,
    writingDirection: 'rtl',
  },
});

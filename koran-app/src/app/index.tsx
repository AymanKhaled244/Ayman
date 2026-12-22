import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { NumberTile } from '@/components/NumberTile';
import { ProgressBar } from '@/components/ProgressBar';
import { Sky } from '@/components/Sky';
import { SurahRow } from '@/components/SurahRow';
import { getSurah, getSurahs } from '@/quran';
import { plural } from '@/state/format';
import { useProgress } from '@/state/progress';
import { filterSurahs } from '@/state/surahSearch';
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

  const header = (
    <View>
      <Sky height={insets.top + 360} />
      <View style={{ paddingTop: insets.top + t.space.sm, paddingHorizontal: t.space.md, gap: t.space.lg }}>
        {/* Begrüßung */}
        <View style={[styles.hello, { paddingHorizontal: t.space.xxs }]}>
          <View style={styles.flex}>
            <Text
              style={[t.type.largeTitle, { color: t.colors.ink }]}
              accessibilityRole="header"
              maxFontSizeMultiplier={1.3}>
              Salam!
            </Text>
            <Text style={[t.type.body, { color: t.colors.inkMuted, marginTop: 4 }]} maxFontSizeMultiplier={1.5}>
              {totalLearned > 0
                ? `${plural(totalLearned, 'Vers', 'Verse')} schon auswendig gelernt.`
                : 'Lesen, rezitieren, auswendig lernen.'}
            </Text>
          </View>
          <RoundButton icon="settings" label="Einstellungen" onPress={() => router.push('/settings')} />
        </View>

        {/* Suche */}
        <View
          style={[
            styles.search,
            {
              backgroundColor: t.colors.glass,
              borderRadius: t.radius.pill,
              paddingLeft: t.space.md,
              paddingRight: t.space.xs,
              borderColor: focused ? t.colors.accent : t.colors.hairline,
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
            placeholder="Name oder Nummer suchen"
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

        {!searching ? (
          continueSurah && lastPosition ? (
            <FeatureCard
              surah={continueSurah}
              subtitle={`Vers ${lastPosition.verse} von ${continueSurah.verseCount}`}
              progress={lastPosition.verse / continueSurah.verseCount}
              action="Weiterlesen"
              accessibilityLabel={`Weiterlesen: Sure ${continueSurah.number}, ${continueSurah.nameTransliterated}, Vers ${lastPosition.verse}`}
              onPress={() => router.push(`/surah/${continueSurah.number}?verse=${lastPosition.verse}`)}
            />
          ) : (
            <FeatureCard
              surah={surahs[0]}
              subtitle={`${surahs[0].nameGerman} · ${plural(surahs[0].verseCount, 'Vers', 'Verse')}`}
              action={`Mit ${surahs[0].nameTransliterated} beginnen`}
              onPress={() => router.push('/surah/1')}
            />
          )
        ) : null}

        {!searching ? (
          <View style={{ gap: t.space.sm }}>
            <SectionTitle title="Beliebte Suren" />
            <View style={[styles.pills, { gap: t.space.sm - 2 }]}>
              {POPULAR.filter((n) => n !== continueSurah?.number)
                .slice(0, 3)
                .map((n) => {
                  const s = safeSurah(n);
                  return s ? <PopularPill key={n} surah={s} onPress={openSurah} /> : null;
                })}
            </View>
          </View>
        ) : null}

        <SectionTitle
          title={searching ? (results.length === 1 ? '1 Treffer' : `${results.length} Treffer`) : 'Alle Suren'}
        />
      </View>
      <View style={{ height: t.space.sm }} />
    </View>
  );

  const last = results.length - 1;
  return (
    <FlatList
      data={results}
      keyExtractor={(s) => String(s.number)}
      renderItem={({ item, index }) => (
        <SurahRow
          surah={item}
          learned={learnedCount(item.number)}
          onPress={openSurah}
          first={index === 0}
          last={index === last}
        />
      )}
      ListHeaderComponent={header}
      ListEmptyComponent={
        <View style={{ paddingHorizontal: t.space.lg, paddingVertical: t.space.md, gap: t.space.xs }}>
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

function SectionTitle({ title }: { title: string }) {
  const t = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[t.type.title3, { color: t.colors.ink, paddingHorizontal: t.space.xxs }]}
      maxFontSizeMultiplier={1.5}>
      {title}
    </Text>
  );
}

function RoundButton({ icon, label, onPress }: { icon: 'settings'; label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [
        styles.round,
        {
          backgroundColor: t.colors.glass,
          borderColor: t.colors.hairline,
          boxShadow: t.elevation.card,
          transform: [{ scale: pressed ? 0.94 : 1 }],
        },
      ]}>
      <Icon name={icon} size={22} color={t.colors.ink} />
    </Pressable>
  );
}

interface FeatureCardProps {
  surah: SurahInfo;
  subtitle: string;
  /** 0..1 – Position in der Sure; ohne Wert kein Balken. */
  progress?: number;
  action: string;
  accessibilityLabel?: string;
  onPress: () => void;
}

/** Große Karte oben: hier geht es weiter (oder: hier fängst du an). */
function FeatureCard({ surah, subtitle, progress, action, accessibilityLabel, onPress }: FeatureCardProps) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.feature,
        {
          backgroundColor: t.colors.surface,
          borderRadius: t.radius.xl,
          padding: t.space.md + 2,
          gap: t.space.md,
          boxShadow: t.elevation.raised,
          borderColor: t.scheme === 'dark' ? t.colors.hairline : 'transparent',
        },
      ]}>
      <View style={[styles.featureTop, { gap: t.space.sm + 2 }]} accessible accessibilityLabel={`${surah.nameTransliterated}. ${subtitle}`}>
        <NumberTile number={surah.number} size={52} />
        <View style={styles.flex}>
          <Text
            style={[t.type.title3, { color: t.colors.ink }]}
            maxFontSizeMultiplier={1.2}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}>
            {surah.nameTransliterated}
          </Text>
          <Text style={[t.type.subhead, { color: t.colors.inkMuted, marginTop: 2 }]} maxFontSizeMultiplier={1.5} numberOfLines={3}>
            {subtitle}
          </Text>
        </View>
        <Text
          style={[styles.featureArabic, { color: t.colors.ink, fontFamily: t.fonts.arabic }]}
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}>
          {surah.nameArabic}
        </Text>
      </View>
      {progress !== undefined ? <ProgressBar value={progress} height={8} /> : null}
      <Button label={action} icon="forward" onPress={onPress} accessibilityLabel={accessibilityLabel} />
    </View>
  );
}

function PopularPill({ surah, onPress }: { surah: SurahInfo; onPress: (s: SurahInfo) => void }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={() => onPress(surah)}
      accessibilityRole="button"
      accessibilityLabel={`Sure ${surah.number}: ${surah.nameTransliterated}, ${surah.nameGerman}`}
      style={({ pressed }) => [
        styles.pill,
        {
          backgroundColor: pressed ? t.colors.sunken : t.colors.surface,
          borderColor: t.colors.hairline,
          borderRadius: t.radius.lg + 2,
          boxShadow: t.elevation.card,
        },
      ]}>
      <Text
        style={[styles.pillArabic, { color: t.colors.ink, fontFamily: t.fonts.arabic }]}
        maxFontSizeMultiplier={1.2}
        numberOfLines={1}>
        {surah.nameArabic}
      </Text>
      <Text style={[t.type.subhead, { color: t.colors.ink, fontFamily: t.fonts.semibold }]} maxFontSizeMultiplier={1.3} numberOfLines={1}>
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
  flex: { flex: 1 },
  hello: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  round: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    gap: 8,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 10,
  },
  clear: {
    minWidth: 40,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feature: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  featureTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  featureArabic: {
    fontSize: 24,
    lineHeight: 40,
    writingDirection: 'rtl',
    maxWidth: 130,
  },
  pills: {
    flexDirection: 'row',
  },
  pill: {
    flex: 1,
    minHeight: 84,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillArabic: {
    fontSize: 20,
    lineHeight: 34,
    writingDirection: 'rtl',
  },
});

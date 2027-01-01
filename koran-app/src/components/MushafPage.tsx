import { memo, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { BISMILLAH, getSurah, getVerseWords } from '@/quran';
import { pageParts } from '@/quran/pages';
import { verseMarker } from '@/state/format';
import type { WordMark } from '@/state/wordMarks';
import { useTheme, type Palette } from '@/theme';

import { WordDot } from './WordDot';

interface MushafPageProps {
  page: number;
  width: number;
  /** So hoch darf die Seite sein, ohne dass man scrollen muss */
  room: number;
  /** Größer oder kleiner als eingepasst (Einstellung „Schriftgröße“) */
  scale: number;
  /** Sure, für die `marksFor`, `start`, `active` und `sounding` gelten */
  surah: number;
  /** Gewählter Vers, `null` = keiner getönt */
  start: number | null;
  marksFor: (verse: number) => readonly WordMark[] | null;
  /** Gerade rezitierte Wörter */
  active: { verse: number; words: readonly [number, number] } | null;
  /** Gerade per Antippen klingendes Wort */
  sounding: { verse: number; word: number } | null;
  isLearned: (surah: number, verse: number) => boolean;
  onWordPress: (surah: number, verse: number, wordIndex: number) => void;
  onVersePress: (surah: number, verse: number) => void;
  verseHint: string;
}

const FONT_MIN = 16;
const FONT_MAX = 32;
/** Genau genug: Ein Unterschied unter 0,4 pt ist nicht zu sehen. */
const FIT_STEP = 0.4;
const LINE = 2;

/** Schon eingepasste Seiten, damit beim Blättern nichts springt. */
const fittedSizes = new Map<string, number>();

/** Eine Mushaf-Seite im Blocksatz. Jedes Wort ist ein eigenes Feld, darunter ist Platz für seinen Punkt. */
function MushafPageBase({ page, width, room, scale, surah, start, marksFor, active, sounding, isLearned, onWordPress, onVersePress, verseHint }: MushafPageProps) {
  const t = useTheme();
  const c = t.colors;
  const parts = useMemo(() => pageParts(page), [page]);
  const { size, ready, onLayout } = useFittedSize(`${page}:${width}:${room}`, room);
  const font = size * scale;

  return (
    <ScrollView
      style={{ width }}
      contentContainerStyle={[styles.scroll, { minHeight: room }]}
      showsVerticalScrollIndicator={false}
      alwaysBounceVertical={false}
      nestedScrollEnabled>
      <View onLayout={onLayout} style={[styles.page, { opacity: ready ? 1 : 0 }]}>
        {parts.map((part) => {
          const own = part.surah === surah;
          const verses = getVerseWords(part.surah);
          const info = getSurah(part.surah);
          return (
            <View key={part.surah}>
              {part.from === 1 ? (
                <>
                  <View style={[styles.opening, { backgroundColor: c.band, marginTop: font * 0.3 }]}>
                    <Text
                      accessibilityRole="header"
                      accessibilityLabel={`Sure ${info.number}, ${info.nameTransliterated}`}
                      allowFontScaling={false}
                      style={{ fontFamily: t.fonts.arabic, fontSize: font * 1.15, lineHeight: font * 1.9, color: c.onBand }}>
                      {info.nameArabic}
                    </Text>
                  </View>
                  {part.surah !== 1 && part.surah !== 9 ? (
                    <View style={styles.center}>
                      <Glyphs text={BISMILLAH} font={font} color={c.ink} family={t.quran.fontFamily} />
                    </View>
                  ) : null}
                </>
              ) : null}
              <View style={styles.lines}>
                {Array.from({ length: part.to - part.from + 1 }, (_, k) => part.from + k).flatMap((verse) => {
                  const marks = own ? marksFor(verse) : null;
                  const chosen = own && verse === start;
                  const words = verses[verse - 1];
                  const cells = words.map((text, i) => (
                    <Word
                      key={`${verse}:${i}`}
                      surah={part.surah}
                      verse={verse}
                      index={i}
                      text={text}
                      mark={marks?.[i] ?? 'plain'}
                      font={font}
                      chosen={chosen}
                      speaking={
                        own &&
                        ((!!active && active.verse === verse && i >= active.words[0] && i <= active.words[1]) ||
                          (!!sounding && sounding.verse === verse && sounding.word === i))
                      }
                      onPress={onWordPress}
                    />
                  ));
                  // Die Versnummer bleibt beim letzten Wort, sonst stünde sie manchmal allein in der nächsten Zeile.
                  return [
                    ...cells.slice(0, -1),
                    <View key={`${verse}:ende`} style={styles.last}>
                      {cells.at(-1)}
                      <View style={[styles.marker, chosen ? { backgroundColor: c.highlight } : null]}>
                        <Glyphs
                          text={`${RTL_MARK}${verseMarker(verse)}${RTL_MARK}`}
                          font={font}
                          color={isLearned(part.surah, verse) ? c.correct : chosen ? c.accent : c.ornament}
                          family={t.quran.fontFamily}
                          onPress={() => onVersePress(part.surah, verse)}
                          label={`Vers ${verse}${chosen ? ', gewählt' : ''}`}
                          hint={verseHint}
                        />
                      </View>
                    </View>,
                  ];
                })}
                {/* Füllt die letzte Zeile, sonst würden ihre Wörter auseinandergezogen. */}
                <View style={styles.filler} />
              </View>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

export const MushafPage = memo(MushafPageBase);

/** Allein stehend hält Android die Klammern um die Versnummer sonst für Text von links und dreht sie um. */
const RTL_MARK = '\u200F';

/** Unsichtbar, aber nicht 'transparent': Farbwert 0 gilt auf Android als „keine Farbe“, verdeckte Wörter wären lesbar. */
const INVISIBLE = 'rgba(255, 255, 255, 0)';

function wordColor(mark: WordMark, c: Palette): string {
  if (mark === 'wrong') return c.wrong;
  if (mark === 'missing') return c.missing;
  if (mark === 'vowel') return c.vowel;
  return mark === 'hidden' || mark === 'hiddenWrong' ? INVISIBLE : c.ink;
}

interface GlyphsProps {
  text: string;
  font: number;
  color: string;
  family: string;
  onPress?: () => void;
  label?: string;
  hint?: string;
}

/** Die Zeichen ragen weit über die Zeile. Das Feld ist deshalb höher als die Zeile und überlappt die Nachbarn, sonst schneidet Android sie ab. */
function Glyphs({ text, font, color, family, onPress, label, hint }: GlyphsProps) {
  const extra = font * 0.35;
  return (
    <Text
      allowFontScaling={false}
      onPress={onPress}
      suppressHighlighting
      accessibilityRole={onPress && label ? 'button' : undefined}
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={[styles.glyphs, { fontFamily: family, fontSize: font, lineHeight: font * LINE + extra * 2, marginVertical: -extra, paddingHorizontal: font * 0.1, color }]}>
      {text}
    </Text>
  );
}

interface WordProps {
  surah: number;
  verse: number;
  index: number;
  text: string;
  mark: WordMark;
  font: number;
  chosen: boolean;
  speaking: boolean;
  onPress: (surah: number, verse: number, wordIndex: number) => void;
}

const Word = memo(function Word({ surah, verse, index, text, mark, font, chosen, speaking, onPress }: WordProps) {
  const t = useTheme();
  const c = t.colors;
  const hidden = mark === 'hidden' || mark === 'hiddenWrong';
  return (
    <View style={[styles.word, { backgroundColor: speaking ? c.accentSoft : chosen ? c.highlight : undefined }]}>
      <Glyphs
        text={text}
        font={font}
        color={wordColor(mark, c)}
        family={t.quran.fontFamily}
        onPress={() => onPress(surah, verse, index)}
        label={hidden ? 'verdecktes Wort' : undefined}
      />
      {hidden ? (
        <View style={[styles.gap, { bottom: font * 0.35, backgroundColor: mark === 'hidden' ? c.inkFaint : c.wrong }]} />
      ) : mark !== 'plain' ? (
        <View style={styles.dot}>
          <View style={{ transform: [{ scale: Math.min(1, font / 24) }] }}>
            <WordDot kind={mark} />
          </View>
        </View>
      ) : null}
    </View>
  );
});

/** Sucht die größte Schrift, mit der die Seite in `room` passt. Bis dahin bleibt die Seite unsichtbar. */
function useFittedSize(key: string, room: number) {
  const fresh = (): { key: string; size: number; low: number; high: number; tries: number } => ({ key, size: 21, low: FONT_MIN, high: FONT_MAX, tries: 0 });
  const [fit, setFit] = useState(fresh);
  const known = fittedSizes.get(key);
  const current = fit.key === key ? fit : fresh();

  const onLayout = (e: LayoutChangeEvent) => {
    if (fittedSizes.has(key)) return;
    const { height } = e.nativeEvent.layout;
    if (height <= 0) return;
    const fits = height <= room;
    const low = fits ? current.size : current.low;
    const high = fits ? current.high : current.size;
    if (high - low <= FIT_STEP || current.tries >= 7) {
      fittedSizes.set(key, low);
      setFit({ ...current, key, size: low, low, high });
      return;
    }
    // Die Höhe wächst etwa mit dem Quadrat der Schriftgröße.
    const guess = current.size * Math.sqrt(room / height);
    const size = guess > low + FIT_STEP / 2 && guess < high - FIT_STEP / 2 ? guess : (low + high) / 2;
    setFit({ key, size, low, high, tries: current.tries + 1 });
  };
  return { size: known ?? current.size, ready: known !== undefined, onLayout };
}

const styles = StyleSheet.create({
  scroll: {
    justifyContent: 'center',
  },
  page: {
    paddingHorizontal: 12,
    paddingBottom: 6,
  },
  opening: {
    borderRadius: 8,
    alignItems: 'center',
  },
  center: {
    alignItems: 'center',
  },
  lines: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
  },
  word: {
    flexGrow: 1,
    alignItems: 'center',
  },
  last: {
    flexDirection: 'row-reverse',
    flexGrow: 1,
  },
  marker: {
    alignItems: 'center',
  },
  filler: {
    flexGrow: 1000,
  },
  glyphs: {
    writingDirection: 'rtl',
    textAlign: 'center',
    overflow: 'visible',
  },
  dot: {
    position: 'absolute',
    bottom: -4,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  gap: {
    position: 'absolute',
    height: 2,
    left: 3,
    right: 3,
  },
});

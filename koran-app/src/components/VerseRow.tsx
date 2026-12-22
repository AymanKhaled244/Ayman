import { memo, useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { sameRange } from '@/audio/verseHighlight';
import { sameMarks, type WordMark } from '@/state/wordMarks';
import { quranOverhang, useTheme } from '@/theme';
import { NumberTile } from './NumberTile';
import { VerseText } from './VerseText';

interface VerseRowProps {
  verse: number;
  words: readonly string[];
  marks: readonly WordMark[] | null;
  selected: boolean;
  learned: boolean;
  fontSize: number;
  lineHeight: number;
  /** Kleine Beschriftung über dem gewählten Vers, z. B. „Ab hier“. */
  tag?: string;
  onPress: (verse: number) => void;
  accessibilityHint?: string;
  /** Mitlesen: gerade rezitierte Wörter dieses Verses (nur der aktive Vers bekommt einen Wert). */
  activeWords?: readonly [number, number] | null;
  /** Angetipptes, gerade klingendes Wort dieses Verses. */
  soundingWord?: number | null;
  /** Wort antippen → Aussprache. Für alle Zeilen dieselbe (stabile) Funktion übergeben. */
  onWordPress?: (verse: number, wordIndex: number) => void;
}

function VerseRowBase({
  verse,
  words,
  marks,
  selected,
  learned,
  fontSize,
  lineHeight,
  tag,
  onPress,
  accessibilityHint,
  activeWords,
  soundingWord,
  onWordPress,
}: VerseRowProps) {
  const t = useTheme();
  // Pro Vers stabil, damit VerseText nur bei echten Änderungen neu zeichnet.
  const pressWord = useCallback((i: number) => onWordPress?.(verse, i), [onWordPress, verse]);
  // Nummern-Kachel mittig zur ersten Textzeile ausrichten (Amiri Quran sitzt etwas unter der Zeilenmitte).
  const tileTop = Math.max(0, Math.round((lineHeight - TILE) / 2 + fontSize * 0.14));
  return (
    <Pressable
      onPress={() => onPress(verse)}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected }}
      style={[styles.outer, { backgroundColor: t.colors.surface }]}>
      {({ pressed }) => (
        <>
          <View
            // Ohne das verliert die Fläche auf Android beim Auswählen ihre runden Ecken.
            collapsable={false}
            style={[
              styles.inner,
              {
                // Platz für tiefe Kasra-Zeichen, sonst deckt der nächste Vers sie zu.
                paddingBottom: quranOverhang(fontSize) - SEPARATOR_GAP,
                borderRadius: t.radius.lg,
                backgroundColor: selected ? t.colors.highlight : pressed ? t.colors.sunken : 'transparent',
              },
            ]}>
            <View style={[styles.side, { paddingTop: tileTop + (selected && tag ? TAG_SPACE : 0) }]}>
              <NumberTile number={verse} size={TILE} tone={selected ? 'solid' : learned ? 'soft' : 'quiet'} />
            </View>
            <View style={styles.text}>
              {selected && tag ? (
                <Text
                  style={[t.type.caption, styles.tag, { color: t.colors.accent }]}
                  maxFontSizeMultiplier={1.4}
                  numberOfLines={1}>
                  {tag}
                </Text>
              ) : null}
              <VerseText
                words={words}
                verse={verse}
                marks={marks}
                fontSize={fontSize}
                lineHeight={lineHeight}
                learned={learned}
                activeWords={activeWords}
                soundingWord={soundingWord}
                onWordPress={onWordPress ? pressWord : undefined}
              />
            </View>
          </View>
          <View style={[styles.separator, { backgroundColor: t.colors.hairline }]} />
        </>
      )}
    </Pressable>
  );
}

export const VerseRow = memo(
  VerseRowBase,
  (a, b) =>
    a.verse === b.verse &&
    a.words === b.words &&
    a.selected === b.selected &&
    a.learned === b.learned &&
    a.fontSize === b.fontSize &&
    a.lineHeight === b.lineHeight &&
    a.tag === b.tag &&
    a.onPress === b.onPress &&
    a.accessibilityHint === b.accessibilityHint &&
    a.soundingWord === b.soundingWord &&
    a.onWordPress === b.onWordPress &&
    sameRange(a.activeWords, b.activeWords) &&
    sameMarks(a.marks, b.marks),
);

const TILE = 32;
/** Abstand zwischen Vers und Trennlinie */
const SEPARATOR_GAP = 4;
/** Höhe der „Ab hier“-Zeile (caption 16 + Abstand), damit die Kachel bei der ersten Koran-Zeile bleibt. */
const TAG_SPACE = 22;

const styles = StyleSheet.create({
  outer: {
    paddingHorizontal: 8,
    paddingTop: 4,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingLeft: 10,
    paddingRight: 14,
    paddingTop: 6,
  },
  side: {
    width: TILE,
    alignItems: 'center',
  },
  text: {
    flex: 1,
  },
  tag: {
    marginTop: 6,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginTop: SEPARATOR_GAP,
    marginHorizontal: 12,
  },
});

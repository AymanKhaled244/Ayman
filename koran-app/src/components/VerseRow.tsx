import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { sameMarks, type WordMark } from '@/state/wordMarks';
import { useTheme } from '@/theme';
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
}: VerseRowProps) {
  const t = useTheme();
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
            style={[
              styles.inner,
              {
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
    sameMarks(a.marks, b.marks),
);

const TILE = 32;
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
    paddingVertical: 6,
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
    marginTop: 4,
    marginHorizontal: 12,
  },
});

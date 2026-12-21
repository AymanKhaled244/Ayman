import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { sameMarks, type WordMark } from '@/state/wordMarks';
import { useTheme } from '@/theme';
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
  return (
    <Pressable
      onPress={() => onPress(verse)}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected }}
      style={styles.outer}>
      {({ pressed }) => (
        <View
          style={[
            styles.inner,
            {
              borderRadius: t.radius.md,
              backgroundColor: selected ? t.colors.highlight : pressed ? t.colors.sunken : 'transparent',
            },
          ]}>
          {selected && tag ? (
            <Text style={[t.type.caption, styles.tag, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.4}>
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

const styles = StyleSheet.create({
  outer: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  inner: {
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  tag: {
    textTransform: 'none',
    marginTop: 4,
  },
});

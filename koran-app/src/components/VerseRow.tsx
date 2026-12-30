import { memo, useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { sameRange } from '@/audio/verseHighlight';
import { sameMarks, type WordMark } from '@/state/wordMarks';
import { quranOverhang, useTheme } from '@/theme';
import { VerseText } from './VerseText';

interface VerseRowProps {
  verse: number;
  words: readonly string[];
  marks: readonly WordMark[] | null;
  selected: boolean;
  learned: boolean;
  fontSize: number;
  lineHeight: number;
  /** Platz für die Punkte unter den Wörtern (Üben) */
  dots?: boolean;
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
  dots,
  onPress,
  accessibilityHint,
  activeWords,
  soundingWord,
  onWordPress,
}: VerseRowProps) {
  const t = useTheme();
  // Pro Vers stabil, damit VerseText nur bei echten Änderungen neu zeichnet.
  const pressWord = useCallback((i: number) => onWordPress?.(verse, i), [onWordPress, verse]);
  // Die Nummer steht auf der Höhe der ersten Textzeile (Amiri Quran sitzt etwas unter der Zeilenmitte).
  const numberTop = Math.max(0, Math.round((lineHeight - 20) / 2 + fontSize * 0.14));
  return (
    <Pressable
      onPress={() => onPress(verse)}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.row,
        {
          paddingHorizontal: t.space.lg,
          // Platz für tiefe Kasra-Zeichen, sonst deckt der nächste Vers sie zu.
          paddingBottom: dots ? 6 : quranOverhang(fontSize),
          backgroundColor: selected ? t.colors.highlight : pressed ? t.colors.sunken : 'transparent',
        },
      ]}>
      <Text
        allowFontScaling={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          t.type.caption,
          styles.number,
          { marginTop: numberTop, color: learned ? t.colors.correct : selected ? t.colors.ink : t.colors.inkMuted, fontFamily: selected || learned ? t.fonts.bold : t.fonts.regular },
        ]}>
        {verse}
      </Text>
      <View style={styles.text}>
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
          dots={dots}
        />
      </View>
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
    a.dots === b.dots &&
    a.onPress === b.onPress &&
    a.accessibilityHint === b.accessibilityHint &&
    a.soundingWord === b.soundingWord &&
    a.onWordPress === b.onWordPress &&
    sameRange(a.activeWords, b.activeWords) &&
    sameMarks(a.marks, b.marks),
);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingTop: 4,
  },
  number: {
    width: 28,
    fontVariant: ['tabular-nums'],
  },
  text: {
    flex: 1,
  },
});

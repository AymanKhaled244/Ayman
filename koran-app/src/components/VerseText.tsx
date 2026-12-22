import { memo, type ReactNode } from 'react';
import { StyleSheet, Text, type TextStyle } from 'react-native';

import { verseMarker } from '@/state/format';
import { sameMarks, type WordMark } from '@/state/wordMarks';
import { useTheme, type Palette } from '@/theme';

export interface VerseTextProps {
  /** Wörter des Verses, unverändert aus dem Tanzil-Text. */
  words: readonly string[];
  verse: number;
  /** Markierung je Wort; `null` = alles normal. */
  marks: readonly WordMark[] | null;
  fontSize: number;
  lineHeight: number;
  /** Vers ist gelernt → Verszeichen in Grün. */
  learned?: boolean;
  align?: 'right' | 'center';
}

function markStyle(mark: WordMark, c: Palette): TextStyle | undefined {
  switch (mark) {
    case 'correct':
      return { color: c.correct };
    case 'wrong':
      // Rot auf zartem Rot, durchgezogen unterstrichen – auch ohne Farbsehen erkennbar.
      return {
        color: c.wrong,
        backgroundColor: c.wrongSoft,
        textDecorationLine: 'underline',
        textDecorationStyle: 'solid',
        textDecorationColor: c.wrong,
      };
    case 'missing':
      // Bernstein auf zartem Bernstein, gepunktet unterstrichen.
      return {
        color: c.missing,
        backgroundColor: c.missingSoft,
        textDecorationLine: 'underline',
        textDecorationStyle: 'dotted',
        textDecorationColor: c.missing,
      };
    case 'hidden':
      return { color: 'transparent', backgroundColor: c.hiddenPill };
    case 'hiddenWrong':
      return {
        color: 'transparent',
        backgroundColor: c.wrongSoft,
        textDecorationLine: 'underline',
        textDecorationStyle: 'solid',
        textDecorationColor: c.wrong,
      };
    default:
      return undefined;
  }
}

/**
 * Ein Vers in Koran-Schrift, rechts nach links. Jedes Wort ist ein eigenes,
 * verschachteltes <Text> im Eltern-<Text>, damit der Zeilenumbruch natürlich bleibt
 * und einzelne Wörter eingefärbt oder verdeckt werden können, ohne das Layout zu ändern.
 */
function VerseTextBase({ words, verse, marks, fontSize, lineHeight, learned, align = 'right' }: VerseTextProps) {
  const t = useTheme();
  const c = t.colors;
  const anyHidden = !!marks && marks.some((m) => m === 'hidden' || m === 'hiddenWrong');

  const children: ReactNode[] = [];
  for (let i = 0; i < words.length; i++) {
    const style = marks ? markStyle(marks[i] ?? 'plain', c) : undefined;
    children.push(
      style ? (
        <Text key={i} style={style}>
          {words[i]}
        </Text>
      ) : (
        words[i]
      ),
    );
    children.push(' ');
  }

  return (
    <Text
      style={[
        styles.verse,
        {
          fontFamily: t.quran.fontFamily,
          fontSize,
          lineHeight,
          color: c.ink,
          textAlign: align,
        },
      ]}
      maxFontSizeMultiplier={1.4}
      accessibilityLabel={anyHidden ? `Vers ${verse}, verdeckt` : undefined}>
      {children}
      <Text style={{ color: learned ? c.correct : c.gold }} accessibilityLabel={`Vers ${verse}`}>
        {verseMarker(verse)}
      </Text>
    </Text>
  );
}

export const VerseText = memo(
  VerseTextBase,
  (a, b) =>
    a.words === b.words &&
    a.verse === b.verse &&
    a.fontSize === b.fontSize &&
    a.lineHeight === b.lineHeight &&
    a.learned === b.learned &&
    a.align === b.align &&
    sameMarks(a.marks, b.marks),
);

const styles = StyleSheet.create({
  verse: {
    writingDirection: 'rtl',
  },
});

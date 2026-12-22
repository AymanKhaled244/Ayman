import { memo, type ReactNode } from 'react';
import { StyleSheet, Text, type TextStyle } from 'react-native';

import { isWordInRange } from '@/audio/playback';
import { sameRange } from '@/audio/verseHighlight';
import { verseMarker } from '@/state/format';
import { sameMarks, type WordMark } from '@/state/wordMarks';
import { alpha, useTheme, type Palette } from '@/theme';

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
  /** Gerade rezitierte Wörter [erstes, letztes] (Mitlesen); `null` = keins. */
  activeWords?: readonly [number, number] | null;
  /** Gerade per Antippen klingendes Wort. */
  soundingWord?: number | null;
  /** Wort antippen → Aussprache. Fehlt = Wörter nicht antippbar. Verdeckte Wörter sind nie antippbar. */
  onWordPress?: (wordIndex: number) => void;
}

/**
 * Unsichtbare Schrift. Nicht 'transparent': Farbwert 0 gilt auf Android als „keine Farbe“,
 * die verdeckten Wörter wären dann lesbar.
 */
const INVISIBLE = 'rgba(255, 255, 255, 0)';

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
    case 'vowel':
      // Blau, gestrichelt: richtiges Wort, aber ein Vokal klingt anders.
      return {
        color: c.vowel,
        backgroundColor: c.vowelSoft,
        textDecorationLine: 'underline',
        textDecorationStyle: 'dashed',
        textDecorationColor: c.vowel,
      };
    case 'unsure':
      return {
        color: c.inkMuted,
        textDecorationLine: 'underline',
        textDecorationStyle: 'dashed',
        textDecorationColor: c.inkMuted,
      };
    case 'hidden':
      return { color: INVISIBLE, backgroundColor: c.hiddenPill };
    case 'hiddenWrong':
      return {
        color: INVISIBLE,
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
function VerseTextBase({
  words,
  verse,
  marks,
  fontSize,
  lineHeight,
  learned,
  align = 'right',
  activeWords,
  soundingWord,
  onWordPress,
}: VerseTextProps) {
  const t = useTheme();
  const c = t.colors;
  const anyHidden = !!marks && marks.some((m) => m === 'hidden' || m === 'hiddenWrong');
  // „Gerade gesprochen“ (Mitlesen oder angetippt): zarte Smaragd-Fläche, Textfarbe bleibt –
  // so sieht es nicht wie „richtig“ (grüner Text) aus, und Rot/Bernstein bleiben lesbar.
  // Nachts halbtransparent, sonst wäre die Fläche auf der Glut des aktiven Verses kaum zu sehen.
  const speaking: TextStyle = {
    backgroundColor: t.scheme === 'dark' ? alpha(c.accent, 0.28) : c.accentSoft,
    borderRadius: 6,
  };

  const children: ReactNode[] = [];
  for (let i = 0; i < words.length; i++) {
    const mark = marks ? (marks[i] ?? 'plain') : 'plain';
    const hidden = mark === 'hidden' || mark === 'hiddenWrong';
    const markS = markStyle(mark, c);
    const active = !hidden && (soundingWord === i || isWordInRange(activeWords, i));
    const press = onWordPress && !hidden ? () => onWordPress(i) : undefined;
    children.push(
      markS || active || press ? (
        <Text key={i} style={active ? [markS, speaking] : markS} onPress={press} suppressHighlighting>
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
    a.soundingWord === b.soundingWord &&
    a.onWordPress === b.onWordPress &&
    sameRange(a.activeWords, b.activeWords) &&
    sameMarks(a.marks, b.marks),
);

const styles = StyleSheet.create({
  verse: {
    writingDirection: 'rtl',
    // Android schneidet sonst die Kasra-Zeichen der letzten Zeile ab.
    overflow: 'visible',
  },
});

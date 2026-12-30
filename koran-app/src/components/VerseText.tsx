import { memo, type ReactNode } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { isWordInRange } from '@/audio/playback';
import { sameRange } from '@/audio/verseHighlight';
import { verseMarker } from '@/state/format';
import { sameMarks, type WordMark } from '@/state/wordMarks';
import { alpha, useTheme, type Palette } from '@/theme';

import { WordDot } from './WordDot';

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
  /** Unter jedem Wort Platz für seinen Punkt (Üben). Ohne Punkte bleibt der Platz, damit beim Rezitieren nichts springt. */
  dots?: boolean;
}

/**
 * Unsichtbare Schrift. Nicht 'transparent': Farbwert 0 gilt auf Android als „keine Farbe“,
 * die verdeckten Wörter wären dann lesbar.
 */
const INVISIBLE = 'rgba(255, 255, 255, 0)';

/** Falsches, Fehlendes und Zweifelhaftes in seiner Farbe, Richtiges bleibt schwarz. Dazu kommt der Punkt (`WordDot`). */
function markStyle(mark: WordMark, c: Palette): TextStyle | undefined {
  switch (mark) {
    case 'wrong':
      return { color: c.wrong };
    case 'missing':
      return { color: c.missing };
    case 'vowel':
      return { color: c.vowel };
    case 'hidden':
    case 'hiddenWrong':
      return { color: INVISIBLE };
    default:
      return undefined;
  }
}

/**
 * Ein Vers in Koran-Schrift, rechts nach links. Jedes Wort ist ein eigenes,
 * verschachteltes <Text> im Eltern-<Text>, damit der Zeilenumbruch natürlich bleibt
 * und einzelne Wörter eingefärbt oder verdeckt werden können, ohne das Layout zu ändern.
 * Mit `dots` steht jedes Wort für sich: Darunter kommt sein Punkt, bei verdeckten Wörtern eine Linie wie im Lückentext.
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
  dots = false,
}: VerseTextProps) {
  const t = useTheme();
  const c = t.colors;
  const anyHidden = !!marks && marks.some((m) => m === 'hidden' || m === 'hiddenWrong');
  // „Gerade gesprochen“ (Mitlesen oder angetippt): Safran hinter dem Wort.
  const speaking: TextStyle = { backgroundColor: t.scheme === 'dark' ? alpha(c.accent, 0.3) : c.accentSoft };

  const marker = (
    <Text style={{ color: learned ? c.correct : c.ornament }} accessibilityLabel={`Vers ${verse}`}>
      {verseMarker(verse)}
    </Text>
  );
  const quran: TextStyle = { fontFamily: t.quran.fontFamily, fontSize, lineHeight, color: c.ink };

  if (dots || anyHidden) {
    const cells = words.map((word, i) => {
      const mark = marks?.[i] ?? 'plain';
      const hidden = mark === 'hidden' || mark === 'hiddenWrong';
      return (
        <View key={i} style={styles.word}>
          {/* Der Rand gehört zum Text: Android schneidet Zeichen ab, die über ihr Feld hinausragen. */}
          <Text
            style={[
              styles.verse,
              quran,
              { paddingHorizontal: fontSize * 0.1, paddingBottom: fontSize * 0.22 },
              markStyle(mark, c),
              soundingWord === i ? speaking : null,
            ]}
            onPress={onWordPress && !hidden ? () => onWordPress(i) : undefined}
            suppressHighlighting
            maxFontSizeMultiplier={1.4}>
            {word}
          </Text>
          <View style={styles.dot}>
            {isDot(mark) ? <WordDot kind={mark} /> : null}
            {hidden ? <View style={[styles.gap, { backgroundColor: mark === 'hidden' ? c.inkFaint : c.wrong }]} /> : null}
          </View>
        </View>
      );
    });
    return (
      <View
        style={styles.words}
        accessible={anyHidden || undefined}
        accessibilityLabel={anyHidden ? `Vers ${verse}, verdeckt` : undefined}>
        {cells.slice(0, -1)}
        {/* Das Verszeichen bleibt beim letzten Wort, sonst stünde es manchmal allein in der nächsten Zeile. */}
        <View style={styles.last}>
          {cells.at(-1)}
          <Text style={[styles.verse, quran, { paddingRight: fontSize * 0.12 }]} maxFontSizeMultiplier={1.4}>
            {RTL_MARK}
            {marker}
            {RTL_MARK}
          </Text>
        </View>
      </View>
    );
  }

  const children: ReactNode[] = [];
  for (let i = 0; i < words.length; i++) {
    const mark = marks ? (marks[i] ?? 'plain') : 'plain';
    const markS = markStyle(mark, c);
    const active = soundingWord === i || isWordInRange(activeWords, i);
    const press = onWordPress ? () => onWordPress(i) : undefined;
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
      style={[styles.verse, quran, { textAlign: align }]}
      maxFontSizeMultiplier={1.4}>
      {children}
      {marker}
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
    a.dots === b.dots &&
    a.soundingWord === b.soundingWord &&
    a.onWordPress === b.onWordPress &&
    sameRange(a.activeWords, b.activeWords) &&
    sameMarks(a.marks, b.marks),
);

/** Allein stehend hält Android die Klammern um die Versnummer sonst für Text von links und dreht sie um. */
const RTL_MARK = '\u200F';

const isDot = (mark: WordMark): mark is 'correct' | 'wrong' | 'missing' | 'vowel' | 'unsure' => mark !== 'plain' && mark !== 'hidden' && mark !== 'hiddenWrong';

const styles = StyleSheet.create({
  words: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
  },
  last: {
    flexDirection: 'row-reverse',
  },
  word: {
    alignItems: 'center',
  },
  dot: {
    height: 16,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gap: {
    height: 2,
    alignSelf: 'stretch',
    marginHorizontal: 4,
  },
  verse: {
    writingDirection: 'rtl',
    // Android schneidet sonst die Kasra-Zeichen der letzten Zeile ab.
    overflow: 'visible',
  },
});

import { memo, useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { getSurah } from '@/quran';
import { LINES_PER_PAGE, MIN_GAP, MUSHAF_BASMALA, pageEm, pageLines, verseSign, type MushafLine, type MushafWord } from '@/quran/mushaf';
import { juzOf } from '@/quran/pages';
import type { WordMark } from '@/state/wordMarks';
import { useTheme, type Palette } from '@/theme';

import { MushafFlow, type MushafPageProps } from './MushafFlow';
import { WordDot } from './WordDot';

const SIDE = 13;
/** Zeile mit Sure und Juz über dem Text, Seitenzahl darunter. Im Ruhezustand liegen sie unter Kopf und Leiste. */
export const PAGE_HEAD = 28;
export const PAGE_FOOT = 30;
/** So viel größer darf eine kürzere Zeile sein als die längste der Seite, damit die Wörter nicht auseinanderreißen. */
const STRETCH = 1.12;
/** Angenehmer Wortabstand in em */
const GAP = 0.27;
/** Ist eine Zeile kürzer, steht sie in der Mitte (Ende einer kurzen Sure), statt auseinandergezogen zu werden. */
const SHORT_LINE = 0.72;

/** Eine Seite wie im gedruckten Mushaf: 15 Zeilen mit genau denselben Wörtern. */
function MushafPageBase(props: MushafPageProps) {
  // Größere Schrift passt nicht in die gedruckten Zeilen.
  return props.scale > 1.02 ? <MushafFlow {...props} /> : <PrintedPage {...props} />;
}

export const MushafPage = memo(MushafPageBase);

function PrintedPage(props: MushafPageProps) {
  const { page, width, room } = props;
  const t = useTheme();
  const c = t.colors;
  const lines = pageLines(page);
  const first = useMemo(() => lines.find((l) => l.kind === 'text')?.words[0] as MushafWord, [lines]);
  const inner = width - 2 * SIDE;
  // Die ersten beiden Seiten haben nur 8 Zeilen und stehen größer in der Mitte.
  const opening = page <= 2;
  const height = (room - PAGE_HEAD - PAGE_FOOT) / (opening ? 11 : LINES_PER_PAGE);
  const size = Math.min(inner / pageEm(page), height / 1.75);
  const largest = Math.min(size * STRETCH, height / 1.7);

  return (
    <View style={{ width, height: room }}>
      <View style={[styles.head, { height: PAGE_HEAD }]}>
        <Text style={[t.type.footnote, { color: c.inkMuted }]} allowFontScaling={false}>
          {getSurah(first.surah).nameTransliterated}
        </Text>
        <Text style={[t.type.footnote, { color: c.inkMuted }]} allowFontScaling={false}>
          Juz {juzOf(first.surah, first.verse)}
        </Text>
      </View>
      <View style={opening ? styles.opening : null}>
        {lines.map((line) => (
          <View key={line.line} style={[styles.line, { height, marginHorizontal: SIDE }]}>
            {line.kind === 'text' ? (
              <TextLine line={line} size={size} largest={largest} height={height} inner={inner} {...props} />
            ) : line.kind === 'name' ? (
              <View style={[styles.name, { backgroundColor: c.band, height: height * 0.84 }]}>
                <Text
                  accessibilityRole="header"
                  accessibilityLabel={`Sure ${line.surah}, ${getSurah(line.surah).nameTransliterated}`}
                  allowFontScaling={false}
                  style={{ fontFamily: t.fonts.arabic, fontSize: size, lineHeight: height * 0.84, color: c.onBand }}>
                  {getSurah(line.surah).nameArabic}
                </Text>
              </View>
            ) : (
              <Glyphs text={MUSHAF_BASMALA} size={size} color={c.ink} />
            )}
          </View>
        ))}
      </View>
      <View style={[styles.foot, { height: PAGE_FOOT }]}>
        <View style={[styles.number, { borderColor: c.hairline }]}>
          <Text style={[t.type.footnote, styles.digits, { color: c.inkMuted, fontFamily: t.fonts.bold }]} allowFontScaling={false} accessibilityLabel={`Seite ${page}`}>
            {page}
          </Text>
        </View>
      </View>
    </View>
  );
}

interface TextLineProps extends MushafPageProps {
  line: Extract<MushafLine, { kind: 'text' }>;
  size: number;
  largest: number;
  height: number;
  inner: number;
}

type Cell = { kind: 'word'; word: MushafWord } | { kind: 'sign'; word: MushafWord };

function TextLine({ line, size: smallest, largest, height, inner, surah, start, marksFor, active, sounding, isLearned, onWordPress, onVersePress, verseHint }: TextLineProps) {
  const t = useTheme();
  const c = t.colors;
  const cells = line.words.flatMap((word): Cell[] => (word.last ? [{ kind: 'word', word }, { kind: 'sign', word }] : [{ kind: 'word', word }]));
  const short = (line.em + MIN_GAP * (cells.length - 1)) * smallest < inner * SHORT_LINE;
  const size = short ? smallest : Math.max(smallest, Math.min(largest, inner / (line.em + GAP * (cells.length - 1))));
  const chosen = (cell: Cell | undefined): boolean => !!cell && cell.word.surah === surah && cell.word.verse === start;

  return (
    <View style={[styles.row, { justifyContent: short ? 'center' : 'space-between' }]}>
      {cells.map((cell, i) => {
        const { word } = cell;
        const own = word.surah === surah;
        const on = chosen(cell);
        // Die Tönung läuft über die Lücken weg und ist nur an den Enden rund.
        const begins = on && !chosen(cells[i - 1]);
        const ends = on && !chosen(cells[i + 1]);
        const key = `${word.verse}:${word.from}:${cell.kind}`;
        const gap =
          i === 0 ? null : (
            <View
              key={`${key}:luecke`}
              style={[styles.gap, short ? { width: size * 0.3 } : styles.wide, { minWidth: size * MIN_GAP * 0.5, backgroundColor: on && !begins ? c.highlight : undefined }]}
            />
          );
        const tint = on
          ? { backgroundColor: c.highlight, ...(begins ? styles.begins : null), ...(ends ? styles.ends : null), ...(i === 0 ? styles.atStart : null), ...(i === cells.length - 1 ? styles.atEnd : null) }
          : null;
        if (cell.kind === 'sign') {
          return [
            gap,
            <Pressable
              key={key}
              onPress={() => onVersePress(word.surah, word.verse)}
              accessibilityRole="button"
              accessibilityLabel={`Vers ${word.verse}${on ? ', gewählt' : ''}`}
              accessibilityHint={verseHint}
              style={[styles.cell, { height }, tint]}>
              <Glyphs text={verseSign(word.surah, word.verse)} size={size} color={isLearned(word.surah, word.verse) ? c.correct : on ? c.accent : c.ornament} />
            </Pressable>,
          ];
        }
        const marks = own ? marksFor(word.verse) : null;
        const speaking =
          own &&
          ((!!active && active.verse === word.verse && word.to >= active.words[0] && word.from <= active.words[1]) ||
            (!!sounding && sounding.verse === word.verse && sounding.word >= word.from && sounding.word <= word.to));
        return [
          gap,
          <Pressable
            key={key}
            onPress={() => onWordPress(word.surah, word.verse, word.from)}
            accessibilityLabel={isHidden(marks?.[word.from]) ? 'verdecktes Wort' : word.label}
            style={[styles.cell, { height }, tint]}>
            {speaking ? <View style={[styles.speaking, { backgroundColor: c.accentSoft }]} /> : null}
            <Word text={word.glyphs} mark={worst(marks, word)} size={size} height={height} />
          </Pressable>,
        ];
      })}
    </View>
  );
}

const isHidden = (mark: WordMark | undefined): boolean => mark === 'hidden' || mark === 'hiddenWrong';

/** Stehen zwei unserer Wörter in einem Feld (15:7), zählt das auffälligere. */
function worst(marks: readonly WordMark[] | null, { from, to }: MushafWord): WordMark {
  if (!marks) return 'plain';
  const all = marks.slice(from, to + 1);
  return all.find((m) => m !== 'plain' && m !== 'correct') ?? all.find((m) => m === 'correct') ?? 'plain';
}

/** Unsichtbar, aber nicht 'transparent': Farbwert 0 gilt auf Android als „keine Farbe“, verdeckte Wörter wären lesbar. */
const INVISIBLE = 'rgba(255, 255, 255, 0)';

function wordColor(mark: WordMark, c: Palette): string {
  if (mark === 'wrong') return c.wrong;
  if (mark === 'missing') return c.missing;
  if (mark === 'vowel') return c.vowel;
  return isHidden(mark) ? INVISIBLE : c.ink;
}

const Word = memo(function Word({ text, mark, size, height }: { text: string; mark: WordMark; size: number; height: number }) {
  const { colors: c } = useTheme();
  return (
    <>
      <Glyphs text={text} size={size} color={wordColor(mark, c)} />
      {isHidden(mark) ? (
        <View style={[styles.cover, { bottom: height * 0.24, backgroundColor: mark === 'hidden' ? c.inkFaint : c.wrong }]} />
      ) : mark !== 'plain' ? (
        <View style={styles.dot}>
          <View style={{ transform: [{ scale: Math.min(1, size / 26) }] }}>
            <WordDot kind={mark as Exclude<WordMark, 'plain' | 'hidden' | 'hiddenWrong'>} />
          </View>
        </View>
      ) : null}
    </>
  );
});

function Glyphs({ text, size, color }: { text: string; size: number; color: string }) {
  const { fonts } = useTheme();
  return (
    <Text allowFontScaling={false} style={[styles.glyphs, { fontFamily: fonts.mushaf, fontSize: size, lineHeight: size * 1.9, color }]}>
      {text}
    </Text>
  );
}

const RADIUS = 9;

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SIDE + 2,
  },
  foot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: {
    minWidth: 52,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digits: {
    fontVariant: ['tabular-nums'],
    lineHeight: 18,
  },
  opening: {
    flex: 1,
    justifyContent: 'center',
  },
  line: {
    justifyContent: 'center',
    alignItems: 'stretch',
  },
  name: {
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
  },
  gap: {
    alignSelf: 'stretch',
  },
  wide: {
    flexGrow: 1,
  },
  cell: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  begins: {
    borderTopRightRadius: RADIUS,
    borderBottomRightRadius: RADIUS,
  },
  ends: {
    borderTopLeftRadius: RADIUS,
    borderBottomLeftRadius: RADIUS,
  },
  /** Am Rand ragt die Tönung etwas über die Zeile hinaus, damit sie nicht an den Buchstaben klebt. */
  atStart: {
    marginRight: -7,
    paddingRight: 7,
  },
  atEnd: {
    marginLeft: -7,
    paddingLeft: 7,
  },
  speaking: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: -3,
    right: -3,
    borderRadius: RADIUS,
  },
  glyphs: {
    writingDirection: 'rtl',
    textAlign: 'center',
    pointerEvents: 'none',
    ...(Platform.OS === 'web' ? ({ whiteSpace: 'nowrap' } as object) : null),
  },
  dot: {
    position: 'absolute',
    bottom: -3,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  cover: {
    position: 'absolute',
    height: 2,
    left: 2,
    right: 2,
  },
});

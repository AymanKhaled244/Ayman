import { Fragment, memo } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getSurah } from '@/quran';
import { LINES_PER_PAGE, MIN_GAP, MUSHAF_BASMALA, pageEm, pageLines, verseSign, type MushafLine, type MushafWord } from '@/quran/mushaf';
import type { WordMark } from '@/state/wordMarks';
import { useTheme, type Palette } from '@/theme';

import { MushafFlow, type MushafPageProps } from './MushafFlow';
import { WordDot } from './WordDot';

const SIDE = 10;
/** So viel größer darf eine kürzere Zeile sein als die längste der Seite: So füllt jede Zeile die Breite, ohne Löcher zwischen den Wörtern. */
const STRETCH = 1.18;
/** Angenehmer Wortabstand in em */
const GAP = 0.22;
/** Bräuchte eine Zeile größere Lücken (in em), steht sie in der Mitte. Am Ende einer Sure und auf Seiten mit mehreren kurzen Suren gilt das früher. */
const WIDEST_GAP = 1.6;
const WIDEST_GAP_END = 0.7;
/** Zeilenhöhe in em, darunter stoßen die Zeichen aneinander. */
const MIN_LINE = 1.42;
/** So weit darf die Schrift für einen niedrigen Bildschirm schrumpfen. Reicht das nicht, lässt sich die Seite schieben. */
const SHRINK = 0.85;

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
  // Auf Tablets und im Querformat bleibt die Seite so schmal, dass sie ganz zu sehen ist.
  const sheet = Math.min(width, Math.max(480, room * 0.72));
  const inner = sheet - 2 * SIDE;
  // Die ersten beiden Seiten haben nur 8 Zeilen und stehen größer in der Mitte.
  const opening = page <= 2;
  const rows = opening ? 10 : LINES_PER_PAGE;
  const full = inner / pageEm(page);
  const size = opening ? Math.min(full, room / rows / 1.65) : Math.min(full, Math.max(full * SHRINK, room / rows / MIN_LINE));
  const height = Math.max(room / rows, size * MIN_LINE);

  const text = (
    <View style={[styles.sheet, { width: inner, height: Math.max(room, height * rows) }]}>
      {/* Die Tönung des gewählten Verses liegt hinter allen Zeilen: Buchstaben ragen in die Nachbarzeile und würden sonst angeschnitten. */}
      <View style={[StyleSheet.absoluteFill, styles.behind]} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {lines.map((line) => (
          <View key={line.line} style={[styles.line, { height }]}>
            {line.kind === 'text' && line.words.some((w) => w.surah === props.surah && w.verse === props.start) ? (
              <TextLine line={line} size={size} height={height} inner={inner} {...props} tint />
            ) : null}
          </View>
        ))}
      </View>
      {lines.map((line) => (
        <View key={line.line} style={[styles.line, { height }]}>
          {line.kind === 'text' ? (
            <TextLine line={line} size={size} height={height} inner={inner} {...props} />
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
  );
  if (height * rows <= room + 1) return <View style={{ width, height: room }}>{text}</View>;
  return (
    <ScrollView style={{ width, height: room }} showsVerticalScrollIndicator={false}>
      {text}
    </ScrollView>
  );
}

interface TextLineProps extends MushafPageProps {
  line: Extract<MushafLine, { kind: 'text' }>;
  /** Schriftgröße der längsten Zeile der Seite */
  size: number;
  height: number;
  inner: number;
  /** Nur die Tönung zeichnen, die Wörter halten unsichtbar den Platz */
  tint?: boolean;
}

interface Cell {
  kind: 'word' | 'sign';
  word: MushafWord;
}

function TextLine({ page, line, size: smallest, height, inner, surah, start, marksFor, active, sounding, isLearned, onWordPress, onVersePress, verseHint, tint }: TextLineProps) {
  const t = useTheme();
  const c = t.colors;
  const cells = line.words.flatMap((word): Cell[] => (word.last ? [{ kind: 'word', word }, { kind: 'sign', word }] : [{ kind: 'word', word }]));
  const gaps = Math.max(1, cells.length - 1);
  const wide = Math.max(smallest, Math.min(smallest * STRETCH, height / MIN_LINE, inner / (line.em + GAP * gaps)));
  const end = line.words[line.words.length - 1];
  const ending = end.last && end.verse === getSurah(end.surah).verseCount;
  const centered = (inner / wide - line.em) / gaps > (ending || pageLines(page).filter((l) => l.kind === 'name').length > 1 ? WIDEST_GAP_END : WIDEST_GAP);
  const size = centered ? smallest : wide;
  const chosen = ({ word }: Cell): boolean => word.surah === surah && word.verse === start;
  // Ausgerechnet statt `flexGrow`: Auf dem Handy nähme das getönte Stück sonst die ganze Zeile ein und schöbe Wörter aus dem Bild.
  // `flexShrink` fängt auf, dass jedes Gerät Wortbreiten auf ganze Bildpunkte aufrundet.
  const space = { width: centered ? size * 0.3 : Math.max(0, inner - line.em * size) / gaps, flexShrink: 1 };

  const draw = (cell: Cell, on: boolean) => {
    const { word } = cell;
    if (tint) {
      return (
        <View style={[styles.cell, { height }]}>
          <Glyphs text={cell.kind === 'sign' ? verseSign(word.surah, word.verse) : word.glyphs} size={size} color={INVISIBLE} />
        </View>
      );
    }
    if (cell.kind === 'sign') {
      return (
        <Pressable
          onPress={() => onVersePress(word.surah, word.verse)}
          accessibilityRole="button"
          accessibilityLabel={`Vers ${word.verse}${on ? ', gewählt' : ''}`}
          accessibilityHint={verseHint}
          style={[styles.cell, { height }]}>
          <Glyphs text={verseSign(word.surah, word.verse)} size={size} color={isLearned(word.surah, word.verse) ? c.correct : on ? c.accent : c.ornament} />
        </Pressable>
      );
    }
    const own = word.surah === surah;
    const marks = own ? marksFor(word.verse) : null;
    const speaking =
      own &&
      ((!!active && active.verse === word.verse && word.to >= active.words[0] && word.from <= active.words[1]) ||
        (!!sounding && sounding.verse === word.verse && sounding.word >= word.from && sounding.word <= word.to));
    return (
      <Pressable
        onPress={() => onWordPress(word.surah, word.verse, word.from)}
        accessibilityLabel={isHidden(marks?.[word.from]) ? 'verdecktes Wort' : word.label}
        style={[styles.cell, { height }]}>
        {speaking ? <View style={[styles.speaking, { backgroundColor: c.accentSoft }]} /> : null}
        <Word text={word.glyphs} mark={worst(marks, word)} size={size} height={height} />
      </Pressable>
    );
  };

  const run = (part: Cell[], on: boolean) =>
    part.map((cell, i) => (
      <Fragment key={`${cell.word.verse}:${cell.word.from}:${cell.kind}`}>
        {i > 0 ? <View style={space} /> : null}
        {draw(cell, on)}
      </Fragment>
    ));

  // Der gewählte Vers liegt als ein Stück auf seiner Tönung.
  const from = cells.findIndex(chosen);
  const to = cells.findLastIndex(chosen) + 1;
  return (
    <View style={[styles.row, { justifyContent: centered ? 'center' : 'space-between' }]}>
      {from < 0 ? (
        run(cells, false)
      ) : (
        <>
          {run(cells.slice(0, from), false)}
          {from > 0 ? <View style={space} /> : null}
          <View
            style={[
              styles.chosen,
              { backgroundColor: tint ? c.highlight : undefined },
              from === 0 ? styles.atStart : null,
              to === cells.length ? styles.atEnd : null,
            ]}>
            {run(cells.slice(from, to), true)}
          </View>
          {to < cells.length ? <View style={space} /> : null}
          {run(cells.slice(to), false)}
        </>
      )}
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
  sheet: {
    alignSelf: 'center',
    justifyContent: 'center',
  },
  behind: {
    justifyContent: 'center',
    pointerEvents: 'none',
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
  cell: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  chosen: {
    flexShrink: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    borderRadius: RADIUS,
  },
  /** Am Rand ragt die Tönung etwas über die Zeile hinaus, damit sie nicht an den Buchstaben klebt. */
  atStart: {
    marginRight: -6,
    paddingRight: 6,
  },
  atEnd: {
    marginLeft: -6,
    paddingLeft: 6,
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

import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { wordAudioKey } from '@/audio/verseHighlight';
import { AudioIcon } from '@/components/audio/AudioIcon';

import { RESULT_CAVEAT, type Mistake, type ResultSummaryData } from '@/state/recitationSession';
import { useTheme } from '@/theme';
import type { WordStatus } from '@/types';
import { Button } from './Button';

const MAX_LISTED = 8;
const MAX_UNSURE = 3;
/** Höchstens so viel vom Bildschirm; darüber bleiben die markierten Verse sichtbar. */
const MAX_SCREEN_SHARE = 0.48;

interface ResultSummaryProps {
  summary: ResultSummaryData;
  startVerse: number;
  /** Vorschlag, wo es weitergeht; `null` = Sure zu Ende. */
  nextVerse: number | null;
  onAgain: () => void;
  onContinue: (verse: number) => void;
  onRestart: () => void;
  /** Vers hinter dem ersten Fehler, falls man trotzdem weiterwill; `null` = keiner. */
  skipToVerse?: number | null;
  /** Status der rezitierten Wörter in Reihenfolge – für den Wort-Balken. */
  statuses?: readonly WordStatus[];
  /** Richtiges Wort anhören (Fehlerliste antippbar). Fehlt = Liste nur zum Lesen. */
  onPlayWord?: (verse: number, wordIndex: number) => void;
  /** "vers:wortIndex" des gerade klingenden Wortes (useWordAudio().playingKey) */
  soundingKey?: string | null;
}

function headline(s: ResultSummaryData): { title: string; note: string } {
  if (s.correct === 0) {
    return {
      title: 'Das passte nicht zum Text',
      note: 'Hast du beim markierten Vers angefangen? Tippe sonst den Vers an, mit dem du beginnst.',
    };
  }
  if (s.correct === s.recited) {
    return { title: `Alle ${s.recited} Wörter richtig`, note: 'Mashallah – weiter so.' };
  }
  const ratio = s.correct / Math.max(1, s.recited);
  return {
    title: `${s.correct} von ${s.recited} Wörtern richtig`,
    note:
      ratio >= 0.8
        ? 'Fast geschafft. Schau dir die markierten Wörter an.'
        : 'Lies die markierten Stellen in Ruhe nach und versuch es nochmal.',
  };
}

/** Ergebnis-Blatt: Der Inhalt scrollt, Hinweis und Knöpfe bleiben auch bei kleinem Bild und großer Schrift sichtbar. */
function SummarySheet({ children, buttons }: { children: ReactNode; buttons: ReactNode }) {
  const t = useTheme();
  const { height } = useWindowDimensions();
  return (
    <View style={{ gap: t.space.xs, maxHeight: height * MAX_SCREEN_SHARE }}>
      <ScrollView style={styles.scroll} contentContainerStyle={{ gap: t.space.sm }}>
        {children}
      </ScrollView>
      <Text style={[t.type.footnote, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.2}>
        {RESULT_CAVEAT}
      </Text>
      <View style={{ gap: t.space.xxs }}>{buttons}</View>
    </View>
  );
}

/** Zusammenfassung nach dem Üben: Anzahl richtig, Fehlerliste, nächster Schritt. */
export function ResultSummary({
  summary,
  startVerse,
  nextVerse,
  skipToVerse = null,
  onAgain,
  onContinue,
  onRestart,
  statuses,
  onPlayWord,
  soundingKey,
}: ResultSummaryProps) {
  const t = useTheme();
  const { title, note } = headline(summary);
  const listed = summary.mistakes.slice(0, MAX_LISTED);
  const more = summary.mistakes.length - listed.length;
  const { unsure } = summary;
  const showList = listed.length > 0 && summary.correct > 0;

  const again = `Nochmal ab Vers ${startVerse}`;
  const buttons =
    nextVerse === null ? (
      <>
        <Button label="Sure von vorn" icon="retry" onPress={onRestart} />
        <Button label="Nochmal" variant="plain" icon="retry" onPress={onAgain} />
      </>
    ) : nextVerse === startVerse ? (
      <>
        <Button label={again} icon="retry" onPress={onAgain} />
        {skipToVerse !== null ? (
          <Button label={`Trotzdem weiter ab Vers ${skipToVerse}`} variant="plain" icon="forward" onPress={() => onContinue(skipToVerse)} />
        ) : null}
      </>
    ) : (
      <>
        <Button label={`Weiter ab Vers ${nextVerse}`} icon="forward" onPress={() => onContinue(nextVerse)} />
        <Button label={again} variant="plain" icon="retry" onPress={onAgain} />
      </>
    );

  return (
    <SummarySheet buttons={buttons}>
      <View accessible accessibilityLabel={`${title}. ${note}`}>
        <Text style={[t.type.title2, { color: t.colors.ink }]} maxFontSizeMultiplier={1.5}>
          {title}
        </Text>
        {showList ? null : (
          <Text style={[t.type.subhead, { color: t.colors.inkMuted, marginTop: 2 }]} maxFontSizeMultiplier={1.5}>
            {note}
          </Text>
        )}
      </View>

      {statuses && statuses.length > 0 && summary.correct > 0 ? <WordBar statuses={statuses} /> : null}

      {/* Die Fehler zuerst: Auf kleinen Handys ist nur der obere Teil ohne Scrollen zu sehen. */}
      {showList ? (
        <View style={{ gap: 2 }}>
          {listed.map((m) => {
            const key = wordAudioKey(m.verse, m.wordIndex);
            return (
              <MistakeLine
                key={key}
                mistake={m}
                sounding={soundingKey === key}
                onPlay={onPlayWord && m.kind !== 'verse' ? () => onPlayWord(m.verse, m.wordIndex) : undefined}
              />
            );
          })}
          {more > 0 ? (
            <Text style={[t.type.footnote, { color: t.colors.inkMuted }]}>
              … und {more} {more === 1 ? 'weitere Stelle' : 'weitere Stellen'} im Text markiert
            </Text>
          ) : null}
        </View>
      ) : null}
      {unsure.length > 0 ? (
        <Text style={[t.type.subhead, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.5}>
          Nicht sicher erkannt:{' '}
          <Text style={{ fontFamily: t.quran.fontFamily, fontSize: 19, color: t.colors.ink }}>
            {unsure.slice(0, MAX_UNSURE).map((w) => w.expected).join(' · ')}
          </Text>
          {unsure.length > MAX_UNSURE ? ` und ${unsure.length - MAX_UNSURE} weitere` : ''}. Zählt nicht als Fehler.
        </Text>
      ) : null}
      {showList ? <Legend vowel={summary.mistakes.some((m) => m.kind === 'vowel')} unsure={unsure.length > 0} /> : null}
      {showList && onPlayWord ? (
        <View style={[styles.listenHint, { gap: t.space.xxs + 2 }]}>
          <AudioIcon name="speaker" size={16} color={t.colors.accent} />
          <Text style={[t.type.footnote, styles.flex, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.4}>
            Tippe einen Fehler an, um die richtige Aussprache zu hören.
          </Text>
        </View>
      ) : null}
    </SummarySheet>
  );
}

function MistakeLine({ mistake, sounding, onPlay }: { mistake: Mistake; sounding?: boolean; onPlay?: () => void }) {
  const t = useTheme();
  const arabic = { fontFamily: t.quran.fontFamily, fontSize: 21, color: t.colors.ink };
  const label =
    mistake.kind === 'verse'
      ? `Vers ${mistake.verse} ausgelassen`
      : mistake.kind === 'vowel'
      ? `Vers ${mistake.verse}: Vokal prüfen bei ${mistake.expected}`
      : mistake.kind === 'missing'
      ? `Vers ${mistake.verse}: ${mistake.expected} ausgelassen`
      : mistake.heard
        ? `Vers ${mistake.verse}: statt ${mistake.expected} wurde ${mistake.heard} gehört`
        : `Vers ${mistake.verse}: ${mistake.expected} nicht richtig`;
  const line = mistake.kind === 'verse' ? (
    <Text style={[t.type.callout, styles.line, { color: t.colors.missing, fontFamily: t.fonts.semibold }]} maxFontSizeMultiplier={1.3}>
      {label}
    </Text>
  ) : (
    <Text
      style={[t.type.callout, styles.line, onPlay ? styles.flex : undefined, { color: t.colors.inkMuted }]}
      accessibilityLabel={onPlay ? undefined : label}
      maxFontSizeMultiplier={1.3}>
      <Text style={{ color: t.colors.ink, fontFamily: t.fonts.semibold }}>Vers {mistake.verse}: </Text>
      {mistake.kind === 'missing' ? (
        <>
          <Text style={[arabic, { color: t.colors.missing }]}>{mistake.expected}</Text>
          {' ausgelassen'}
        </>
      ) : mistake.heard ? (
        <>
          {'Gehört: '}
          <Text style={arabic}>{mistake.heard}</Text>
          {' statt '}
          <Text style={[arabic, { color: mistake.kind === 'vowel' ? t.colors.vowel : t.colors.wrong }]}>{mistake.expected}</Text>
          {mistake.kind === 'vowel' ? ' · Vokal prüfen' : null}
        </>
      ) : (
        <>
          <Text style={[arabic, { color: t.colors.wrong }]}>{mistake.expected}</Text>
          {' nicht richtig'}
        </>
      )}
    </Text>
  );
  if (!onPlay) return line;
  // Ganze Zeile antippbar (große Fläche) – spielt das richtige Wort.
  return (
    <Pressable
      onPress={onPlay}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Spielt die richtige Aussprache ab"
      style={({ pressed }) => [
        styles.mistakeRow,
        {
          backgroundColor: sounding ? t.colors.accentSoft : pressed ? t.colors.sunken : 'transparent',
          borderRadius: t.radius.md,
          paddingHorizontal: t.space.xs,
          gap: t.space.xs,
        },
      ]}>
      {line}
      <View style={[styles.speaker, { backgroundColor: sounding ? t.colors.accent : t.colors.accentSoft }]}>
        <AudioIcon name="speaker" size={16} color={sounding ? t.colors.onAccent : t.colors.accent} />
      </View>
    </Pressable>
  );
}

/**
 * Wort-Balken: ein Strich je rezitiertem Wort, in Reihenfolge – zeigt auf einen Blick,
 * wo es gehakt hat. Bei sehr vielen Wörtern werden gleiche Nachbarn zu Abschnitten zusammengefasst.
 */
export function WordBar({ statuses }: { statuses: readonly WordStatus[] }) {
  const t = useTheme();
  const color = (s: WordStatus) => (s === 'wrong' ? t.colors.wrong : s === 'vowel' ? t.colors.vowel : s === 'missing' ? t.colors.missing : t.colors.correct);
  const shown = statuses.filter((s) => s !== 'pending' && s !== 'unsure');
  if (shown.length === 0) return null;
  let segments: { status: WordStatus; count: number }[];
  if (shown.length <= 36) {
    segments = shown.map((status) => ({ status, count: 1 }));
  } else {
    segments = [];
    for (const s of shown) {
      const last = segments[segments.length - 1];
      if (last && last.status === s) last.count++;
      else segments.push({ status: s, count: 1 });
    }
  }
  return (
    <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {segments.map((seg, i) => (
        <View
          key={i}
          style={{
            flexGrow: seg.count,
            flexBasis: 0,
            minWidth: 4,
            height: 8,
            borderRadius: 4,
            backgroundColor: color(seg.status),
          }}
        />
      ))}
    </View>
  );
}

/** Kleine Legende: Farbe + Linie, damit niemand sich auf Farbe allein verlassen muss. */
export function Legend({ vowel = false, unsure = false }: { vowel?: boolean; unsure?: boolean }) {
  const t = useTheme();
  const item = (label: string, color: string, decoration?: 'solid' | 'dotted' | 'dashed') => (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text
        style={[
          t.type.footnote,
          {
            color,
            fontFamily: t.fonts.semibold,
            textDecorationLine: decoration ? 'underline' : 'none',
            textDecorationStyle: decoration,
            textDecorationColor: color,
          },
        ]}
        maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </View>
  );
  return (
    <View
      style={[styles.legend, { gap: t.space.md }]}
      accessible
      accessibilityLabel="Legende: Grün heißt richtig, rot unterstrichen heißt falsch, blau gestrichelt heißt Vokal prüfen, gepunktet unterstrichen heißt ausgelassen, grau gestrichelt heißt nicht sicher erkannt.">
      {item('richtig', t.colors.correct)}
      {item('falsch', t.colors.wrong, 'solid')}
      {vowel ? item('Vokal prüfen', t.colors.vowel, 'dashed') : null}
      {item('ausgelassen', t.colors.missing, 'dotted')}
      {unsure ? item('nicht sicher', t.colors.inkMuted, 'dashed') : null}
    </View>
  );
}

interface MemorizeSummaryProps {
  completedVerses: number[];
  /** Davon mit „Tipp“ oder „Vers zeigen“ aufgedeckt: zählen nicht als gelernt. */
  helpedVerses: number[];
  newlyRevealed: number;
  startVerse: number;
  nextVerse: number | null;
  onAgain: () => void;
  onHint: () => void;
  onContinue: (verse: number) => void;
  hintDisabled?: boolean;
}

function versesText(verses: number[]): string {
  if (verses.length === 1) return `Vers ${verses[0]} sitzt`;
  const contiguous = verses.every((v, i) => i === 0 || v === verses[i - 1] + 1);
  return contiguous
    ? `Verse ${verses[0]}–${verses[verses.length - 1]} sitzen`
    : `${verses.length} Verse sitzen`;
}

/** Zusammenfassung im Auswendig-Modus. */
export function MemorizeSummary({
  completedVerses,
  helpedVerses,
  newlyRevealed,
  startVerse,
  nextVerse,
  onAgain,
  onHint,
  onContinue,
  hintDisabled,
}: MemorizeSummaryProps) {
  const t = useTheme();
  const learned = completedVerses.filter((v) => !helpedVerses.includes(v));
  const helped = helpedVerses.length > 0;
  const title =
    learned.length > 0
      ? `${versesText(learned)} – Mashallah!`
      : helped
      ? 'Richtig gelesen'
      : newlyRevealed > 0
        ? `${newlyRevealed} ${newlyRevealed === 1 ? 'Wort' : 'Wörter'} aufgedeckt`
        : 'Noch kein neues Wort erkannt';
  const note =
    helped
      ? `${learned.length > 0 ? 'Als gelernt gespeichert. ' : ''}${helpedVerses.length === 1 ? `Vers ${helpedVerses[0]} war` : 'Einige Verse waren'} mit Hilfe aufgedeckt. Jetzt nochmal ohne Hilfe.`
      : learned.length > 0
      ? 'Als gelernt gespeichert.'
      : newlyRevealed > 0
      ? 'Verdeckte Wörter waren falsch, fehlten oder wurden nicht sicher erkannt. „Tipp“ deckt das nächste auf.'
      : 'Sag die Stelle nochmal auf. Ein Tipp hilft beim Anfangen.';

  const canContinue = nextVerse !== null && nextVerse !== startVerse;
  const goOn = canContinue ? () => onContinue(nextVerse) : undefined;
  const buttons = helped ? (
    <>
      <Button label="Nochmal ohne Hilfe" icon="retry" onPress={onAgain} />
      {goOn ? <Button label={`Weiter ab Vers ${nextVerse}`} variant="plain" icon="forward" onPress={goOn} /> : null}
    </>
  ) : (
    <>
      {goOn ? (
        <Button label={`Weiter ab Vers ${nextVerse}`} icon="forward" onPress={goOn} />
      ) : (
        <Button label="Nochmal" icon="retry" onPress={onAgain} />
      )}
      <View style={styles.buttons}>
        <Button label="Tipp" variant="plain" icon="hint" onPress={onHint} disabled={hintDisabled} style={styles.flex} />
        {goOn ? <Button label="Nochmal" variant="plain" icon="retry" onPress={onAgain} style={styles.flex} /> : null}
      </View>
    </>
  );

  return (
    <SummarySheet buttons={buttons}>
      <View accessible accessibilityLabel={`${title}. ${note}`}>
        <Text style={[t.type.title2, { color: t.colors.ink }]} maxFontSizeMultiplier={1.5}>
          {title}
        </Text>
        <Text style={[t.type.subhead, { color: t.colors.inkMuted, marginTop: 2 }]} maxFontSizeMultiplier={1.5}>
          {note}
        </Text>
      </View>
    </SummarySheet>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  listenHint: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  mistakeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  speaker: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: {
    lineHeight: 38,
    overflow: 'visible',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  bar: {
    flexDirection: 'row',
    gap: 3,
  },
  buttons: {
    flexDirection: 'row',
  },
  flex: { flex: 1 },
});

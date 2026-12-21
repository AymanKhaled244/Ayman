import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Mistake, ResultSummaryData } from '@/state/recitationSession';
import { useTheme } from '@/theme';
import { Button } from './Button';

const MAX_LISTED = 8;

interface ResultSummaryProps {
  summary: ResultSummaryData;
  startVerse: number;
  /** Vorschlag, wo es weitergeht; `null` = Sure zu Ende. */
  nextVerse: number | null;
  onAgain: () => void;
  onContinue: (verse: number) => void;
  onRestart: () => void;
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

/** Zusammenfassung nach dem Üben: Anzahl richtig, Fehlerliste, nächster Schritt. */
export function ResultSummary({ summary, startVerse, nextVerse, onAgain, onContinue, onRestart }: ResultSummaryProps) {
  const t = useTheme();
  const { title, note } = headline(summary);
  const listed = summary.mistakes.slice(0, MAX_LISTED);
  const more = summary.mistakes.length - listed.length;

  return (
    <View style={{ gap: t.space.sm }}>
      <View accessible accessibilityLabel={`${title}. ${note}`}>
        <Text style={[t.type.title3, { color: t.colors.ink }]} maxFontSizeMultiplier={1.5}>
          {title}
        </Text>
        <Text style={[t.type.subhead, { color: t.colors.inkMuted, marginTop: 2 }]} maxFontSizeMultiplier={1.5}>
          {note}
        </Text>
      </View>

      {listed.length > 0 && summary.correct > 0 ? (
        <>
          <Legend />
          <ScrollView style={styles.list} contentContainerStyle={{ gap: 2 }} nestedScrollEnabled>
            {listed.map((m) => (
              <MistakeLine key={`${m.verse}:${m.wordIndex}`} mistake={m} />
            ))}
            {more > 0 ? (
              <Text style={[t.type.footnote, { color: t.colors.inkMuted }]}>
                … und {more} {more === 1 ? 'weiteres Wort' : 'weitere Wörter'} im Text markiert
              </Text>
            ) : null}
          </ScrollView>
        </>
      ) : null}

      <View style={{ gap: t.space.xxs }}>
        {nextVerse === null ? (
          <>
            <Button label="Sure von vorn" icon="retry" onPress={onRestart} />
            <Button label="Nochmal" variant="plain" icon="retry" onPress={onAgain} />
          </>
        ) : nextVerse === startVerse ? (
          <Button label={`Nochmal ab Vers ${startVerse}`} icon="retry" onPress={onAgain} />
        ) : (
          <>
            <Button label={`Weiter ab Vers ${nextVerse}`} icon="forward" onPress={() => onContinue(nextVerse)} />
            <Button label={`Nochmal ab Vers ${startVerse}`} variant="plain" icon="retry" onPress={onAgain} />
          </>
        )}
      </View>
    </View>
  );
}

function MistakeLine({ mistake }: { mistake: Mistake }) {
  const t = useTheme();
  const arabic = { fontFamily: t.quran.fontFamily, fontSize: 21, color: t.colors.ink };
  const label =
    mistake.kind === 'missing'
      ? `Vers ${mistake.verse}: ein Wort ausgelassen`
      : mistake.heard
        ? `Vers ${mistake.verse}: anderes Wort gehört`
        : `Vers ${mistake.verse}: Wort nicht richtig`;
  return (
    <Text style={[t.type.callout, styles.line, { color: t.colors.inkMuted }]} accessibilityLabel={label} maxFontSizeMultiplier={1.3}>
      <Text style={{ color: t.colors.ink, fontWeight: '600' }}>Vers {mistake.verse}: </Text>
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
          <Text style={[arabic, { color: t.colors.wrong }]}>{mistake.expected}</Text>
        </>
      ) : (
        <>
          <Text style={[arabic, { color: t.colors.wrong }]}>{mistake.expected}</Text>
          {' nicht richtig'}
        </>
      )}
    </Text>
  );
}

/** Kleine Legende: Farbe + Linie, damit niemand sich auf Farbe allein verlassen muss. */
export function Legend() {
  const t = useTheme();
  const item = (label: string, color: string, decoration?: 'solid' | 'dotted') => (
    <Text
      style={[
        t.type.footnote,
        {
          color,
          fontWeight: '600',
          textDecorationLine: decoration ? 'underline' : 'none',
          textDecorationStyle: decoration,
          textDecorationColor: color,
        },
      ]}
      maxFontSizeMultiplier={1.4}>
      {label}
    </Text>
  );
  return (
    <View
      style={[styles.legend, { gap: t.space.md }]}
      accessible
      accessibilityLabel="Legende: Grün heißt richtig, rot unterstrichen heißt falsch, gepunktet unterstrichen heißt ausgelassen.">
      {item('richtig', t.colors.correct)}
      {item('falsch', t.colors.wrong, 'solid')}
      {item('ausgelassen', t.colors.missing, 'dotted')}
    </View>
  );
}

interface MemorizeSummaryProps {
  completedVerses: number[];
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
  newlyRevealed,
  startVerse,
  nextVerse,
  onAgain,
  onHint,
  onContinue,
  hintDisabled,
}: MemorizeSummaryProps) {
  const t = useTheme();
  const title =
    completedVerses.length > 0
      ? `${versesText(completedVerses)} – Mashallah!`
      : newlyRevealed > 0
        ? `${newlyRevealed} ${newlyRevealed === 1 ? 'Wort' : 'Wörter'} aufgedeckt`
        : 'Noch kein neues Wort erkannt';
  const note =
    completedVerses.length > 0
      ? 'Als gelernt gespeichert.'
      : 'Was noch verdeckt ist, kommt beim nächsten Versuch. Ein Tipp hilft beim Anfangen.';

  return (
    <View style={{ gap: t.space.sm }}>
      <View accessible accessibilityLabel={`${title}. ${note}`}>
        <Text style={[t.type.title3, { color: t.colors.ink }]} maxFontSizeMultiplier={1.5}>
          {title}
        </Text>
        <Text style={[t.type.subhead, { color: t.colors.inkMuted, marginTop: 2 }]} maxFontSizeMultiplier={1.5}>
          {note}
        </Text>
      </View>
      <View style={{ gap: t.space.xxs }}>
        {nextVerse !== null && nextVerse !== startVerse ? (
          <Button label={`Weiter ab Vers ${nextVerse}`} icon="forward" onPress={() => onContinue(nextVerse)} />
        ) : (
          <Button label="Nochmal" icon="retry" onPress={onAgain} />
        )}
        <View style={styles.buttons}>
          <Button label="Tipp" variant="plain" icon="hint" onPress={onHint} disabled={hintDisabled} style={styles.flex} />
          {nextVerse !== null && nextVerse !== startVerse ? (
            <Button label="Nochmal" variant="plain" icon="retry" onPress={onAgain} style={styles.flex} />
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    maxHeight: 170,
  },
  line: {
    lineHeight: 38,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  buttons: {
    flexDirection: 'row',
  },
  flex: { flex: 1 },
});

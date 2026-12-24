import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { wordAudioKey } from '@/audio/verseHighlight';
import { headline, RESULT_CAVEAT, unheardText, type ResultSummaryData } from '@/state/recitationSession';
import { useTheme } from '@/theme';
import type { TimeSpan, WordStatus } from '@/types';
import { Button } from './Button';
import { MistakeLine, MoreLines, type MarkedPlace } from './MistakeLine';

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
  /** Richtiges Wort anhören. Fehlt = ohne diesen Knopf. */
  onPlayWord?: (verse: number, wordIndex: number) => void;
  /** "vers:wortIndex" des gerade klingenden Wortes (useWordAudio().playingKey) */
  soundingKey?: string | null;
  /** Eigene Stelle anhören; `key` wie bei `soundingKey`. Fehlt = Aufnahme nicht da. */
  onPlayOwn?: (clip: TimeSpan, key: string) => void;
  onStopOwn?: () => void;
  /** Stelle der eigenen Aufnahme, die gerade klingt (useOwnAudio().playingKey) */
  ownKey?: string | null;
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
  onPlayOwn,
  onStopOwn,
  ownKey,
}: ResultSummaryProps) {
  const t = useTheme();
  const { title, note } = headline(summary);
  const { mistakes, unsure, unheard } = summary;
  const showList = mistakes.length > 0 && summary.correct > 0;
  const canCompare = onPlayOwn !== undefined && [...mistakes, ...unsure].some((m) => m.clip);
  const line = (place: MarkedPlace) => {
    const { clip } = place;
    const key = wordAudioKey(place.verse, place.wordIndex);
    const ownPlaying = ownKey === key;
    return (
      <MistakeLine
        key={key}
        place={place}
        onOwn={onPlayOwn && clip ? () => (ownPlaying ? onStopOwn?.() : onPlayOwn(clip, key)) : undefined}
        ownPlaying={ownPlaying}
        onCorrect={onPlayWord && place.kind !== 'verse' ? () => onPlayWord(place.verse, place.wordIndex) : undefined}
        correctPlaying={soundingKey === key}
      />
    );
  };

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
        <MoreLines items={mistakes} limit={MAX_LISTED}>
          {line}
        </MoreLines>
      ) : null}
      {unsure.length > 0 ? (
        <View style={{ gap: t.space.xxs }}>
          <Text style={[t.type.subhead, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.5}>
            Nicht sicher erkannt, zählt nicht als Fehler:
          </Text>
          <MoreLines items={unsure} limit={MAX_UNSURE}>
            {(w) => line({ ...w, kind: 'unsure' })}
          </MoreLines>
        </View>
      ) : null}
      {unheard > 0 ? (
        <Text style={[t.type.subhead, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.5}>
          {unheardText(unheard)}
        </Text>
      ) : null}
      {showList ? <Legend vowel={summary.mistakes.some((m) => m.kind === 'vowel')} unsure={unsure.length > 0} /> : null}
      {(showList || unsure.length > 0) && (canCompare || onPlayWord) ? (
        <Text style={[t.type.footnote, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.4}>
          {canCompare ? '„Du“ spielt deine Aufnahme an dieser Stelle, „Richtig“ die richtige Aussprache.' : '„Richtig“ spielt die richtige Aussprache.'}
        </Text>
      ) : null}
    </SummarySheet>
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
      accessibilityLabel="Legende: Grün heißt richtig, rot unterstrichen heißt falsch, blau gestrichelt heißt Aussprache prüfen, gepunktet unterstrichen heißt ausgelassen, grau gestrichelt heißt nicht sicher erkannt.">
      {item('richtig', t.colors.correct)}
      {item('falsch', t.colors.wrong, 'solid')}
      {vowel ? item('Aussprache prüfen', t.colors.vowel, 'dashed') : null}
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

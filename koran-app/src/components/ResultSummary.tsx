import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { wordAudioKey } from '@/audio/verseHighlight';
import { headline, RESULT_CAVEAT, unheardText, type ResultSummaryData } from '@/state/recitationSession';
import { useTheme } from '@/theme';
import type { TimeSpan, WordStatus } from '@/types';
import { Button } from './Button';
import { WordDot } from './WordDot';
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
  /** Erst nur das Ergebnis, damit die Seite mit den Punkten zu sehen bleibt */
  const [open, setOpen] = useState(false);
  const places = (summary.correct > 0 ? mistakes.length : 0) + unsure.length;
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

  if (!open) {
    return (
      <View style={{ gap: t.space.xs }}>
        <View style={styles.short}>
          <View style={styles.flex}>
            <Text style={[t.type.title3, { color: t.colors.ink }]} maxFontSizeMultiplier={1.3} numberOfLines={2}>
              {title}
            </Text>
            <Text style={[t.type.footnote, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.2}>
              {unheard > 0 ? unheardText(unheard) : 'Kann sich irren, Tadschwid wird nicht geprüft.'}
            </Text>
          </View>
          {places > 0 ? (
            <Button
              label={places === 1 ? '1 Stelle' : `${places} Stellen`}
              variant="secondary"
              icon="chevronRight"
              onPress={() => setOpen(true)}
              style={styles.places}
              accessibilityHint="Zeigt, was falsch war, und spielt es ab"
            />
          ) : null}
        </View>
        <View style={{ gap: t.space.xxs }}>{buttons}</View>
      </View>
    );
  }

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

      {statuses && statuses.length > 0 && summary.correct > 0 ? <WordDots statuses={statuses} /> : null}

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
      {showList ? <Legend statuses={statuses ?? []} /> : null}
      {(showList || unsure.length > 0) && (canCompare || onPlayWord) ? (
        <Text style={[t.type.footnote, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.4}>
          {canCompare ? '„Du“ spielt deine Aufnahme an dieser Stelle, „Richtig“ die richtige Aussprache.' : '„Richtig“ spielt die richtige Aussprache.'}
        </Text>
      ) : null}
    </SummarySheet>
  );
}

/** Ein Punkt je rezitiertem Wort, in Leserichtung (von rechts): zeigt auf einen Blick, wo es gehakt hat. */
export function WordDots({ statuses }: { statuses: readonly WordStatus[] }) {
  const shown = statuses.filter((s) => s !== 'pending');
  if (shown.length === 0) return null;
  return (
    <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shown.map((s, i) => (
        <WordDot key={i} kind={s} size={11} />
      ))}
    </View>
  );
}

/** Was die Punkte bedeuten; nur die, die gerade vorkommen. */
export function Legend({ statuses }: { statuses: readonly WordStatus[] }) {
  const t = useTheme();
  const items = ([['correct', 'richtig'], ['wrong', 'falsch'], ['vowel', 'Aussprache prüfen'], ['missing', 'ausgelassen'], ['unsure', 'nicht sicher']] as const).filter(
    ([kind]) => statuses.includes(kind),
  );
  return (
    <View style={styles.legend} accessible accessibilityLabel={`Legende: ${items.map(([, label]) => label).join(', ')}`}>
      {items.map(([kind, label]) => (
        <View key={kind} style={styles.legendItem}>
          <WordDot kind={kind} size={11} />
          <Text style={[t.type.footnote, { color: t.colors.ink }]} maxFontSizeMultiplier={1.4}>
            {label}
          </Text>
        </View>
      ))}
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
      ? `${versesText(learned)}, Mashallah!`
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
        {hintDisabled ? null : <Button label="Tipp" variant="plain" icon="hint" onPress={onHint} style={styles.flex} />}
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
  dots: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    columnGap: 4,
    rowGap: 7,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 16,
    rowGap: 6,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  buttons: {
    flexDirection: 'row',
    gap: 20,
  },
  flex: { flex: 1 },
  places: {
    alignSelf: 'center',
    flexGrow: 0,
  },
  short: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});

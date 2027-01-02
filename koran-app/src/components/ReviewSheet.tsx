import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { wordAudioKey } from '@/audio/verseHighlight';
import type { Mistake } from '@/state/recitationSession';
import { useTheme } from '@/theme';
import type { TimeSpan } from '@/types';

import { MistakeLine, MoreLines } from './MistakeLine';

const MAX_LISTED = 8;
/** Höchstens so viel vom Bildschirm; darüber bleiben die markierten Verse sichtbar. */
const MAX_SCREEN_SHARE = 0.44;

interface ReviewSheetProps {
  mistakes: readonly Mistake[];
  /** Die genaue Auswertung läuft noch, die Liste kann sich ändern. */
  checking?: boolean;
  onClose: () => void;
  /** Richtiges Wort anhören */
  onPlayWord: (verse: number, wordIndex: number) => void;
  /** "vers:wortIndex" des gerade klingenden Wortes (useWordAudio().playingKey) */
  soundingKey: string | null;
  /** Eigene Stelle anhören; fehlt = Aufnahme nicht da. */
  onPlayOwn?: (clip: TimeSpan, key: string) => void;
  onStopOwn: () => void;
  /** Stelle der eigenen Aufnahme, die gerade klingt (useOwnAudio().playingKey) */
  ownKey: string | null;
}

/** Nach dem Rezitieren: nur die Fehler, zum Nachhören. Keine Zählung, kein nächster Schritt, ein Tipp und es ist weg. */
export function ReviewSheet({ mistakes, checking = false, onClose, onPlayWord, soundingKey, onPlayOwn, onStopOwn, ownKey }: ReviewSheetProps) {
  const t = useTheme();
  const c = t.colors;
  const { height } = useWindowDimensions();
  return (
    <View style={{ maxHeight: height * MAX_SCREEN_SHARE }}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text style={[t.type.headline, { color: c.ink }]} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
            War das wirklich falsch?
          </Text>
          <Text style={[t.type.footnote, { color: c.inkMuted }]} maxFontSizeMultiplier={1.2}>
            {checking ? 'Wird noch genau geprüft, gleich kannst du dich anhören.' : 'Hör dich an und vergleiche. Die App kann sich irren.'}
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Fertig"
          style={({ pressed }) => [styles.done, { backgroundColor: c.accent, borderRadius: t.radius.md, opacity: pressed ? 0.75 : 1 }]}>
          <Text style={[t.type.headline, { color: c.onAccent }]} maxFontSizeMultiplier={1.2}>
            Fertig
          </Text>
        </Pressable>
      </View>
      <ScrollView style={styles.scroll}>
        <MoreLines items={mistakes} limit={MAX_LISTED}>
          {(place) => {
            const { clip } = place;
            const key = wordAudioKey(place.verse, place.wordIndex);
            const ownPlaying = ownKey === key;
            return (
              <MistakeLine
                key={key}
                place={place}
                onOwn={onPlayOwn && clip ? () => (ownPlaying ? onStopOwn() : onPlayOwn(clip, key)) : undefined}
                ownPlaying={ownPlaying}
                onCorrect={place.kind !== 'verse' ? () => onPlayWord(place.verse, place.wordIndex) : undefined}
                correctPlaying={soundingKey === key}
              />
            );
          }}
        </MoreLines>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 8,
  },
  done: {
    minHeight: 46,
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
});

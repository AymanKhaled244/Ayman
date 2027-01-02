import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioIcon } from '@/components/audio/AudioIcon';
import type { Mistake } from '@/state/recitationSession';
import { useTheme } from '@/theme';

import { Icon } from './Icon';
import { WordDot } from './WordDot';

/** Eine markierte Stelle: ein Fehler oder ein nicht sicher erkanntes Wort. */
export type MarkedPlace = Omit<Mistake, 'kind'> & { kind: Mistake['kind'] | 'unsure' };

interface MistakeLineProps {
  place: MarkedPlace;
  /** Eigene Stelle anhören; fehlt = keine Aufnahme da. */
  onOwn?: () => void;
  /** Steht unter dem Knopf, z. B. „Du“ oder die Zeit in der Aufnahme. */
  ownLabel?: string;
  ownPlaying?: boolean;
  /** Richtige Aussprache anhören; fehlt bei ganzen Versen. */
  onCorrect?: () => void;
  correctPlaying?: boolean;
}

function describe({ kind, verse, expected, heard, slip }: MarkedPlace): string {
  switch (kind) {
    case 'verse':
      return `Vers ${verse} ausgelassen`;
    case 'vowel':
      return `Vers ${verse}: Aussprache prüfen bei ${expected}`;
    case 'missing':
      return `Vers ${verse}: ${expected} ausgelassen`;
    case 'stuck':
      return `Vers ${verse}: bei ${expected} zweimal hängen geblieben`;
    case 'unsure':
      return `Vers ${verse}: ${expected} nicht sicher erkannt`;
    case 'wrong':
      if (slip) return `Vers ${verse}: ${expected} zuerst falsch`;
      return heard ? `Vers ${verse}: statt ${expected} wurde ${heard} gehört` : `Vers ${verse}: ${expected} nicht richtig`;
  }
}

/** Zeile der Fehlerliste: was war, daneben die eigene Stelle und die richtige Aussprache zum Vergleichen. */
export function MistakeLine({ place, onOwn, ownLabel = 'Du', ownPlaying = false, onCorrect, correctPlaying = false }: MistakeLineProps) {
  const t = useTheme();
  const { kind, verse, expected, heard } = place;
  const label = describe(place);
  const color = { wrong: t.colors.wrong, stuck: t.colors.wrong, vowel: t.colors.vowel, missing: t.colors.missing, verse: t.colors.missing, unsure: t.colors.inkMuted }[kind];
  const what = { wrong: place.slip ? 'zuerst falsch' : 'falsch', stuck: 'zweimal hängen geblieben', vowel: 'Aussprache prüfen', missing: 'ausgelassen', verse: 'ausgelassen', unsure: 'nicht sicher' }[kind];
  const arabic = { fontFamily: t.quran.fontFamily, fontSize: 26 };
  const word = <Text style={[arabic, { color: kind === 'unsure' ? t.colors.ink : color }]}>{expected}</Text>;

  return (
    <View
      style={[styles.row, { borderTopColor: t.colors.hairline }]}>
      <View style={styles.text} accessible accessibilityLabel={label}>
        <View style={styles.what}>
          <WordDot kind={kind} />
          <Text style={[t.type.subhead, { color: t.colors.ink }]} maxFontSizeMultiplier={1.3}>
            <Text style={{ fontFamily: t.fonts.bold }}>Vers {verse}</Text> {what}
          </Text>
        </View>
        {kind === 'verse' ? null : (
          <Text style={[t.type.callout, styles.words, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.3}>
            {(kind === 'wrong' || kind === 'vowel') && heard ? (
              <>
                {'Gehört: '}
                <Text style={[arabic, { color: t.colors.ink }]}>{heard}</Text>
                {' statt '}
                {word}
              </>
            ) : (
              word
            )}
          </Text>
        )}
      </View>
      {onOwn ? (
        <ListenButton label={ownLabel} spoken={`${ownPlaying ? 'Stopp' : 'Deine Stelle anhören'}. ${label}`} active={ownPlaying} onPress={onOwn}>
          {(tint) => (ownPlaying ? <Icon name="stop" size={26} color={tint} /> : <AudioIcon name="play" size={26} color={tint} />)}
        </ListenButton>
      ) : null}
      {onCorrect ? (
        <ListenButton label="Richtig" spoken={`Richtige Aussprache anhören. ${label}`} active={correctPlaying} onPress={onCorrect}>
          {(tint) => <AudioIcon name="speaker" size={24} color={tint} />}
        </ListenButton>
      ) : null}
    </View>
  );
}

interface ListenButtonProps {
  label: string;
  /** Vorgelesener Text */
  spoken: string;
  active: boolean;
  onPress: () => void;
  children: (tint: string) => ReactNode;
}

function ListenButton({ label, spoken, active, onPress, children }: ListenButtonProps) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.button, { opacity: pressed ? 0.7 : 1 }]}>
      {children(active ? t.colors.wrong : t.colors.ink)}
      <Text style={[t.type.footnote, { color: active ? t.colors.wrong : t.colors.ink, fontFamily: t.fonts.bold }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Zeigt erst `limit` Zeilen, der Rest kommt auf Wunsch: So ist jede markierte Stelle erreichbar. */
export function MoreLines<T>({ items, limit, children }: { items: readonly T[]; limit: number; children: (item: T) => ReactNode }) {
  const t = useTheme();
  const [all, setAll] = useState(false);
  // Eine einzelne versteckte Zeile bräuchte so viel Platz wie der Knopf.
  const shown = all || items.length <= limit + 1 ? items : items.slice(0, limit);
  return (
    <View>
      {shown.map(children)}
      {shown.length < items.length ? (
        <Pressable onPress={() => setAll(true)} accessibilityRole="button" style={styles.more}>
          <Text style={[t.type.headline, { color: t.colors.accent }]} maxFontSizeMultiplier={1.4}>
            Alle {items.length} Stellen zeigen
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    gap: 4,
    borderTopWidth: 1,
  },
  text: {
    flex: 1,
    paddingVertical: 8,
  },
  words: {
    lineHeight: 52,
    textAlign: 'left',
    overflow: 'visible',
  },
  button: {
    minWidth: 58,
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  what: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  more: {
    minHeight: 48,
    justifyContent: 'center',
  },
});

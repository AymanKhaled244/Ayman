import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioIcon } from '@/components/audio/AudioIcon';
import type { Mistake } from '@/state/recitationSession';
import { useTheme } from '@/theme';

import { Icon } from './Icon';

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

function describe({ kind, verse, expected, heard }: MarkedPlace): string {
  switch (kind) {
    case 'verse':
      return `Vers ${verse} ausgelassen`;
    case 'vowel':
      return `Vers ${verse}: Aussprache prüfen bei ${expected}`;
    case 'missing':
      return `Vers ${verse}: ${expected} ausgelassen`;
    case 'unsure':
      return `Vers ${verse}: ${expected} nicht sicher erkannt`;
    case 'wrong':
      return heard ? `Vers ${verse}: statt ${expected} wurde ${heard} gehört` : `Vers ${verse}: ${expected} nicht richtig`;
  }
}

/** Zeile der Fehlerliste: was war, daneben die eigene Stelle und die richtige Aussprache zum Vergleichen. */
export function MistakeLine({ place, onOwn, ownLabel = 'Du', ownPlaying = false, onCorrect, correctPlaying = false }: MistakeLineProps) {
  const t = useTheme();
  const { kind, verse, expected, heard } = place;
  const label = describe(place);
  const active = ownPlaying || correctPlaying;
  const color = { wrong: t.colors.wrong, vowel: t.colors.vowel, missing: t.colors.missing, verse: t.colors.missing, unsure: t.colors.inkMuted }[kind];
  const what = { wrong: 'falsch', vowel: 'Aussprache prüfen', missing: 'ausgelassen', verse: 'ausgelassen', unsure: 'nicht sicher' }[kind];
  const arabic = { fontFamily: t.quran.fontFamily, fontSize: 21 };
  const word = <Text style={[arabic, { color: kind === 'unsure' ? t.colors.ink : color }]}>{expected}</Text>;

  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: active ? t.colors.accentSoft : 'transparent',
          borderRadius: t.radius.md,
          paddingHorizontal: t.space.xs,
          gap: t.space.xs,
        },
      ]}>
      <View style={styles.text} accessible accessibilityLabel={label}>
        <Text style={[t.type.subhead, { color, fontFamily: t.fonts.semibold }]} maxFontSizeMultiplier={1.3}>
          <Text style={{ color: t.colors.ink }}>Vers {verse}</Text> · {what}
        </Text>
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
        <ListenButton label={ownLabel} spoken={`${ownPlaying ? 'Stopp' : 'Deine Stelle anhören'}. ${label}`} active={ownPlaying} onSoft={active} onPress={onOwn}>
          {(tint) => (ownPlaying ? <Icon name="stop" size={18} color={tint} /> : <AudioIcon name="play" size={18} color={tint} />)}
        </ListenButton>
      ) : null}
      {onCorrect ? (
        <ListenButton label="Richtig" spoken={`Richtige Aussprache anhören. ${label}`} active={correctPlaying} onSoft={active} onPress={onCorrect}>
          {(tint) => <AudioIcon name="speaker" size={16} color={tint} />}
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
  /** Die Zeile ist gerade hervorgehoben: Der Kreis braucht eine andere Fläche. */
  onSoft: boolean;
  onPress: () => void;
  children: (tint: string) => ReactNode;
}

function ListenButton({ label, spoken, active, onSoft, onPress, children }: ListenButtonProps) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.button, { opacity: pressed ? 0.7 : 1 }]}>
      <View style={[styles.circle, { backgroundColor: active ? t.colors.accent : onSoft ? t.colors.surface : t.colors.accentSoft }]}>
        {children(active ? t.colors.onAccent : t.colors.accent)}
      </View>
      <Text style={[t.type.footnote, { color: t.colors.inkMuted }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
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
    <View style={{ gap: 2 }}>
      {shown.map(children)}
      {shown.length < items.length ? (
        <Pressable onPress={() => setAll(true)} accessibilityRole="button" style={[styles.more, { paddingHorizontal: t.space.xs }]}>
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
    minHeight: 56,
  },
  text: {
    flex: 1,
    paddingVertical: 4,
  },
  words: {
    lineHeight: 38,
    textAlign: 'left',
    overflow: 'visible',
  },
  button: {
    minWidth: 48,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  circle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  more: {
    minHeight: 48,
    justifyContent: 'center',
  },
});

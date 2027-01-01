import { Pressable, StyleSheet, Text, View } from 'react-native';

import { reciterLabel, type Reciter } from '@/audio';
import { useTheme } from '@/theme';

import { AudioIcon } from './AudioIcon';

interface ReciterListProps {
  reciters: readonly Reciter[];
  label: string;
  value: string;
  onChange: (reciterId: string) => void;
}

/** Rezitatoren zur Auswahl, die Wahl mit Häkchen. */
export function ReciterList({ reciters, label, value, onChange }: ReciterListProps) {
  const t = useTheme();
  const c = t.colors;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}>
      {reciters.map((r, i) => {
        const selected = r.id === value;
        return (
          <Pressable
            key={r.id}
            onPress={() => onChange(r.id)}
            accessibilityRole="radio"
            accessibilityLabel={reciterLabel(r)}
            accessibilityHint={r.hint}
            accessibilityState={{ selected, checked: selected }}
            style={({ pressed }) => [
              styles.row,
              {
                paddingVertical: t.space.sm,
                borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
                borderTopColor: c.hairline,
                opacity: pressed ? 0.7 : 1,
              },
            ]}>
            <View style={styles.texts}>
              <Text style={[t.type.headline, { color: c.ink }]} maxFontSizeMultiplier={1.6}>
                {r.name}
              </Text>
              {r.style ? (
                <Text style={[t.type.subhead, { color: c.inkMuted, marginTop: 1 }]} maxFontSizeMultiplier={1.6}>
                  {r.hint ? `${r.style}. ${r.hint}` : r.style}
                </Text>
              ) : null}
            </View>
            <View
              style={[
                styles.check,
                selected
                  ? { backgroundColor: c.accent }
                  : { borderWidth: 1.5, borderColor: c.hairline },
              ]}>
              {selected ? <AudioIcon name="check" size={16} color={c.onAccent} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    gap: 12,
  },
  texts: {
    flex: 1,
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

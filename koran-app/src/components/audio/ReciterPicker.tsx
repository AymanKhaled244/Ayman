import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RECITERS } from '@/audio';
import { useTheme } from '@/theme';

import { AudioIcon } from './AudioIcon';

interface ReciterPickerProps {
  value: string;
  onChange: (reciterId: string) => void;
}

/** Auswahl des Scheichs für die Einstellungen – eine ruhige Liste mit Häkchen. */
export function ReciterPicker({ value, onChange }: ReciterPickerProps) {
  const t = useTheme();
  const c = t.colors;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Rezitator">
      {RECITERS.map((r, i) => {
        const selected = r.id === value;
        return (
          <Pressable
            key={r.id}
            onPress={() => {
              if (!selected) onChange(r.id);
            }}
            accessibilityRole="radio"
            accessibilityLabel={`${r.name}, ${r.style}`}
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
              <Text style={[t.type.body, { color: c.ink }]} maxFontSizeMultiplier={1.6}>
                {r.name}
              </Text>
              <Text style={[t.type.footnote, { color: c.inkMuted }]} maxFontSizeMultiplier={1.6}>
                {r.style}
                {r.hint ? ` – ${r.hint}` : ''}
              </Text>
            </View>
            <View style={styles.check}>{selected ? <AudioIcon name="check" size={20} color={c.accent} /> : null}</View>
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
    width: 24,
    alignItems: 'center',
  },
});

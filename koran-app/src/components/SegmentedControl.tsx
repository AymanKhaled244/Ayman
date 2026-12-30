import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  accessibilityHint?: string;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  /** Liegt auf der Farbfläche im Kopf. */
  onBand?: boolean;
}

/** Umschalter mit großen Feldern (48 pt); das gewählte ist eine volle Fläche. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled,
  accessibilityLabel,
  style,
  onBand,
}: SegmentedControlProps<T>) {
  const t = useTheme();
  const ink = onBand ? t.colors.onBand : t.colors.ink;
  const paper = onBand ? t.colors.band : t.colors.bg;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.track,
        {
          borderColor: ink,
          borderRadius: t.radius.md,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => {
              if (!selected) onChange(opt.value);
            }}
            disabled={disabled}
            accessibilityRole="tab"
            accessibilityLabel={opt.label}
            accessibilityHint={opt.accessibilityHint}
            accessibilityState={{ selected, disabled: !!disabled }}
            style={({ pressed }) => [
              styles.segment,
              { borderRadius: t.radius.sm, backgroundColor: selected ? ink : 'transparent', opacity: pressed && !selected ? 0.6 : 1 },
            ]}>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={[
                t.type.headline,
                { color: selected ? paper : ink },
              ]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderWidth: 2,
  },
  segment: {
    flexGrow: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
});

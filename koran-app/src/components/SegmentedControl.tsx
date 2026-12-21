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
}

/** Umschalter mit großen Feldern (48 pt), angelehnt an das iOS-Segment-Control. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled,
  accessibilityLabel,
  style,
}: SegmentedControlProps<T>) {
  const t = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.track,
        { backgroundColor: t.colors.sunken, borderRadius: t.radius.md, opacity: disabled ? 0.5 : 1 },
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
              { borderRadius: t.radius.md - 3 },
              selected && {
                backgroundColor: t.scheme === 'dark' ? t.colors.hairline : t.colors.surface,
                shadowColor: t.colors.shadow,
                shadowOpacity: t.scheme === 'dark' ? 0.5 : 0.12,
                shadowRadius: 4,
                shadowOffset: { width: 0, height: 1 },
                elevation: 1,
              },
              pressed && !selected && { opacity: 0.6 },
            ]}>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.4}
              style={[
                t.type.headline,
                { color: selected ? t.colors.ink : t.colors.inkMuted, fontWeight: selected ? '600' : '500' },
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
    padding: 3,
    gap: 3,
  },
  segment: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
});

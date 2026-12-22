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
  /** Liegt über dem Morgenhimmel → halbtransparente Schiene mit Haarlinie. */
  onSky?: boolean;
}

/** Umschalter in Pillenform mit großen Feldern (48 pt); das gewählte Feld ist Smaragd gefüllt. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled,
  accessibilityLabel,
  style,
  onSky,
}: SegmentedControlProps<T>) {
  const t = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.track,
        {
          backgroundColor: onSky ? t.colors.glass : t.colors.sunken,
          borderColor: onSky ? t.colors.hairline : 'transparent',
          borderRadius: t.radius.pill,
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
              { borderRadius: t.radius.pill },
              selected && { backgroundColor: t.colors.accent },
              pressed && !selected && { backgroundColor: t.colors.sunken },
            ]}>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={[
                t.type.headline,
                { color: selected ? t.colors.onAccent : t.colors.inkMuted },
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
    padding: 4,
    gap: 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segment: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
});

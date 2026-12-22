import { SymbolView } from 'expo-symbols';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';

/**
 * Icons für die Audio-Teile (SF Symbols auf iOS, Material Symbols sonst).
 * Eigene kleine Liste, damit `src/components/Icon.tsx` unverändert bleibt.
 */
const AUDIO_ICONS = {
  play: { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' },
  pause: { ios: 'pause.fill', android: 'pause', web: 'pause' },
  repeat: { ios: 'repeat.1', android: 'repeat_one', web: 'repeat_one' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  speaker: { ios: 'speaker.wave.2.fill', android: 'volume_up', web: 'volume_up' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  headphones: { ios: 'headphones', android: 'headphones', web: 'headphones' },
} as const;

export type AudioIconName = keyof typeof AUDIO_ICONS;

interface AudioIconProps {
  name: AudioIconName;
  size?: number;
  color: ColorValue;
  style?: StyleProp<ViewStyle>;
}

export function AudioIcon({ name, size = 22, color, style }: AudioIconProps) {
  return (
    <SymbolView
      name={AUDIO_ICONS[name]}
      size={size}
      tintColor={color}
      weight="medium"
      style={[{ width: size, height: size }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

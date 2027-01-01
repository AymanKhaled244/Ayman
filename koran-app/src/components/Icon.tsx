import { SymbolView } from 'expo-symbols';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';

/**
 * Einheitliche Icons: SF Symbols auf iOS, Material Symbols auf Android/Web.
 * Nur die Icons, die die App wirklich braucht – an einer Stelle gepflegt.
 */
const ICONS = {
  settings: { ios: 'gearshape', android: 'settings', web: 'settings' },
  mic: { ios: 'mic.fill', android: 'mic', web: 'mic' },
  stop: { ios: 'stop.fill', android: 'stop', web: 'stop' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  checkCircle: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  info: { ios: 'info.circle', android: 'info', web: 'info' },
  clear: { ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' },
  hint: { ios: 'lightbulb', android: 'lightbulb', web: 'lightbulb' },
  download: { ios: 'arrow.down.circle', android: 'download', web: 'download' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  retry: { ios: 'arrow.counterclockwise', android: 'refresh', web: 'refresh' },
  forward: { ios: 'arrow.forward', android: 'arrow_forward', web: 'arrow_forward' },
  privacy: { ios: 'lock.shield', android: 'shield', web: 'shield' },
  book: { ios: 'book', android: 'menu_book', web: 'menu_book' },
  warning: { ios: 'exclamationmark.triangle', android: 'warning', web: 'warning' },
  eye: { ios: 'eye', android: 'visibility', web: 'visibility' },
  eyeOff: { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' },
  chevronLeft: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  chevronDown: { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' },
  chevronUp: { ios: 'chevron.up', android: 'keyboard_arrow_up', web: 'keyboard_arrow_up' },
  person: { ios: 'person.wave.2', android: 'record_voice_over', web: 'record_voice_over' },
  ear: { ios: 'ear', android: 'hearing', web: 'hearing' },
} as const;

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  size?: number;
  color: ColorValue;
  style?: StyleProp<ViewStyle>;
}

export function Icon({ name, size = 22, color, style }: IconProps) {
  return (
    <SymbolView
      name={ICONS[name]}
      size={size}
      tintColor={color}
      weight="medium"
      style={[{ width: size, height: size }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

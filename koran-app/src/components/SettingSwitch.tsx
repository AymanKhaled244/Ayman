import { StyleSheet, Switch, Text, View } from 'react-native';

import { useTheme } from '@/theme';

interface SettingSwitchProps {
  label: string;
  detail?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

/** Eine Zeile mit Beschriftung und Schalter (ganze Zeile ist für VoiceOver ein Schalter). */
export function SettingSwitch({ label, detail, value, onChange }: SettingSwitchProps) {
  const t = useTheme();
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={detail}
      accessibilityState={{ checked: value }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => onChange(!value)}>
      <View style={styles.text}>
        <Text style={[t.type.headline, { color: t.colors.ink }]} maxFontSizeMultiplier={1.5}>
          {label}
        </Text>
        {detail ? (
          <Text style={[t.type.subhead, { color: t.colors.inkMuted, marginTop: 2 }]} maxFontSizeMultiplier={1.5}>
            {detail}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: t.colors.accent, false: t.colors.sunken }}
        ios_backgroundColor={t.colors.sunken}
        importantForAccessibility="no-hide-descendants"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
  },
  text: {
    flex: 1,
  },
});

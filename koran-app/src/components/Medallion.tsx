import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

interface MedallionProps {
  /** Zahl in der Mitte; ohne Zahl erscheint eine kleine Raute. */
  number?: number;
  size?: number;
  /** Grün statt Gold, z. B. wenn die Sure ganz gelernt ist. */
  complete?: boolean;
}

/**
 * Achtzackiger Stern aus zwei überlagerten Quadraten (Rub-el-Hizb-Motiv),
 * in feiner Goldlinie – das wiederkehrende Ornament der App.
 */
export function Medallion({ number, size = 44, complete }: MedallionProps) {
  const t = useTheme();
  const side = Math.round(size * 0.72);
  const color = complete ? t.colors.accent : t.colors.gold;
  const square = {
    width: side,
    height: side,
    borderColor: color,
    borderWidth: size >= 60 ? 1.5 : 1.25,
    borderRadius: size * 0.04,
  };
  const digits = number === undefined ? 0 : String(number).length;
  const fontSize = Math.round(size * (digits >= 3 ? 0.3 : 0.34));

  return (
    <View
      style={[styles.box, { width: size, height: size }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View style={[styles.square, square]} />
      <View style={[styles.square, square, { transform: [{ rotate: '45deg' }] }]} />
      {number === undefined ? (
        <View
          style={{
            width: size * 0.16,
            height: size * 0.16,
            backgroundColor: color,
            transform: [{ rotate: '45deg' }],
          }}
        />
      ) : (
        <Text
          allowFontScaling={false}
          style={{
            fontSize,
            fontWeight: '600',
            color: t.colors.ink,
            fontVariant: ['tabular-nums'],
            letterSpacing: digits >= 3 ? -0.4 : 0,
          }}>
          {number}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  square: {
    position: 'absolute',
  },
});

/** Feine Goldlinie mit kleiner Raute in der Mitte – Trenner im Sure-Kopf. */
export function OrnamentRule({ width = 200 }: { width?: number }) {
  const t = useTheme();
  return (
    <View
      style={[ruleStyles.row, { width }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View style={[ruleStyles.line, { backgroundColor: t.colors.gold }]} />
      <View style={[ruleStyles.diamond, { borderColor: t.colors.gold }]} />
      <View style={[ruleStyles.line, { backgroundColor: t.colors.gold }]} />
    </View>
  );
}

const ruleStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 8,
  },
  line: {
    flex: 1,
    height: StyleSheet.hairlineWidth * 2,
    opacity: 0.7,
  },
  diamond: {
    width: 7,
    height: 7,
    borderWidth: 1.25,
    transform: [{ rotate: '45deg' }],
  },
});

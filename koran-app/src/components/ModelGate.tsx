import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { MODELS, totalBytes } from '@/speech';
import { bytesToMegabytes } from '@/state/format';
import { useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';

/** Größe des Downloads; `bytes`, wenn nur noch ein Teil fehlt. */
export function modelSizeText(bytes = totalBytes(MODELS)): string {
  const mb = bytesToMegabytes(bytes);
  return mb ? `ca. ${mb} MB` : '';
}

interface GateMessageProps {
  icon: IconName;
  title: string;
  text: string;
  tone?: 'plain' | 'warning';
  children?: ReactNode;
}

/** Hinweis im unteren Bereich: Icon, Titel, ein Satz, ggf. Knopf. */
export function GateMessage({ icon, title, text, tone = 'plain', children }: GateMessageProps) {
  const t = useTheme();
  return (
    <View style={{ gap: t.space.sm }}>
      <View style={[styles.head, { gap: t.space.sm }]} accessible accessibilityLabel={`${title}. ${text}`}>
        <Icon name={icon} size={26} color={tone === 'warning' ? t.colors.missing : t.colors.accent} />
        <View style={styles.flex}>
          <Text style={[t.type.title3, { color: t.colors.ink }]} maxFontSizeMultiplier={1.5}>
            {title}
          </Text>
          <Text style={[t.type.subhead, { color: t.colors.inkMuted, marginTop: 2 }]} maxFontSizeMultiplier={1.5}>
            {text}
          </Text>
        </View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  flex: { flex: 1 },
});

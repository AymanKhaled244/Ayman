import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { MODELS, isSpeechSupported, totalBytes, unsupportedReason, useModelState } from '@/speech';
import { bytesToMegabytes, formatPercent } from '@/state/format';
import { useTheme } from '@/theme';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { ProgressBar } from './ProgressBar';

interface ModelGateProps {
  /** Wird nur gezeigt, wenn das Modell bereit ist. */
  children: (modelPath: string) => ReactNode;
  /** Ersatz, wenn Spracherkennung auf diesem Gerät nicht geht (z. B. Expo Go, Web). */
  unsupportedFallback?: ReactNode;
  /** Optionaler Weg ohne Spracherkennung, solange das Modell noch fehlt. */
  onUseWithoutSpeech?: () => void;
}

/** Größe des Downloads; `bytes`, wenn nur noch ein Teil fehlt. */
export function modelSizeText(bytes = totalBytes(MODELS)): string {
  const mb = bytesToMegabytes(bytes);
  return mb ? `ca. ${mb} MB` : '';
}

/**
 * Zeigt das Rezitieren erst, wenn die Spracherkennung bereit ist –
 * sonst einen freundlichen Hinweis mit dem nächsten Schritt.
 */
export function ModelGate({ children, unsupportedFallback, onUseWithoutSpeech }: ModelGateProps) {
  const supported = isSpeechSupported();
  const { state, startDownload } = useModelState();
  const router = useRouter();
  const t = useTheme();

  if (!supported || state.kind === 'unsupported') {
    if (unsupportedFallback) return <>{unsupportedFallback}</>;
    const reason = state.kind === 'unsupported' && state.reason ? state.reason : unsupportedReason();
    return <GateMessage icon="info" title="Rezitieren geht hier noch nicht" text={reason} />;
  }

  switch (state.kind) {
    case 'ready':
      return <>{children(state.path)}</>;
    case 'missing': {
      const size = modelSizeText(state.bytes);
      return (
        <GateMessage
          icon="download"
          title={state.bytes ? 'Spracherkennung vervollständigen' : 'Einmalig Spracherkennung laden'}
          text={`${size ? `${state.bytes ? 'Es fehlen noch ' : ''}${size}, ` : ''}danach ohne Internet. Deine Aufnahmen bleiben auf dem Handy.`}>
          <Button
            label="Jetzt laden"
            icon="download"
            onPress={() => router.push('/setup')}
            accessibilityHint="Öffnet die Seite zum Laden der Spracherkennung"
          />
          {onUseWithoutSpeech ? (
            <Button label="Erst mal ohne – selbst prüfen" variant="plain" onPress={onUseWithoutSpeech} />
          ) : null}
        </GateMessage>
      );
    }
    case 'downloading':
      return (
        <GateMessage icon="download" title="Spracherkennung wird geladen" text={`${formatPercent(state.progress)} geschafft. Du kannst solange weiterlesen.`}>
          <ProgressBar value={state.progress} height={6} accessibilityLabel="Fortschritt beim Laden" />
        </GateMessage>
      );
    case 'error':
      return (
        <GateMessage icon="warning" title="Laden hat nicht geklappt" text={state.message} tone="warning">
          <Button
            label="Nochmal versuchen"
            icon="retry"
            onPress={() => {
              // Über die Einrichtung, damit der Pflicht-Hinweis immer vor der ersten Nutzung zu sehen war.
              router.push('/setup');
              startDownload();
            }}
          />
        </GateMessage>
      );
    default:
      return (
        <View style={{ padding: t.space.md }}>
          <Text style={[t.type.body, { color: t.colors.inkMuted }]}>Einen Moment …</Text>
        </View>
      );
  }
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
        <View
          style={[
            styles.badge,
            { backgroundColor: tone === 'warning' ? t.colors.missingSoft : t.colors.accentSoft },
          ]}>
          <Icon name={icon} size={22} color={tone === 'warning' ? t.colors.missing : t.colors.accent} />
        </View>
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
  badge: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
});

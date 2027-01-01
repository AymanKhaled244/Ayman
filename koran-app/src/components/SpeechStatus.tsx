import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, Platform, Text, View } from 'react-native';

import { deleteModel, isSpeechSupported, unsupportedReason, useModelState } from '@/speech';
import { formatPercent } from '@/state/format';
import { useTheme } from '@/theme';
import { Button } from './Button';
import { modelSizeText } from './ModelGate';
import { ProgressBar } from './ProgressBar';

/** Einstellungen: Zustand der Spracherkennung + Laden/Löschen. */
export function SpeechStatus() {
  const t = useTheme();
  const router = useRouter();
  const { state, startDownload, refresh } = useModelState();
  const [deleting, setDeleting] = useState(false);
  const supported = isSpeechSupported();

  const confirmDelete = () => {
    const run = async () => {
      setDeleting(true);
      try {
        await deleteModel();
      } finally {
        setDeleting(false);
        refresh();
      }
    };
    const title = 'Spracherkennung löschen?';
    const message = `Das gibt ${modelSizeText() || 'Speicher'} frei. Zum Üben musst du sie danach neu laden.`;
    if (Platform.OS === 'web') {
      if (window.confirm(`${title} ${message}`)) void run();
      return;
    }
    Alert.alert(title, message, [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Löschen', style: 'destructive', onPress: () => void run() },
    ]);
  };

  let status: string;
  let detail: string | null = null;
  let action: ReactNode = null;

  if (!supported || state.kind === 'unsupported') {
    status = 'Auf diesem Gerät nicht verfügbar';
    detail = state.kind === 'unsupported' && state.reason ? state.reason : unsupportedReason();
  } else {
    switch (state.kind) {
      case 'ready':
        status = 'Bereit – funktioniert ohne Internet';
        action = (
          <Button label="Spracherkennung löschen" variant="danger" icon="trash" onPress={confirmDelete} loading={deleting} />
        );
        break;
      case 'missing':
        status = state.bytes ? 'Noch nicht vollständig' : 'Noch nicht geladen';
        detail = `${modelSizeText(state.bytes) ? `${state.bytes ? 'Es fehlen noch ' : ''}${modelSizeText(state.bytes)}, ` : ''}wird einmalig geladen und bleibt auf dem Handy.`;
        action = <Button label="Jetzt laden" icon="download" onPress={() => router.push('/setup')} />;
        break;
      case 'downloading':
        status = `Wird geladen … ${formatPercent(state.progress)}`;
        action = <ProgressBar value={state.progress} height={6} accessibilityLabel="Fortschritt beim Laden" />;
        break;
      case 'error':
        status = 'Laden hat nicht geklappt';
        detail = state.message;
        action = (
          <Button
            label="Nochmal versuchen"
            variant="secondary"
            icon="retry"
            onPress={() => {
              // Über die Einrichtung, damit der Pflicht-Hinweis immer vor der ersten Nutzung zu sehen war.
              router.push('/setup');
              startDownload();
            }}
          />
        );
        break;
      default:
        status = '…';
    }
  }

  return (
    <View style={{ gap: t.space.sm }}>
      <View accessible accessibilityLabel={`Spracherkennung: ${status}. ${detail ?? ''}`}>
        <Text style={[t.type.headline, { color: t.colors.ink }]} maxFontSizeMultiplier={1.5}>
          {status}
        </Text>
        {detail ? (
          <Text style={[t.type.subhead, { color: t.colors.inkMuted, marginTop: 2 }]} maxFontSizeMultiplier={1.5}>
            {detail}
          </Text>
        ) : null}
      </View>
      {action}
    </View>
  );
}

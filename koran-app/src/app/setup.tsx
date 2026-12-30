import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { modelSizeText } from '@/components/ModelGate';
import { ProgressBar } from '@/components/ProgressBar';
import { ScreenContainer } from '@/components/ScreenContainer';
import { TeacherNotice } from '@/components/TeacherNotice';
import { cancelDownload, isSpeechSupported, unsupportedReason, useModelState } from '@/speech';
import { formatPercent } from '@/state/format';
import { useTheme } from '@/theme';

export default function SetupScreen() {
  const t = useTheme();
  const router = useRouter();
  const { state, startDownload } = useModelState();
  const rest = state.kind === 'missing' ? state.bytes : undefined;
  const size = modelSizeText(rest);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const supported = isSpeechSupported() && state.kind !== 'unsupported';
  const intro = state.kind !== 'ready' && state.kind !== 'downloading' && state.kind !== 'error';
  const notice = supported ? (
    <Card>
      <TeacherNotice />
    </Card>
  ) : null;

  return (
    <ScreenContainer>
      <View style={{ gap: t.space.xs }}>
        <Text style={[t.type.title, { color: t.colors.ink }]} accessibilityRole="header">
          {state.kind === 'ready' ? 'Fertig!' : 'Spracherkennung einrichten'}
        </Text>
        <Text style={[t.type.body, { color: t.colors.ink }]}>
          {state.kind === 'ready'
            ? 'Die App kann dir jetzt beim Rezitieren zuhören – auch ohne Internet.'
            : rest
              ? `Ein Teil der Spracherkennung ist schon da. Es fehlen noch ${size}.`
              : `Damit die App dir beim Rezitieren zuhören kann, lädt sie einmalig die Spracherkennung${size ? ` (${size})` : ''}.`}
        </Text>
      </View>

      {/* Beim Laden und bei Fehlern weg, damit Fortschritt und Meldung ohne Scrollen zu sehen sind. */}
      {intro ? (
        <Card>
          <View style={{ gap: t.space.sm }}>
            {[
              'Danach übst du ohne Internet. Nur zum Anhören der Rezitationen brauchst du es weiter.',
              'Deine Aufnahmen verlassen nie das Handy.',
              'Geprüft werden Wörter und Vokale, nicht Tadschwid und nicht die genaue Länge der Dehnung.',
              'Lade sie am besten im WLAN.',
            ].map((text) => (
              <Text key={text} style={[t.type.body, { color: t.colors.ink }]}>
                {text}
              </Text>
            ))}
          </View>
        </Card>
      ) : null}

      {/* Pflicht-Hinweis: vor dem Laden über dem Knopf, sonst darunter. */}
      {intro ? notice : null}

      {!supported ? (
        <Card>
          <Text style={[t.type.body, { color: t.colors.ink }]}>
            {state.kind === 'unsupported' && state.reason ? state.reason : unsupportedReason()}
          </Text>
        </Card>
      ) : null}

      <View style={{ gap: t.space.sm }}>
        {!supported ? (
          <Button label="Zurück" variant="secondary" onPress={goBack} />
        ) : state.kind === 'ready' ? (
          <Button label="Los geht's" icon="forward" onPress={goBack} />
        ) : state.kind === 'downloading' ? (
          <View style={{ gap: t.space.sm }}>
            <ProgressBar value={state.progress} height={8} accessibilityLabel="Fortschritt beim Laden" />
            <Text style={[t.type.title2, { color: t.colors.ink, fontVariant: ['tabular-nums'] }]}>
              {formatPercent(state.progress)}
            </Text>
            <Text style={[t.type.subhead, { color: t.colors.inkMuted }]}>
              Bitte lass die App so lange geöffnet.
            </Text>
            <Button label="Abbrechen" variant="plain" onPress={cancelDownload} />
          </View>
        ) : state.kind === 'error' ? (
          <View style={{ gap: t.space.sm }}>
            <View style={styles.error}>
              <Icon name="warning" size={20} color={t.colors.wrong} />
              <Text style={[t.type.body, styles.flex, { color: t.colors.ink }]}>{state.message}</Text>
            </View>
            <Button label="Nochmal versuchen" icon="retry" onPress={startDownload} />
          </View>
        ) : (
          <Button
            label={size ? `Jetzt laden (${size})` : 'Jetzt laden'}
            icon="download"
            onPress={startDownload}
            accessibilityHint="Lädt die Spracherkennung einmalig herunter"
          />
        )}
      </View>

      {intro ? null : notice}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  error: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
});

import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon, type IconName } from '@/components/Icon';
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
      <View style={[styles.hero, { gap: t.space.sm }]}>
        <View style={[styles.badge, { backgroundColor: t.colors.accentSoft }]}>
          <Icon name={state.kind === 'ready' ? 'checkCircle' : 'ear'} size={34} color={t.colors.accent} />
        </View>
        <Text style={[t.type.title2, styles.center, { color: t.colors.ink }]} accessibilityRole="header">
          {state.kind === 'ready' ? 'Fertig!' : 'Spracherkennung einrichten'}
        </Text>
        <Text style={[t.type.body, styles.center, { color: t.colors.inkMuted }]}>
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
          <View style={{ gap: t.space.md }}>
            <Point icon="book" text="Die Spracherkennung bleibt auf deinem Handy. Üben geht danach ohne Internet. Nur zum Anhören der Rezitationen brauchst du Internet." />
            <Point icon="privacy" text="Deine Aufnahmen verlassen nie das Handy." />
            <Point
              icon="ear"
              text="Die App prüft Wörter und Vokale, nicht Tadschwid und die genaue Länge der Dehnung."
            />
            <Point icon="download" text={`Am besten im WLAN laden${size ? ` – es sind ${size}` : ''}.`} />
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
            <Text style={[t.type.headline, styles.center, { color: t.colors.ink, fontVariant: ['tabular-nums'] }]}>
              {formatPercent(state.progress)}
            </Text>
            <Text style={[t.type.subhead, styles.center, { color: t.colors.inkMuted }]}>
              Bitte lass die App so lange geöffnet.
            </Text>
            <Button label="Abbrechen" variant="plain" onPress={cancelDownload} />
          </View>
        ) : state.kind === 'error' ? (
          <View style={{ gap: t.space.sm }}>
            <View style={[styles.error, { backgroundColor: t.colors.wrongSoft, borderRadius: t.radius.md, padding: t.space.md }]}>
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

function Point({ icon, text }: { icon: IconName; text: string }) {
  const t = useTheme();
  return (
    <View style={[styles.point, { gap: t.space.sm }]}>
      <Icon name={icon} size={22} color={t.colors.accent} />
      <Text style={[t.type.body, styles.flex, { color: t.colors.ink }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { alignItems: 'center', paddingTop: 8 },
  badge: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  point: { flexDirection: 'row', alignItems: 'flex-start' },
  error: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
});

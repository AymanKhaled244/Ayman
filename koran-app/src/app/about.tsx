import Constants from 'expo-constants';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Section } from '@/components/Section';
import { SunMark } from '@/components/Sky';
import { AUDIO_ATTRIBUTION, reciterCredits } from '@/audio';
import { TANZIL_ATTRIBUTION } from '@/quran';
import { MODEL } from '@/speech';
import { useTheme } from '@/theme';

export default function AboutScreen() {
  const t = useTheme();
  const version = Constants.expoConfig?.version;
  const body = [t.type.body, { color: t.colors.ink }];
  const muted = [t.type.subhead, { color: t.colors.inkMuted }];

  return (
    <ScreenContainer>
      <View style={[styles.hero, { gap: t.space.xs, paddingTop: t.space.md, paddingBottom: t.space.xs }]}>
        <SunMark size={64} />
        <Text style={[t.type.title, { color: t.colors.ink, marginTop: t.space.sm }]} accessibilityRole="header">
          Koran-App
        </Text>
        <Text style={[muted, styles.center]}>Lesen, rezitieren, auswendig lernen.</Text>
      </View>

      <Section title="Wofür">
        <Text style={body}>
          Diese App hilft dir, den Koran zu lesen, deine Rezitation zu üben und Verse auswendig zu lernen – für Jung und
          Alt. Sie hört dir zu und zeigt dir, welche Wörter richtig waren und wo du nochmal schauen solltest.
        </Text>
      </Section>

      <Section title="Kostenlos">
        <Text style={body}>
          Die App ist kostenlos und bleibt es. Alle Funktionen sind frei nutzbar. In dieser Version gibt es keine Werbung.
        </Text>
      </Section>

      <Section title="Datenschutz">
        <View style={{ gap: t.space.sm }}>
          <Point icon="privacy" text="Deine Stimme verlässt dein Handy nie. Deine Aufnahmen werden direkt auf dem Gerät ausgewertet und danach gelöscht." />
          <Point icon="book" text="Dein Lernfortschritt und deine Einstellungen bleiben auf diesem Gerät. Es gibt kein Konto, kein Tracking und keine Analyse." />
          <Point icon="download" text="Die Spracherkennung wird einmalig aus dem Internet geladen. Dabei wird nichts von dir gesendet." />
          <Point icon="ear" text="Wenn du zuhörst, kommen Rezitationen, Wort-Aussprache und Zeitmarken zum Mitlesen direkt von den Servern der Quran Foundation. Es wird nichts Persönliches gesendet – die Server sehen nur deine IP-Adresse und welche Sure du hörst. Zeitmarken bleiben höchstens 7 Tage auf dem Gerät." />
        </View>
      </Section>

      <Section title="Quellen und Lizenzen">
        <View style={{ gap: t.space.lg }}>
          <Source title="Koran-Text" text={`${TANZIL_ATTRIBUTION}\nDer Text wird unverändert angezeigt.`} link="https://tanzil.net" linkLabel="tanzil.net öffnen" />
          <Source
            title="Rezitationen und Wort-Aussprache"
            text={`${AUDIO_ATTRIBUTION}\n${reciterCredits()}`}
            link="https://quran.foundation"
            linkLabel="quran.foundation öffnen"
          />
          <Source title="Schrift" text="Amiri Quran von Khaled Hosny, SIL Open Font License 1.1." />
          <Source
            title="Spracherkennung"
            text={`${MODEL.displayName}: ${MODEL.credit}.`}
            link={MODEL.sourceUrl}
            linkLabel="Quelle des Modells öffnen"
          />
        </View>
      </Section>

      {version ? <Text style={[t.type.footnote, styles.center, { color: t.colors.inkMuted }]}>Version {version}</Text> : null}
    </ScreenContainer>
  );
}

function Point({ icon, text }: { icon: 'privacy' | 'book' | 'download' | 'ear'; text: string }) {
  const t = useTheme();
  return (
    <View style={[styles.point, { gap: t.space.sm }]}>
      <Icon name={icon} size={22} color={t.colors.accent} style={styles.pointIcon} />
      <Text style={[t.type.body, styles.flex, { color: t.colors.ink }]}>{text}</Text>
    </View>
  );
}

function Source({ title, text, link, linkLabel }: { title: string; text: string; link?: string; linkLabel?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Text style={[t.type.headline, { color: t.colors.ink }]}>{title}</Text>
      <Text style={[t.type.subhead, { color: t.colors.inkMuted }]} selectable>
        {text}
      </Text>
      {link && linkLabel ? (
        <Pressable
          onPress={() => Linking.openURL(link).catch(() => {})}
          accessibilityRole="link"
          accessibilityLabel={linkLabel}
          accessibilityHint="Öffnet den Browser"
          style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[t.type.headline, { color: t.colors.accent }]}>{linkLabel}</Text>
          <Icon name="chevronRight" size={16} color={t.colors.accent} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { alignItems: 'center' },
  center: { textAlign: 'center' },
  point: { flexDirection: 'row', alignItems: 'flex-start' },
  pointIcon: { marginTop: 1 },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    alignSelf: 'flex-start',
  },
});

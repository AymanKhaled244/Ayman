import Constants from 'expo-constants';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Section } from '@/components/Section';
import { TeacherNotice } from '@/components/TeacherNotice';
import { AUDIO_ATTRIBUTION, TIMING_NOTE, reciterCredits } from '@/audio';
import { TANZIL_ATTRIBUTION } from '@/quran';
import { EAR_MODELS, MODEL } from '@/speech';
import { useTheme } from '@/theme';

export default function AboutScreen() {
  const t = useTheme();
  const version = Constants.expoConfig?.version;
  const body = [t.type.body, { color: t.colors.ink }];
  const muted = [t.type.subhead, { color: t.colors.inkMuted }];

  return (
    <ScreenContainer>
      <View>
        <Text style={[t.type.title, { color: t.colors.ink }]} accessibilityRole="header">
          Koran-App
        </Text>
        <Text style={muted}>Lesen, rezitieren, auswendig lernen.</Text>
      </View>

      <Section title="Wichtiger Hinweis">
        <TeacherNotice />
      </Section>

      <Section title="Wofür">
        <Text style={body}>
          Diese App hilft dir, den Koran zu lesen, deine Rezitation zu üben und Verse auswendig zu lernen – für Jung und
          Alt. Sie hört dir zu und zeigt dir, welche Wörter richtig waren und wo du nochmal schauen solltest.
        </Text>
      </Section>

      <Section title="Was die App prüft">
        <Text style={body}>
          Geprüft werden Wörter, Konsonanten, Endungen und Kurzvokale. Wo du anhältst, fällt der letzte Vokal weg,
          deshalb prüft die App ihn dort nicht. Tadschwid und die genaue Länge der Dehnung prüft sie nie. Die Erkennung kann sich irren: Sie
          kann Fehler übersehen oder Richtiges als Fehler zeigen. Einen Lehrer ersetzt sie nicht.
        </Text>
      </Section>

      <Section title="Kostenlos">
        <Text style={body}>
          Die App ist kostenlos und bleibt es. Alle Funktionen sind frei nutzbar. Werbung gibt es nicht und wird es nie geben.
        </Text>
      </Section>

      <Section title="Datenschutz">
        <View style={{ gap: t.space.sm }}>
          <Point icon="privacy" text="Deine Stimme verlässt dein Handy nie. Deine Aufnahmen werden direkt auf dem Gerät ausgewertet. Behalten werden sie nur dort, und das kannst du in den Einstellungen abschalten." />
          <Point icon="book" text="Dein Lernfortschritt und deine Einstellungen bleiben auf diesem Gerät. Es gibt kein Konto, kein Tracking und keine Analyse." />
          <Point icon="download" text="Die Spracherkennung wird einmalig aus dem Internet geladen (Hugging Face). Der Server sieht dabei deine IP-Adresse und übliche Angaben zu deinem Gerät, aber keine Aufnahmen." />
          <Point icon="ear" text="Wenn du zuhörst, kommen Rezitationen und Wortzeiten direkt von MP3Quran.net oder der Quran Foundation, einzelne Wörter immer von der Quran Foundation. Die Server sehen dabei deine IP-Adresse, übliche Angaben zu deinem Gerät und welche Sure, welchen Rezitator oder welches Wort du abspielst. Wortzeiten bleiben höchstens 30 Tage auf dem Gerät." />
        </View>
      </Section>

      <Section title="Quellen und Lizenzen">
        <View style={{ gap: t.space.lg }}>
          <Source
            title="Koran-Text"
            text={`${TANZIL_ATTRIBUTION}\nDer Text wird unverändert angezeigt. Seiten und Zeilen entsprechen dem gedruckten Madina-Mushaf: Text und Schrift der Seiten vom König-Fahd-Komplex für den Druck des edlen Korans, Zeilenanfänge von Quran.ws (CC BY 4.0), Juz-Einteilung von Tanzil (CC BY 3.0).`}
            links={[
              ['tanzil.net öffnen', 'https://tanzil.net'],
              ['qurancomplex.gov.sa öffnen', 'https://qurancomplex.gov.sa'],
            ]}
          />
          <Source
            title="Rezitationen und Wort-Aussprache"
            text={`${AUDIO_ATTRIBUTION}\n${reciterCredits()}\n${TIMING_NOTE}`}
            links={[
              ['mp3quran.net öffnen', 'https://mp3quran.net'],
              ['quran.foundation öffnen', 'https://quran.foundation'],
            ]}
          />
          <Source
            title="Schriften"
            text="KFGQPC Hafs Smart (Mushaf-Seiten), © König-Fahd-Komplex, kostenlose Nutzung und Weitergabe erlaubt, unverändert. Amiri Quran von Khaled Hosny, Amiri (ebenfalls Khaled Hosny) und Albert Sans (Andreas Rasmussen), die letzten drei unter SIL Open Font License 1.1. Symbole: Material Symbols von Google, Apache License 2.0."
          />
          <Source
            title="Spracherkennung"
            text={`${MODEL.displayName}: ${MODEL.credit}. Verwendet wird die verkleinerte (int8-)Fassung von mrmuminov, unverändert. Ausgeführt mit ONNX Runtime von Microsoft (MIT).`}
            links={[
              ['Modell öffnen', MODEL.sourceUrl],
              ['NVIDIA-Grundmodell öffnen', 'https://huggingface.co/nvidia/stt_ar_fastconformer_hybrid_large_pcd_v1.0'],
              ['Lizenz CC BY 4.0 öffnen', 'https://creativecommons.org/licenses/by/4.0/'],
              ['ONNX Runtime öffnen', 'https://github.com/microsoft/onnxruntime'],
            ]}
          />
          <Source
            title="Aussprache-Prüfung"
            text={`${EAR_MODELS.muaalem.credit}. ${EAR_MODELS.tajweed.credit}. ${EAR_MODELS.tilawa.credit}. Lautschrift des Korans: quran-transcript von obadx (MIT).`}
            links={[
              ['Muaalem FastConformer öffnen', EAR_MODELS.muaalem.sourceUrl],
              ['Tajweed v2 öffnen', EAR_MODELS.tajweed.sourceUrl],
              ['Tilawa öffnen', EAR_MODELS.tilawa.sourceUrl],
              ['Muaalem v3.2 öffnen', 'https://huggingface.co/obadx/muaalem-model-v3_2'],
              ['Quran Muaalem License 1.1 öffnen', 'https://huggingface.co/obadx/muaalem-model-v3_2/blob/main/LICENSE'],
              ['Apache License 2.0 öffnen', 'https://www.apache.org/licenses/LICENSE-2.0'],
              ['quran-transcript öffnen', 'https://github.com/obadx/quran-transcript'],
            ]}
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

function Source({ title, text, links = [] }: { title: string; text: string; links?: [label: string, url: string][] }) {
  const t = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Text style={[t.type.headline, { color: t.colors.ink }]}>{title}</Text>
      <Text style={[t.type.subhead, { color: t.colors.inkMuted }]} selectable>
        {text}
      </Text>
      {links.map(([label, url]) => (
        <Pressable
          key={url}
          onPress={() => Linking.openURL(url).catch(() => {})}
          accessibilityRole="link"
          accessibilityLabel={label}
          accessibilityHint="Öffnet den Browser"
          style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[t.type.headline, { color: t.colors.accent }]}>{label}</Text>
          <Icon name="chevronRight" size={16} color={t.colors.accent} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  point: { flexDirection: 'row', alignItems: 'flex-start' },
  pointIcon: { marginTop: 1 },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 48,
    alignSelf: 'flex-start',
  },
});

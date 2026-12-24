import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AUDIO_PRIVACY_NOTE } from '@/audio';
import { ReciterPicker } from '@/components/audio/ReciterPicker';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Section } from '@/components/Section';
import { SegmentedControl, type SegmentOption } from '@/components/SegmentedControl';
import { SettingSwitch } from '@/components/SettingSwitch';
import { SpeechStatus } from '@/components/SpeechStatus';
import { VerseText } from '@/components/VerseText';
import { previewHaptic, previewMistakeSound } from '@/feedback/cues';
import { getVerseWords } from '@/quran';
import { useSettings } from '@/state/settings';
import { FONT_SCALE_MAX, FONT_SCALE_MIN, FONT_SCALE_STEP } from '@/state/settingsLogic';
import { quranMetrics, useTheme } from '@/theme';
import type { MistakeSound, Strictness, ThemePreference } from '@/types';

const THEME_OPTIONS: readonly SegmentOption<ThemePreference>[] = [
  { value: 'light', label: 'Hell' },
  { value: 'dark', label: 'Dunkel' },
  { value: 'system', label: 'Auto', accessibilityHint: 'Folgt der Einstellung deines Handys' },
];

const SOUND_OPTIONS: readonly SegmentOption<`${MistakeSound}`>[] = [
  { value: '1', label: 'Holz', accessibilityHint: 'Weiches, tiefes Tok' },
  { value: '2', label: 'Blopp', accessibilityHint: 'Tiefes, gedämpftes Blopp' },
  { value: '3', label: 'Dumpf', accessibilityHint: 'Sanftes Doppel-Dumpf' },
];

const STRICTNESS_OPTIONS: readonly SegmentOption<Strictness>[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'strict', label: 'Streng' },
];

export default function SettingsScreen() {
  const t = useTheme();
  const router = useRouter();
  const { settings, update } = useSettings();
  const previewWords = getVerseWords(1)[1];
  const metrics = quranMetrics(settings.fontScale);
  const percent = Math.round(settings.fontScale * 100);
  const canShrink = settings.fontScale > FONT_SCALE_MIN + 1e-9;
  const canGrow = settings.fontScale < FONT_SCALE_MAX - 1e-9;

  return (
    <ScreenContainer>
      <Section title="Schriftgröße im Koran">
        <View style={{ gap: t.space.md }}>
          <View style={styles.stepper}>
            <StepButton
              label="Schrift kleiner"
              sign="minus"
              disabled={!canShrink}
              onPress={() => update({ fontScale: settings.fontScale - FONT_SCALE_STEP })}
            />
            <View
              style={styles.value}
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel="Schriftgröße"
              accessibilityValue={{ text: `${percent} Prozent` }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) => {
                if (e.nativeEvent.actionName === 'increment' && canGrow) {
                  update({ fontScale: settings.fontScale + FONT_SCALE_STEP });
                }
                if (e.nativeEvent.actionName === 'decrement' && canShrink) {
                  update({ fontScale: settings.fontScale - FONT_SCALE_STEP });
                }
              }}>
              <Text style={[t.type.title, { color: t.colors.ink, fontVariant: ['tabular-nums'] }]} maxFontSizeMultiplier={1.4}>
                {percent} %
              </Text>
            </View>
            <StepButton
              label="Schrift größer"
              sign="plus"
              disabled={!canGrow}
              onPress={() => update({ fontScale: settings.fontScale + FONT_SCALE_STEP })}
            />
          </View>
          <View
            style={[
              styles.preview,
              { backgroundColor: t.colors.bg, borderRadius: t.radius.md, paddingHorizontal: t.space.sm },
            ]}
            accessibilityLabel="Vorschau: Al-Faatiha, Vers 2">
            <VerseText
              words={previewWords}
              verse={2}
              marks={null}
              fontSize={metrics.fontSize}
              lineHeight={metrics.lineHeight}
              align="center"
            />
          </View>
          {settings.fontScale !== 1 ? (
            <Pressable
              onPress={() => update({ fontScale: 1 })}
              accessibilityRole="button"
              accessibilityLabel="Schriftgröße zurücksetzen"
              style={styles.reset}>
              <Text style={[t.type.headline, { color: t.colors.accent }]}>Zurücksetzen auf 100 %</Text>
            </Pressable>
          ) : null}
        </View>
      </Section>

      <Section title="Darstellung">
        <SegmentedControl
          options={THEME_OPTIONS}
          value={settings.theme}
          onChange={(theme) => update({ theme })}
          accessibilityLabel="Hell oder dunkel"
        />
      </Section>

      <Section title="Rezitation zum Anhören" footer={AUDIO_PRIVACY_NOTE}>
        <View style={{ gap: t.space.xxs }}>
          <Text style={[t.type.subhead, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.5}>
            Diesen Scheich hörst du beim Lesen über die Abspiel-Leiste.
          </Text>
          <ReciterPicker value={settings.reciterId} onChange={(reciterId) => update({ reciterId })} />
        </View>
      </Section>

      <Section
        title="Genauigkeit"
        footer="Streng meldet auch unsichere Stellen. Dafür ist öfter etwas markiert, das richtig war.">
        <SegmentedControl
          options={STRICTNESS_OPTIONS}
          value={settings.strictness}
          onChange={(strictness) => update({ strictness })}
          accessibilityLabel="Genauigkeit wählen"
        />
      </Section>

      <Section
        title="Beim Rezitieren"
        footer="Ein Fehler wird erst markiert, wenn du danach schon weiterrezitiert hast – so wird nichts zu früh rot.">
        <View style={{ gap: t.space.md }}>
          <SettingSwitch
            label="Live-Rückmeldung"
            detail="Fehler schon beim Rezitieren zeigen. Ist dein Handy dafür zu langsam, kommt die Auswertung nach dem Stopp."
            value={settings.liveFeedback}
            onChange={(liveFeedback) => update({ liveFeedback })}
          />
          <SettingSwitch
            label="Töne"
            detail="Sanfter, tiefer Ton bei einem Fehler, leiser Klang bei einem fehlerfreien Vers."
            value={settings.sounds}
            onChange={(sounds) => update({ sounds })}
          />
          {settings.sounds ? (
            <SegmentedControl
              options={SOUND_OPTIONS}
              value={`${settings.mistakeSound}`}
              onChange={(v) => {
                const mistakeSound = Number(v) as MistakeSound;
                update({ mistakeSound });
                previewMistakeSound(mistakeSound);
              }}
              accessibilityLabel="Fehler-Ton wählen"
            />
          ) : null}
          <SettingSwitch
            label="Vibration"
            detail="Leichtes Tippen bei einem Fehler."
            value={settings.haptics}
            onChange={(haptics) => {
              update({ haptics });
              if (haptics) previewHaptic();
            }}
          />
        </View>
      </Section>

      <Section title="Aufnahmen" footer="Gespeichert wird nur auf diesem Gerät. Eine Minute braucht etwa 2 MB.">
        <View style={{ gap: t.space.md }}>
          <SettingSwitch
            label="Aufnahmen speichern"
            detail="Jede ausgewertete Rezitation behalten, um sie und deine Fehler später nochmal anzuhören."
            value={settings.saveRecordings}
            onChange={(saveRecordings) => update({ saveRecordings })}
          />
          <Button label="Meine Aufnahmen" variant="secondary" icon="ear" onPress={() => router.push('/recordings')} />
        </View>
      </Section>

      <Section
        title="Spracherkennung"
        footer="Die Spracherkennung läuft nur auf deinem Handy. Aufnahmen werden nirgendwohin geschickt.">
        <SpeechStatus />
      </Section>

      <Pressable
        onPress={() => router.push('/about')}
        accessibilityRole="button"
        accessibilityLabel="Über die App"
        accessibilityHint="Zweck, Datenschutz, Quellen und Lizenzen"
        style={({ pressed }) => [
          styles.link,
          {
            backgroundColor: pressed ? t.colors.sunken : t.colors.surface,
            borderColor: t.scheme === 'dark' ? t.colors.hairline : 'transparent',
            borderRadius: t.radius.xl - 2,
            paddingHorizontal: t.space.md + 2,
            boxShadow: t.elevation.card,
          },
        ]}>
        <View style={[styles.linkIcon, { backgroundColor: t.colors.accentSoft }]}>
          <Icon name="info" size={22} color={t.colors.accent} />
        </View>
        <View style={styles.flex}>
          <Text style={[t.type.headline, { color: t.colors.ink }]}>Über die App</Text>
          <Text style={[t.type.subhead, { color: t.colors.inkMuted }]}>Datenschutz, Quellen und Lizenzen</Text>
        </View>
        <Icon name="chevronRight" size={18} color={t.colors.inkMuted} />
      </Pressable>
    </ScreenContainer>
  );
}

function StepButton({
  label,
  sign,
  disabled,
  onPress,
}: {
  label: string;
  sign: 'plus' | 'minus';
  disabled: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const bar = { backgroundColor: t.colors.accent, borderRadius: 1.5 };
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.step,
        {
          backgroundColor: t.colors.accentSoft,
          opacity: disabled ? 0.35 : pressed ? 0.7 : 1,
        },
      ]}>
      {/* Plus/Minus gezeichnet statt als Schriftzeichen */}
      <View style={[styles.hBar, bar]} />
      {sign === 'plus' ? <View style={[styles.vBar, bar]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  value: {
    alignItems: 'center',
    flex: 1,
  },
  step: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hBar: {
    position: 'absolute',
    width: 20,
    height: 3,
  },
  vBar: {
    position: 'absolute',
    width: 3,
    height: 20,
  },
  preview: {
    paddingVertical: 4,
  },
  reset: {
    alignSelf: 'center',
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  linkIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 72,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
});

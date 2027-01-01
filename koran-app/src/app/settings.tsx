import { useRouter } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { getReciter, reciterLabel } from '@/audio';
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
import type { MistakeSound, ThemePreference } from '@/types';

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

      <Section title="Rezitator zum Anhören">
        <Pressable
          onPress={() => router.push('/reciters')}
          accessibilityRole="button"
          accessibilityLabel={`Rezitator ändern, jetzt ${reciterLabel(getReciter(settings.reciterId))}`}
          style={({ pressed }) => [styles.choice, { opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[t.type.headline, styles.flex, { color: t.colors.ink }]} maxFontSizeMultiplier={1.5}>
            {reciterLabel(getReciter(settings.reciterId))}
          </Text>
          <Icon name="chevronRight" size={18} color={t.colors.inkMuted} />
        </Pressable>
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
          {Platform.OS === 'web' ? null : (
            <SettingSwitch
              label="Vibration"
              detail="Leichtes Tippen bei einem Fehler."
              value={settings.haptics}
              onChange={(haptics) => {
                update({ haptics });
                if (haptics) previewHaptic();
              }}
            />
          )}
        </View>
      </Section>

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
            style={styles.preview}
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
        style={({ pressed }) => [styles.link, { borderTopColor: t.colors.hairline, opacity: pressed ? 0.6 : 1 }]}>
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
  const bar = { backgroundColor: t.colors.onAccentSoft };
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
          borderRadius: t.radius.md,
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
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 72,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
});

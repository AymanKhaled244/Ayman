import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { AUDIO_PRIVACY_NOTE, RECITER_GROUPS, RECITERS, TIMING_NOTE } from '@/audio';
import { ReciterList } from '@/components/audio/ReciterList';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Section } from '@/components/Section';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme';

/** Rezitator wählen. Ein Tipp wählt aus und führt zurück. */
export default function RecitersScreen() {
  const t = useTheme();
  const router = useRouter();
  const { settings, update } = useSettings();
  const choose = (reciterId: string) => {
    update({ reciterId });
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  return (
    <ScreenContainer>
      <View style={{ gap: t.space.xl }}>
        {RECITER_GROUPS.map((group, i) => (
          <Section
            key={group.id}
            title={group.title}
            footer={i === RECITER_GROUPS.length - 1 ? `${TIMING_NOTE}\n\n${AUDIO_PRIVACY_NOTE}` : undefined}>
            <ReciterList
              reciters={RECITERS.filter((r) => r.group === group.id)}
              label={group.title}
              value={settings.reciterId}
              onChange={choose}
            />
          </Section>
        ))}
      </View>
    </ScreenContainer>
  );
}

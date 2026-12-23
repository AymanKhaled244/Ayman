import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Section } from '@/components/Section';
import { getSurah } from '@/quran';
import { formatRecording, type Recording } from '@/recordings/logic';
import { deleteSavedRecording, listRecordings, recordingUriOf } from '@/recordings/store';
import { useTheme } from '@/theme';

type AudioModule = typeof import('expo-audio');
type Player = ReturnType<AudioModule['createAudioPlayer']>;

export default function RecordingsScreen() {
  const t = useTheme();
  const [list, setList] = useState<Recording[] | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const player = useRef<Player | null>(null);

  const stop = useCallback(() => {
    player.current?.remove();
    player.current = null;
    setPlaying(null);
  }, []);

  useFocusEffect(
    useCallback(() => {
      listRecordings()
        .then(setList)
        .catch(() => setList([]));
      return stop;
    }, [stop]),
  );
  useEffect(() => stop, [stop]);

  const play = (entry: Recording) => {
    stop();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const audio = require('expo-audio') as AudioModule;
    const next = audio.createAudioPlayer(recordingUriOf(entry));
    next.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) stop();
    });
    next.play();
    player.current = next;
    setPlaying(entry.id);
  };

  const remove = (entry: Recording) =>
    Alert.alert('Aufnahme löschen?', 'Sie ist danach endgültig weg.', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: () => {
          if (playing === entry.id) stop();
          deleteSavedRecording(entry)
            .then(listRecordings)
            .then(setList)
            .catch(() => undefined);
        },
      },
    ]);

  return (
    <ScreenContainer>
      {list && list.length === 0 ? (
        <Section title="Noch keine Aufnahmen">
          <Text style={[t.type.body, { color: t.colors.ink }]}>
            Nach jeder ausgewerteten Rezitation landet die Aufnahme hier, solange „Aufnahmen speichern“ eingeschaltet ist.
          </Text>
        </Section>
      ) : null}
      {(list ?? []).map((entry) => {
        const { title, detail } = formatRecording(entry, getSurah(entry.surah).nameTransliterated);
        const when = new Date(entry.createdAt).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
        return (
          <Section key={entry.id} title={when}>
            <View style={{ gap: t.space.sm }}>
              <View>
                <Text style={[t.type.headline, { color: t.colors.ink }]}>{title}</Text>
                <Text style={[t.type.subhead, { color: t.colors.inkMuted }]}>{detail}</Text>
              </View>
              <View style={[styles.row, { gap: t.space.sm }]}>
                <Button
                  label={playing === entry.id ? 'Stopp' : 'Anhören'}
                  icon={playing === entry.id ? 'stop' : 'ear'}
                  accessibilityLabel={`${playing === entry.id ? 'Stopp' : 'Anhören'}: ${title}, ${when}`}
                  onPress={() => (playing === entry.id ? stop() : play(entry))}
                  stretch={false}
                />
                <Button
                  label="Löschen"
                  icon="trash"
                  variant="danger"
                  accessibilityLabel={`Löschen: ${title}, ${when}`}
                  onPress={() => remove(entry)}
                  stretch={false}
                />
              </View>
            </View>
          </Section>
        );
      })}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
});

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { useOwnAudio } from '@/audio/useOwnAudio';
import { useWordAudio } from '@/audio/useWordAudio';
import { wordAudioKey } from '@/audio/verseHighlight';
import { AudioNotice } from '@/components/audio/AudioNotice';
import { Button } from '@/components/Button';
import { MistakeLine, MoreLines } from '@/components/MistakeLine';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Section } from '@/components/Section';
import { getSurah, getVerseWords } from '@/quran';
import { formatRecording, type Recording, type SavedMistake } from '@/recordings/logic';
import { deleteSavedRecording, listRecordings, recordingUriOf } from '@/recordings/store';
import { formatDuration } from '@/state/format';
import { useTheme } from '@/theme';

const MAX_LISTED = 5;

export default function RecordingsScreen() {
  const t = useTheme();
  const [list, setList] = useState<Recording[] | null>(null);
  /** Zuletzt angehörter Eintrag: Dort stehen Meldungen, falls etwas nicht abspielbar ist. */
  const [lastId, setLastId] = useState<string | null>(null);
  /** Zuletzt angetippte Stelle: Beginnen zwei zugleich, leuchtet diese. */
  const [jumped, setJumped] = useState<SavedMistake | null>(null);
  const own = useOwnAudio();
  const word = useWordAudio();
  const { stop: stopOwn } = own;
  const { stop: stopWord } = word;
  const playing = own.playingKey;

  useFocusEffect(
    useCallback(() => {
      listRecordings()
        .then(setList)
        .catch(() => setList([]));
      return () => {
        stopOwn();
        stopWord();
      };
    }, [stopOwn, stopWord]),
  );

  const play = (entry: Recording, from: SavedMistake | null = null) => {
    setLastId(entry.id);
    setJumped(from);
    own.play(recordingUriOf(entry), entry.id, { startMs: from?.startMs ?? 0 });
  };

  /** Die Stelle, die gerade klingt. */
  const soundingIn = (entry: Recording): SavedMistake | undefined => {
    const at = playing === entry.id ? own.positionMs : null;
    if (at === null) return undefined;
    const now = (entry.mistakes ?? []).filter((m) => at >= m.startMs && at < m.endMs);
    return now.find((m) => m === jumped) ?? now.at(-1);
  };

  const mistakeLine = (entry: Recording, m: SavedMistake, sounding: boolean) => {
    const { surah } = entry;
    const { kind, verse, wordIndex, heard } = m;
    return (
      <MistakeLine
        key={wordAudioKey(verse, wordIndex)}
        place={{ kind, verse, wordIndex, heard, expected: getVerseWords(surah)[verse - 1]?.[wordIndex] ?? '' }}
        ownLabel={formatDuration(m.startMs)}
        onOwn={() => (sounding ? stopOwn() : play(entry, m))}
        ownPlaying={sounding}
        onCorrect={
          kind === 'verse'
            ? undefined
            : () => {
                setLastId(entry.id);
                word.playWord({ surah, verse, wordIndex });
              }
        }
        correctPlaying={lastId === entry.id && word.playingKey === wordAudioKey(verse, wordIndex)}
      />
    );
  };

  const remove = (entry: Recording) =>
    Alert.alert('Aufnahme löschen?', 'Sie ist danach endgültig weg.', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: () => {
          if (playing === entry.id) stopOwn();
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
        const sounding = soundingIn(entry);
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
                  onPress={() => (playing === entry.id ? stopOwn() : play(entry))}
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
              {lastId === entry.id ? (
                <AudioNotice
                  message={own.error ?? word.error}
                  onDismiss={own.error ? own.clearError : word.clearError}
                />
              ) : null}
              {entry.mistakes?.length ? (
                <View style={{ gap: t.space.xxs }}>
                  <Text style={[t.type.subhead, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.5}>
                    Tippe auf eine Zeit, um dorthin zu springen:
                  </Text>
                  <MoreLines items={entry.mistakes} limit={MAX_LISTED}>
                    {(m) => mistakeLine(entry, m, m === sounding)}
                  </MoreLines>
                </View>
              ) : null}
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

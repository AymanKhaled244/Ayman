import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { formatRate, reciterLabel } from '@/audio';
import type { RecitationPlayer } from '@/audio/useRecitationPlayer';
import { useTheme } from '@/theme';

import { AudioIcon } from './AudioIcon';

interface RecitationPlayerBarProps {
  player: RecitationPlayer;
  /** Versanzahl der Sure (für „Vers 3 von 7“) */
  verseCount: number;
  /** Startvers, wenn aus dem Ruhezustand gestartet wird (z. B. der gewählte Vers) */
  startVerse?: number;
  /** Während einer Aufnahme ausgegraut */
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Ruhige Abspiel-Leiste: Play/Pause, Scheich, Vers-Fortschritt, Vers wiederholen,
 * Geschwindigkeit, Schließen. Nur Theme-Farben, alles ≥ 48 pt antippbar.
 */
export function RecitationPlayerBar({ player, verseCount, startVerse, disabled, style }: RecitationPlayerBarProps) {
  const t = useTheme();
  const c = t.colors;
  const active = player.phase !== 'idle';
  const playing = player.phase === 'playing';
  const loading = player.phase === 'loading';
  const verse = player.highlight?.verse ?? null;

  let status: string;
  if (!active) status = startVerse && startVerse > 1 ? `Ab Vers ${startVerse} anhören` : 'Ganze Sure anhören';
  else if (loading && verse === null) status = 'Wird geladen …';
  else if (verse !== null) status = `Vers ${verse} von ${verseCount}${player.followAlong ? '' : ' · ohne Mitlesen'}`;
  else status = player.followAlong ? 'Mitlesen bereit' : 'Ohne Mitlesen';

  const message = player.error ?? player.notice;

  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: c.surface,
          borderColor: c.hairline,
          borderRadius: t.radius.lg,
          paddingHorizontal: t.space.sm,
          paddingVertical: t.space.xs,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}>
      <View style={styles.row}>
        <Pressable
          onPress={() => player.toggle(startVerse)}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={playing || loading ? 'Pause' : 'Rezitation abspielen'}
          accessibilityHint={`Rezitation von ${player.reciter.name}`}
          accessibilityState={{ disabled: !!disabled, busy: loading }}
          style={({ pressed }) => [
            styles.playButton,
            { backgroundColor: c.accent, opacity: pressed ? 0.85 : 1, borderRadius: t.radius.pill },
          ]}>
          {loading ? (
            <ActivityIndicator color={c.onAccent} />
          ) : (
            <AudioIcon name={playing ? 'pause' : 'play'} size={24} color={c.onAccent} />
          )}
        </Pressable>

        <View style={styles.texts} accessible accessibilityRole="text">
          <Text style={[t.type.subhead, { color: c.ink, fontWeight: '600' }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
            {reciterLabel(player.reciter)}
          </Text>
          <Text style={[t.type.footnote, { color: c.inkMuted }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
            {status}
          </Text>
        </View>

        {active ? (
          <>
            <Pressable
              onPress={player.toggleRepeatVerse}
              disabled={disabled}
              accessibilityRole="switch"
              accessibilityLabel="Vers wiederholen"
              accessibilityState={{ checked: player.repeatVerse !== null, disabled: !!disabled }}
              style={({ pressed }) => [
                styles.smallButton,
                {
                  backgroundColor: player.repeatVerse !== null ? c.accentSoft : 'transparent',
                  borderRadius: t.radius.pill,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}>
              <AudioIcon name="repeat" size={20} color={player.repeatVerse !== null ? c.accent : c.inkMuted} />
            </Pressable>
            <Pressable
              onPress={player.cycleRate}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={`Geschwindigkeit ${formatRate(player.rate)}`}
              accessibilityHint="Wechselt zwischen langsamer, normaler und schnellerer Wiedergabe"
              style={({ pressed }) => [styles.smallButton, { opacity: pressed ? 0.7 : 1 }]}>
              <Text style={[t.type.footnote, { color: player.rate === 1 ? c.inkMuted : c.accent, fontWeight: '600' }]} maxFontSizeMultiplier={1.3}>
                {formatRate(player.rate)}
              </Text>
            </Pressable>
            <Pressable
              onPress={player.stop}
              accessibilityRole="button"
              accessibilityLabel="Wiedergabe beenden"
              style={({ pressed }) => [styles.smallButton, { opacity: pressed ? 0.7 : 1 }]}>
              <AudioIcon name="close" size={18} color={c.inkMuted} />
            </Pressable>
          </>
        ) : null}
      </View>

      {message ? (
        <Pressable onPress={player.clearMessages} accessibilityRole="button" accessibilityHint="Hinweis schließen">
          <Text
            style={[t.type.footnote, { color: player.error ? c.wrong : c.inkMuted, marginTop: t.space.xxs }]}
            accessibilityLiveRegion="polite"
            maxFontSizeMultiplier={1.4}>
            {message}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playButton: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
  },
  smallButton: {
    minWidth: 44,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
});

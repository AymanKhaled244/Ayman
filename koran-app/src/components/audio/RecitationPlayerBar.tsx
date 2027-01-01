import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { TIMING_NOTE, formatRate, reciterLabel, reciterShortLabel } from '@/audio';
import type { RecitationPlayer } from '@/audio/useRecitationPlayer';
import { useTheme } from '@/theme';

import { Icon } from '../Icon';
import { AudioIcon } from './AudioIcon';

interface RecitationPlayerBarProps {
  player: RecitationPlayer;
  /** Versanzahl der Sure (für „Vers 3 von 7“) */
  verseCount: number;
  /** Startvers, wenn aus dem Ruhezustand gestartet wird (z. B. der gewählte Vers) */
  startVerse?: number;
  /** Während einer Aufnahme ausgegraut */
  disabled?: boolean;
  /** Rezitator wählen */
  onChangeReciter: () => void;
  /** Leiser Hinweis unter der Leiste, solange nichts läuft (z. B. „Tippe auf ein Wort …“) */
  idleHint?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Abspiel-Leiste: grüner Knopf, Scheich und Vers, daneben
 * leise Pillen für „Vers wiederholen“, Tempo und Schließen. Ohne eigene Karte – sie sitzt
 * im unteren Blatt der Sure. Nur Theme-Farben und -Schriften, alles ≥ 44 pt antippbar.
 */
export function RecitationPlayerBar({ player, verseCount, startVerse, disabled, onChangeReciter, idleHint, style }: RecitationPlayerBarProps) {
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
  const repeating = player.repeatVerse !== null;

  return (
    <View style={[{ opacity: disabled ? 0.5 : 1 }, style]}>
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
            {
              backgroundColor: c.accent,
              opacity: pressed ? 0.85 : 1,
              borderRadius: t.radius.md,
            },
          ]}>
          {loading ? (
            <ActivityIndicator color={c.onAccent} />
          ) : (
            <PlayPauseGlyph playing={playing} color={c.onAccent} />
          )}
        </Pressable>

        <Pressable
          onPress={onChangeReciter}
          disabled={disabled}
          style={({ pressed }) => [styles.texts, { opacity: pressed ? 0.6 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel={`${reciterLabel(player.reciter)}, ${status}`}
          accessibilityHint="Anderen Rezitator wählen">
          <View style={styles.name}>
            <Text style={[t.type.headline, styles.nameText, { color: c.ink }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
              {active ? reciterShortLabel(player.reciter) : reciterLabel(player.reciter)}
            </Text>
            <Icon name="chevronRight" size={16} color={c.inkMuted} />
          </View>
          <Text
            style={[t.type.subhead, { color: playing ? c.accent : c.inkMuted, fontFamily: playing ? t.fonts.bold : t.fonts.regular }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.4}>
            {status}
          </Text>
        </Pressable>

        {active ? (
          <>
            <Pressable
              onPress={player.toggleRepeatVerse}
              disabled={disabled}
              hitSlop={2}
              accessibilityRole="switch"
              accessibilityLabel="Vers wiederholen"
              accessibilityState={{ checked: repeating, disabled: !!disabled }}
              style={({ pressed }) => [
                styles.smallButton,
                {
                  backgroundColor: repeating ? c.accentSoft : 'transparent',
                  borderRadius: t.radius.md,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}>
              <AudioIcon name="repeat" size={20} color={repeating ? c.accent : c.ink} />
            </Pressable>
            <Pressable
              onPress={player.cycleRate}
              disabled={disabled}
              hitSlop={2}
              accessibilityRole="button"
              accessibilityLabel={`Geschwindigkeit ${formatRate(player.rate)}`}
              accessibilityHint="Wechselt zwischen langsamer, normaler und schnellerer Wiedergabe"
              style={({ pressed }) => [
                styles.smallButton,
                {
                  backgroundColor: player.rate === 1 ? 'transparent' : c.accentSoft,
                  borderRadius: t.radius.md,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}>
              <Text
                style={[t.type.caption, { color: player.rate === 1 ? c.ink : c.accent, fontVariant: ['tabular-nums'] }]}
                maxFontSizeMultiplier={1.3}>
                {formatRate(player.rate)}
              </Text>
            </Pressable>
            <Pressable
              onPress={player.stop}
              accessibilityRole="button"
              accessibilityLabel="Wiedergabe beenden"
              hitSlop={{ left: 4, right: 8, top: 2, bottom: 2 }}
              style={({ pressed }) => [styles.closeButton, { opacity: pressed ? 0.6 : 1 }]}>
              <AudioIcon name="close" size={18} color={c.inkMuted} />
            </Pressable>
          </>
        ) : null}
      </View>

      {message ? (
        <Pressable onPress={player.clearMessages} accessibilityRole="button" accessibilityHint="Hinweis schließen">
          <Text
            style={[t.type.footnote, { color: player.error ? c.wrong : c.inkMuted, marginTop: t.space.xs }]}
            accessibilityLiveRegion="polite"
            maxFontSizeMultiplier={1.4}>
            {message}
          </Text>
        </Pressable>
      ) : active ? (
        player.followAlong ? (
          <Text style={[t.type.footnote, { color: c.inkMuted, marginTop: t.space.xs }]} maxFontSizeMultiplier={1.4}>
            {TIMING_NOTE}
          </Text>
        ) : null
      ) : idleHint ? (
        <Text style={[t.type.footnote, { color: c.inkMuted, marginTop: t.space.xs }]} maxFontSizeMultiplier={1.4}>
          {idleHint}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Play/Pause gefüllt: auf iOS als SF Symbol, sonst gezeichnet (Material Symbols gibt es auf
 * Android/Web nur als Umriss – das wirkte unruhig).
 */
function PlayPauseGlyph({ playing, color }: { playing: boolean; color: string }) {
  if (Platform.OS === 'ios') {
    return <AudioIcon name={playing ? 'pause' : 'play'} size={24} color={color} style={playing ? undefined : styles.playNudge} />;
  }
  if (playing) {
    return (
      <View style={styles.pauseGlyph}>
        <View style={[styles.pauseBar, { backgroundColor: color }]} />
        <View style={[styles.pauseBar, { backgroundColor: color }]} />
      </View>
    );
  }
  return <View style={[styles.playTriangle, { borderLeftColor: color }]} />;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playButton: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Das Dreieck optisch mittig setzen */
  playNudge: {
    marginLeft: 3,
  },
  playTriangle: {
    width: 0,
    height: 0,
    marginLeft: 5,
    borderLeftWidth: 19,
    borderTopWidth: 11,
    borderBottomWidth: 11,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  pauseGlyph: {
    flexDirection: 'row',
    gap: 6,
  },
  pauseBar: {
    width: 6,
    height: 20,
    borderRadius: 2,
  },
  texts: {
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
  },
  name: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  nameText: {
    flexShrink: 1,
  },
  smallButton: {
    minWidth: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  closeButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

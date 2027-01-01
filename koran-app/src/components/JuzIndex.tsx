import { useRef, useState } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';

import { JUZ_COUNT } from '@/quran/pages';
import { useTheme } from '@/theme';

/** Leiste am rechten Rand: antippen oder mit dem Finger entlangfahren springt zum Juz. */
export function JuzIndex({ onJump }: { onJump: (juz: number) => void }) {
  const t = useTheme();
  const box = useRef({ top: 0, height: 0 });
  const view = useRef<View>(null);
  const [touched, setTouched] = useState<number | null>(null);

  const jump = (e: GestureResponderEvent) => {
    const { top, height } = box.current;
    if (height <= 0) return;
    const juz = Math.min(JUZ_COUNT, Math.max(1, Math.ceil(((e.nativeEvent.pageY - top) / height) * JUZ_COUNT)));
    if (juz === touched) return;
    setTouched(juz);
    onJump(juz);
  };
  const end = () => setTouched(null);

  return (
    <View
      ref={view as never}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Juz wählen"
      onLayout={() =>
        (view.current as unknown as { measureInWindow(cb: (x: number, y: number, w: number, h: number) => void): void } | null)?.measureInWindow(
          (_x, top, _w, height) => (box.current = { top, height }),
        )
      }
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={jump}
      onResponderMove={jump}
      onResponderRelease={end}
      onResponderTerminate={end}
      style={styles.bar}>
      {Array.from({ length: JUZ_COUNT }, (_, i) => i + 1).map((juz) => (
        <View key={juz} style={styles.item} pointerEvents="none">
          <Text
            allowFontScaling={false}
            style={[styles.text, { color: juz === touched ? t.colors.ink : t.colors.accent, fontFamily: t.fonts.bold, fontSize: juz === touched ? 16 : 12.5 }]}>
            {juz}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    right: 0,
    top: 8,
    bottom: 8,
    width: 26,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontVariant: ['tabular-nums'],
  },
});

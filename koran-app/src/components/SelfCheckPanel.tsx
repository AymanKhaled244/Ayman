import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';
import { Button } from './Button';

interface SelfCheckPanelProps {
  startVerse: number;
  /** Vers, der gerade zum Nachsehen aufgedeckt wurde. */
  checkVerse: number | null;
  onKnew: (verse: number) => void;
  onAgain: (verse: number) => void;
  onHint: () => void;
  hintDisabled: boolean;
  /** Warum ohne Spracherkennung (z. B. Expo Go). */
  note?: string;
  /** Meldet, ob der Selbst-Prüf-Modus gerade sichtbar ist (Antippen deckt dann auf). */
  onActiveChange: (active: boolean) => void;
  /** Zurück zur Spracherkennung, falls sie verfügbar ist. */
  onUseSpeech?: () => void;
}

/** Auswendig lernen ohne Spracherkennung: aufsagen, aufdecken, ehrlich bewerten. */
export function SelfCheckPanel({
  startVerse,
  checkVerse,
  onKnew,
  onAgain,
  onHint,
  hintDisabled,
  note,
  onActiveChange,
  onUseSpeech,
}: SelfCheckPanelProps) {
  const t = useTheme();

  useEffect(() => {
    onActiveChange(true);
    return () => onActiveChange(false);
  }, [onActiveChange]);

  if (checkVerse !== null) {
    return (
      <View style={{ gap: t.space.sm }}>
        <Text style={[t.type.title3, { color: t.colors.ink }]} maxFontSizeMultiplier={1.5}>
          Vers {checkVerse}: Konntest du ihn?
        </Text>
        <Text style={[t.type.subhead, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.5}>
          Vergleiche ehrlich mit dem Text oben.
        </Text>
        <View style={[styles.row, { gap: t.space.sm }]}>
          <Button
            label="Nochmal"
            variant="secondary"
            icon="retry"
            onPress={() => onAgain(checkVerse)}
            accessibilityHint="Verdeckt den Vers wieder"
            style={styles.flex}
          />
          <Button
            label="Konnte ich"
            icon="check"
            onPress={() => onKnew(checkVerse)}
            accessibilityHint="Speichert den Vers als gelernt"
            style={styles.flex2}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: t.space.sm }}>
      <Text style={[t.type.headline, { color: t.colors.ink }]} maxFontSizeMultiplier={1.5}>
        Sag Vers {startVerse} auswendig auf.
      </Text>
      <Text style={[t.type.subhead, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.5}>
        Tippe ihn danach an, um nachzusehen.{note ? ` ${note}` : ''}
      </Text>
      <View style={[styles.row, { gap: t.space.sm }]}>
        <Button label="Tipp: nächstes Wort" variant="secondary" icon="hint" onPress={onHint} disabled={hintDisabled} style={styles.flex} />
      </View>
      {onUseSpeech ? <Button label="Mit Spracherkennung üben" variant="plain" onPress={onUseSpeech} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  flex: { flex: 1 },
  flex2: { flex: 1.4 },
});

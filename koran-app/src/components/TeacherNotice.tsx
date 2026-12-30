import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

/**
 * Pflicht-Hinweis der Quran Muaalem License 1.1, Abschnitt 2.1: vor der ersten Nutzung und dauerhaft in „Über die App“,
 * auf Deutsch und Arabisch, nie kleiner als normaler Text. Der Wortlaut darf nicht gekürzt werden.
 */
export const NOTICE_DE =
  'Dieser Koranlehrer ist ein Modell künstlicher Intelligenz, das Fehler machen kann. Er dient ausschließlich als Unterstützung und darf nicht als verlässlich angesehen werden. Er ersetzt keinen fachkundigen, autorisierten Lehrer, denn der Koran wird ausschließlich durch mündliche Überlieferung (Mushafahah) weitergegeben.';
export const NOTICE_AR =
  'هذا المعلّم القرآني نموذج ذكاء اصطناعي قد يخطئ؛ فهو للإعانة فقط ولا يُعتمد عليه، وليس بديلاً عن معلّمٍ مُتقِنٍ مُجاز؛ لأنّ القرآن لا يُؤخذ إلا بالمشافهة.';

export function TeacherNotice() {
  const t = useTheme();
  return (
    <View style={{ gap: t.space.sm }}>
      <Text style={[t.type.body, { color: t.colors.ink }]}>{NOTICE_DE}</Text>
      <Text
        style={[t.type.body, styles.arabic, { color: t.colors.ink, fontFamily: t.quran.fontFamily }]}
        accessibilityLabel={NOTICE_AR}
        accessibilityLanguage="ar">
        {NOTICE_AR}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Amiri braucht Größe und Zeilenhöhe, sonst stoßen die Vokalzeichen an.
  arabic: { writingDirection: 'rtl', textAlign: 'right', fontSize: 20, lineHeight: 42 },
});

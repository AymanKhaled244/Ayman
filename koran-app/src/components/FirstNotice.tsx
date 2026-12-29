import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

import { Button } from './Button';
import { Card } from './Card';
import { TeacherNotice } from './TeacherNotice';

/** Beim allerersten Start, vor allem anderen. */
export function FirstNotice({ onDone }: { onDone: () => void }) {
  const t = useTheme();
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: t.colors.bg }]}>
      <ScrollView contentContainerStyle={[styles.content, { padding: t.space.lg, gap: t.space.lg }]}>
        <View style={{ gap: t.space.sm }}>
          <Text style={[t.type.title2, { color: t.colors.ink }]} accessibilityRole="header">
            Bevor du anfängst
          </Text>
          <Text style={[t.type.body, { color: t.colors.inkMuted }]}>Diese App hört dir beim Rezitieren zu und gibt Hinweise. Bitte lies dazu kurz:</Text>
        </View>
        <Card>
          <TeacherNotice />
        </Card>
        <Button label="Verstanden" icon="forward" onPress={onDone} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center' },
});

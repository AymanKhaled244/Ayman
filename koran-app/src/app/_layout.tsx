import { AmiriQuran_400Regular } from '@expo-google-fonts/amiri-quran';
import { BricolageGrotesque_600SemiBold } from '@expo-google-fonts/bricolage-grotesque/600SemiBold';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_500Medium } from '@expo-google-fonts/figtree/500Medium';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { NotoKufiArabic_600SemiBold } from '@expo-google-fonts/noto-kufi-arabic/600SemiBold';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider, useRouter, type Theme as NavTheme } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo } from 'react';
import { Appearance, Platform, View } from 'react-native';

import { defaultTimingDeps, pruneTimingCache } from '@/audio';
import { FirstNotice } from '@/components/FirstNotice';
import { HeaderButton } from '@/components/HeaderButton';
import { deleteStrayRecordings } from '@/speech';
import { ProgressProvider, useProgress } from '@/state/progress';
import { SettingsProvider, useSettings } from '@/state/settings';
import { useTheme } from '@/theme';

// Splash stehen lassen, bis Schrift und Einstellungen geladen sind
// (ohne nativen Splash-Modul ein harmloser No-op).
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  // Nur die Stärken laden, die die App wirklich nutzt (Einzel-Importe statt ganzer Familien).
  const [fontsLoaded, fontError] = useFonts({
    AmiriQuran_400Regular,
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
    NotoKufiArabic_600SemiBold,
  });
  // Abgelaufene Zeitmarken fürs Mitlesen löschen (höchstens 7 Tage speichern – Quran-Foundation-Bedingungen).
  useEffect(() => {
    pruneTimingCache(defaultTimingDeps()).catch(() => undefined);
  }, []);
  useEffect(() => deleteStrayRecordings(), []);
  return (
    <SettingsProvider>
      <ProgressProvider>
        <AppShell fontsReady={fontsLoaded || !!fontError} />
      </ProgressProvider>
    </SettingsProvider>
  );
}

function CloseHeaderButton() {
  const router = useRouter();
  return (
    <HeaderButton
      label="Schließen"
      showLabel
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}

function AppShell({ fontsReady }: { fontsReady: boolean }) {
  const t = useTheme();
  const { settings, update, loaded: settingsLoaded } = useSettings();
  const { loaded: progressLoaded } = useProgress();
  const ready = fontsReady && settingsLoaded && progressLoaded;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // Hintergrund des Wurzel-Views (sichtbar bei Übergängen/Tastatur) passend färben.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(t.colors.bg).catch(() => {});
  }, [t.colors.bg]);

  // Native Elemente (Tastatur, Dialoge) folgen der gewählten Darstellung.
  useEffect(() => {
    if (Platform.OS === 'web' || typeof Appearance.setColorScheme !== 'function') return;
    try {
      Appearance.setColorScheme(settings.theme === 'system' ? 'unspecified' : settings.theme);
    } catch {
      // ältere Plattformen: ignorieren
    }
  }, [settings.theme]);

  const navTheme = useMemo<NavTheme>(() => {
    const base = t.scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark: t.scheme === 'dark',
      colors: {
        ...base.colors,
        primary: t.colors.accent,
        background: t.colors.bg,
        card: t.colors.dawn,
        text: t.colors.ink,
        border: t.colors.hairline,
        notification: t.colors.wrong,
      },
    };
  }, [t]);

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: t.colors.bg }} />;
  }

  // Die Lizenz der Aussprache-Modelle verlangt den Hinweis vor der ersten Nutzung der ganzen App, nicht erst vor dem Rezitieren.
  if (!settings.noticeSeen) {
    return (
      <>
        <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
        <FirstNotice onDone={() => update({ noticeSeen: true })} />
      </>
    );
  }

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          // Kopfzeile in Morgenröte: der Himmel (<Sky />) im Inhalt setzt den Verlauf nahtlos fort.
          headerStyle: { backgroundColor: t.colors.dawn },
          headerTintColor: t.colors.ink,
          headerTitleStyle: { color: t.colors.ink, fontFamily: t.fonts.semibold, fontSize: 17 },
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          contentStyle: { backgroundColor: t.colors.bg },
        }}>
        <Stack.Screen name="index" options={{ title: 'Suren', headerShown: false }} />
        <Stack.Screen name="surah/[id]" options={{ title: 'Sure' }} />
        <Stack.Screen name="settings" options={{ title: 'Einstellungen' }} />
        <Stack.Screen name="recordings" options={{ title: 'Meine Aufnahmen' }} />
        <Stack.Screen name="about" options={{ title: 'Über die App' }} />
        <Stack.Screen
          name="setup"
          options={{
            title: 'Spracherkennung',
            presentation: 'modal',
            headerRight: () => <CloseHeaderButton />,
          }}
        />
      </Stack>
    </ThemeProvider>
  );
}

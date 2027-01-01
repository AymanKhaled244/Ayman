import { AmiriQuran_400Regular } from '@expo-google-fonts/amiri-quran';
import { AlbertSans_400Regular } from '@expo-google-fonts/albert-sans/400Regular';
import { AlbertSans_600SemiBold } from '@expo-google-fonts/albert-sans/600SemiBold';
import { Amiri_700Bold } from '@expo-google-fonts/amiri/700Bold';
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
    AlbertSans_400Regular,
    AlbertSans_600SemiBold,
    Amiri_700Bold,
    HafsSmart: require('../../assets/fonts/HafsSmart_08.ttf') as number,
  });
  // Abgelaufene Wortzeiten löschen (Regeln je Quelle: src/audio/sources.ts).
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
        card: t.colors.band,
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
          headerStyle: { backgroundColor: t.colors.band },
          headerTintColor: t.colors.onBand,
          headerTitleStyle: { color: t.colors.onBand, fontFamily: t.fonts.bold, fontSize: 18 },
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          contentStyle: { backgroundColor: t.colors.bg },
        }}>
        <Stack.Screen name="index" options={{ title: 'Suren', headerShown: false }} />
        <Stack.Screen name="surah/[id]" options={{ title: 'Sure', headerShown: false }} />
        <Stack.Screen name="settings" options={{ title: 'Einstellungen' }} />
        <Stack.Screen
          name="reciters"
          options={{ title: 'Rezitator', presentation: 'modal', headerRight: () => <CloseHeaderButton /> }}
        />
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

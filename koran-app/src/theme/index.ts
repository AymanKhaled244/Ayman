import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react';
import { PixelRatio, useColorScheme } from 'react-native';

import { useSettings } from '@/state/settings';
import type { ThemePreference } from '@/types';
import {
  QURAN_BASE_SIZE,
  QURAN_FONT,
  QURAN_LINE_HEIGHT,
  TOUCH,
  darkPalette,
  fonts,
  lightPalette,
  radius,
  space,
  type,
  type Palette,
} from './tokens';

export * from './tokens';

export type Scheme = 'light' | 'dark';

export interface Theme {
  scheme: Scheme;
  colors: Palette;
  fonts: typeof fonts;
  space: typeof space;
  radius: typeof radius;
  type: typeof type;
  touch: number;
  quran: {
    fontFamily: string;
    fontSize: number;
    lineHeight: number;
    fontScale: number;
  };
}

export function resolveScheme(pref: ThemePreference, system: string | null | undefined): Scheme {
  if (pref === 'light' || pref === 'dark') return pref;
  return system === 'dark' ? 'dark' : 'light';
}

export function quranMetrics(fontScale: number, multiplier = 1) {
  const fontSize = Math.round(QURAN_BASE_SIZE * fontScale * multiplier);
  return {
    fontFamily: QURAN_FONT,
    fontSize,
    lineHeight: Math.round(fontSize * QURAN_LINE_HEIGHT),
    fontScale,
  };
}

/** So weit reichen die tiefsten Kasra-Zeichen der Koran-Schrift unter ihre Zeile (am ganzen Text gemessen). */
export function quranOverhang(fontSize: number): number {
  return Math.ceil(fontSize * 0.56 * Math.min(PixelRatio.getFontScale(), 1.4));
}

const OnInk = createContext(false);

/** Alles darin steht auf schwarzer Tinte, auch bei heller Darstellung: die Leiste unten. */
export function InkTheme({ children }: { children: ReactNode }) {
  return createElement(OnInk.Provider, { value: true }, children);
}

/** Aktuelles Farbschema (Einstellung oder System) plus Schriftmaße. */
export function useTheme(): Theme {
  const { settings } = useSettings();
  const system = useColorScheme();
  const onInk = useContext(OnInk);
  const scheme = onInk ? 'dark' : resolveScheme(settings.theme, system);
  const fontScale = settings.fontScale;
  return useMemo(() => {
    const colors = scheme === 'dark' ? darkPalette : lightPalette;
    return {
      scheme,
      colors,
      fonts,
      space,
      radius,
      type,
      touch: TOUCH,
      quran: quranMetrics(fontScale),
    };
  }, [scheme, fontScale]);
}

import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { useSettings } from '@/state/settings';
import type { ThemePreference } from '@/types';
import {
  QURAN_BASE_SIZE,
  QURAN_FONT,
  QURAN_LINE_HEIGHT,
  TOUCH,
  darkElevation,
  darkPalette,
  fonts,
  lightElevation,
  lightPalette,
  radius,
  skyGradient,
  space,
  sunGlow,
  type,
  type Elevation,
  type Palette,
} from './tokens';

export * from './tokens';

export type Scheme = 'light' | 'dark';

export interface Theme {
  scheme: Scheme;
  colors: Palette;
  elevation: Elevation;
  fonts: typeof fonts;
  /** CSS-Verläufe für `backgroundImage` (Himmel, Sonne). */
  gradients: { sky: string; sun: string };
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

/** Aktuelles Farbschema (Einstellung oder System) plus Schriftmaße. */
export function useTheme(): Theme {
  const { settings } = useSettings();
  const system = useColorScheme();
  const scheme = resolveScheme(settings.theme, system);
  const fontScale = settings.fontScale;
  return useMemo(() => {
    const colors = scheme === 'dark' ? darkPalette : lightPalette;
    return {
      scheme,
      colors,
      elevation: scheme === 'dark' ? darkElevation : lightElevation,
      fonts,
      gradients: { sky: skyGradient(colors), sun: sunGlow(colors, scheme) },
      space,
      radius,
      type,
      touch: TOUCH,
      quran: quranMetrics(fontScale),
    };
  }, [scheme, fontScale]);
}

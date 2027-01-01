/**
 * Gestaltung „Papier und Grün“ (DESIGN.md): beiges Papier, tiefes Grün für Schrift und Knöpfe. Rot steht nur für
 * Aufnahme und Fehler, Marineblau nur für „Aussprache prüfen“. Bewusst kein Türkis/Petrol, kein Gelb, kein Schwarz.
 *
 * Wort-Status immer in Farbe und Form (`WordDot`). Alle Textfarben erfüllen WCAG AA (≥ 4,5 : 1) auf ihrem Untergrund.
 */

export interface Palette {
  /** Seite */
  bg: string;
  /** Flächen auf der Seite (hell gleich der Seite) */
  surface: string;
  /** Gedrückt, Schiene */
  sunken: string;
  hairline: string;
  /** Haupttext */
  ink: string;
  inkMuted: string;
  /** nur groß oder dekorativ */
  inkFaint: string;
  /** Hauptknopf, Auswahl, Links */
  accent: string;
  onAccent: string;
  /** Salbei: zweite Knöpfe, gerade klingendes Wort */
  accentSoft: string;
  onAccentSoft: string;
  /** Kopf jeder Seite und die Leiste unten */
  band: string;
  onBand: string;
  onBandMuted: string;
  /** Verszeichen im Text */
  ornament: string;
  /** gewählter Vers */
  highlight: string;
  /** Wort-Status */
  correct: string;
  wrong: string;
  missing: string;
  /** Aussprache prüfen */
  vowel: string;
  /** Aufnahme-Knopf, der rote Punkt */
  recording: string;
  onRecording: string;
}

export const lightPalette: Palette = {
  bg: '#F6F0E3',
  surface: '#F6F0E3',
  sunken: '#ECE3CF',
  hairline: '#D2C5A7',
  ink: '#1E2A24',
  inkMuted: '#565C4F',
  inkFaint: '#8C8C77',
  accent: '#24483A',
  onAccent: '#F6EFDF',
  accentSoft: '#CFDBC5',
  onAccentSoft: '#24483A',
  band: '#E6DAC0',
  onBand: '#24483A',
  onBandMuted: '#4A574C',
  ornament: '#5F6555',
  highlight: '#E9E9D5',
  correct: '#2A6644',
  wrong: '#A83024',
  missing: '#775013',
  vowel: '#24406E',
  recording: '#A83024',
  onRecording: '#FFFFFF',
};

export const darkPalette: Palette = {
  bg: '#131B16',
  surface: '#131B16',
  sunken: '#26352C',
  hairline: '#304036',
  ink: '#EDE5D3',
  inkMuted: '#A9B2A2',
  inkFaint: '#6F7B70',
  accent: '#E4D5B2',
  onAccent: '#1B2A21',
  accentSoft: '#2B4336',
  onAccentSoft: '#E4D5B2',
  band: '#1C2A22',
  onBand: '#E4D5B2',
  onBandMuted: '#A9B2A2',
  ornament: '#A9B2A2',
  highlight: '#1E2C23',
  correct: '#8CCBA1',
  wrong: '#F28C7D',
  missing: '#DFB56D',
  vowel: '#AEC2EE',
  recording: '#A83024',
  onRecording: '#FFFFFF',
};

/** 4-pt-Raster */
export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 11,
  md: 14,
} as const;

/** Mindestgröße für alles Antippbare (pt). */
export const TOUCH = 48;

/**
 * Schriften (SIL Open Font License, über @expo-google-fonts geladen): Albert Sans für alles Lateinische, Amiri Bold für
 * die Suren-Namen (dieselbe Hand wie der Koran-Text). `fontWeight` wird bei diesen Schriften nicht gesetzt.
 */
export const fonts = {
  regular: 'AlbertSans_400Regular',
  bold: 'AlbertSans_600SemiBold',
  arabic: 'Amiri_700Bold',
  /** Schrift des gedruckten Madina-Mushaf; nur für `src/quran/mushaf.ts` */
  mushaf: 'HafsSmart',
} as const;

/**
 * Schriftstile. Grundschrift 17 pt, nichts unter 14 pt.
 * Folgt Dynamic Type (allowFontScaling bleibt an), mit Obergrenzen je Stil.
 */
export const type = {
  title: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 36, letterSpacing: -0.4 },
  title2: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 31, letterSpacing: -0.3 },
  title3: { fontFamily: fonts.bold, fontSize: 21, lineHeight: 26, letterSpacing: -0.2 },
  headline: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 23 },
  body: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 25 },
  callout: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  subhead: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  footnote: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 19 },
  caption: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
} as const;

/** Farbe mit Deckkraft: alpha('#CC2D1A', 0.2). */
export function alpha(hex: string, a: number): string {
  const h = hex.replace('#', '');
  return `rgba(${[0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')}, ${a})`;
}

export const QURAN_FONT = 'AmiriQuran_400Regular';
/** Koran-Schrift: Grundgröße in pt, wird mit Settings.fontScale multipliziert. */
export const QURAN_BASE_SIZE = 30;
/** Zeilenhöhe relativ zur Schriftgröße – Amiri Quran braucht viel Luft für Zeichen. */
export const QURAN_LINE_HEIGHT = 2.0;

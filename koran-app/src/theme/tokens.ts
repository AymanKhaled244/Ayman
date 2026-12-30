/**
 * Gestaltung „Rote Punkte“ (DESIGN.md): schwarze Tinte auf Weiß, Safran als einzige große Farbfläche und farbige
 * Tinten-Punkte als Rückmeldung am Wort, wie die Lesezeichen in den ältesten Koran-Handschriften. Bewusst kein Türkis/Petrol.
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
  /** Tinte: Haupttext, kräftige Linien */
  ink: string;
  inkMuted: string;
  /** nur groß oder dekorativ */
  inkFaint: string;
  /** Hauptknopf, Auswahl, Links (hell Tinte, auf Schwarz Safran) */
  accent: string;
  onAccent: string;
  /** Safran-Fläche: zweite Knöpfe, gerade klingendes Wort */
  accentSoft: string;
  onAccentSoft: string;
  /** Kopf jeder Seite */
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
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  sunken: '#F1EDE6',
  hairline: '#E4DFD7',
  ink: '#17130F', //           18,5 : 1 auf Weiß, 10,6 : 1 auf Safran
  inkMuted: '#5F574D', //      7,1 : 1
  inkFaint: '#8F8678',
  accent: '#17130F',
  onAccent: '#FFFFFF',
  accentSoft: '#F5BC24',
  onAccentSoft: '#17130F',
  band: '#F5BC24',
  onBand: '#17130F',
  onBandMuted: '#4C3A08', //   6,3 : 1 auf Safran
  ornament: '#5F574D',
  highlight: '#FFF4D6',
  correct: '#0E7347', //       5,9 : 1
  wrong: '#CC2D1A', //         5,3 : 1
  missing: '#8A5600', //       6,2 : 1
  vowel: '#2747B5', //         7,9 : 1
  recording: '#CC2D1A',
  onRecording: '#FFFFFF',
};

/** Nacht, und immer die Leiste unten (`InkTheme`). */
export const darkPalette: Palette = {
  bg: '#15120E',
  surface: '#15120E',
  sunken: '#2A241C',
  hairline: '#3A342C',
  ink: '#F3EDE2', //           16 : 1
  inkMuted: '#B3AA9C', //      8,1 : 1
  inkFaint: '#7D7467',
  accent: '#F5BC24', //        10,8 : 1
  onAccent: '#17130F',
  accentSoft: '#3D3212',
  onAccentSoft: '#F5BC24', //  7,3 : 1
  band: '#211C16',
  onBand: '#F5BC24', //        9,7 : 1
  onBandMuted: '#B3AA9C',
  ornament: '#B3AA9C',
  highlight: '#2A2314',
  correct: '#6FCF9B', //       9,8 : 1
  wrong: '#FF7A66', //         7,3 : 1
  missing: '#E9B44C', //       9,9 : 1
  vowel: '#9DB4FF', //         9,3 : 1
  recording: '#CC2D1A',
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

/** Fast eckig: Flächen statt Karten. */
export const radius = {
  sm: 3,
  md: 6,
} as const;

/** Mindestgröße für alles Antippbare (pt). */
export const TOUCH = 48;

/**
 * Schriften (SIL Open Font License, über @expo-google-fonts geladen): Atkinson Hyperlegible Next für alles Lateinische
 * (für gute Lesbarkeit entworfen), Reem Kufi nur für große Suren-Namen. `fontWeight` wird bei diesen Schriften nicht gesetzt.
 */
export const fonts = {
  regular: 'AtkinsonHyperlegibleNext_400Regular',
  bold: 'AtkinsonHyperlegibleNext_700Bold',
  arabic: 'ReemKufi_600SemiBold',
} as const;

/**
 * Schriftstile. Grundschrift 17 pt, nichts unter 14 pt.
 * Folgt Dynamic Type (allowFontScaling bleibt an), mit Obergrenzen je Stil.
 */
export const type = {
  title: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 36, letterSpacing: -0.7 },
  title2: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 31, letterSpacing: -0.4 },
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

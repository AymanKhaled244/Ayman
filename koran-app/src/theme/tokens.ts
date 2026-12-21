/**
 * Gestaltung „Gedruckter Mushaf“: warmes Papier, tiefe Tinte, ein ruhiges Grün
 * (wie ein Mushaf-Einband) als einzige Akzentfarbe. Gold nur als feine Zierlinie.
 * Bewusst kein Türkis/Petrol.
 */

export interface Palette {
  /** Seitenhintergrund (Papier) */
  bg: string;
  /** Karten, Leisten – etwas heller als das Papier */
  surface: string;
  /** Vertiefte Flächen: Eingabefeld, Segment-Hintergrund, Fortschrittsschiene */
  sunken: string;
  /** Haarlinien */
  hairline: string;
  /** Haupttext (Tinte) */
  ink: string;
  /** Zweittext */
  inkMuted: string;
  /** Platzhalter, sehr leise Hinweise (nur groß oder dekorativ) */
  inkFaint: string;
  /** Akzent: Knöpfe, Auswahl, Links */
  accent: string;
  /** Text/Icon auf Akzentfläche */
  onAccent: string;
  /** Zarter Akzent-Hintergrund (ausgewählte Segmente, Hinweise) */
  accentSoft: string;
  /** Gold für Ornamente (Sternmedaillon, Verszeichen) */
  gold: string;
  /** Markierung des gewählten Verses */
  highlight: string;
  /** Wort-Status */
  correct: string;
  wrong: string;
  wrongSoft: string;
  missing: string;
  /** Verdecktes Wort (Auswendig) */
  hiddenPill: string;
  /** Aufnahme läuft */
  recording: string;
  /** Stopp-Symbol auf dem roten Aufnahmeknopf */
  onRecording: string;
  /** Schatten-Farbe */
  shadow: string;
}

export const lightPalette: Palette = {
  bg: '#F6F0E1',
  surface: '#FCF8EE',
  sunken: '#ECE3CF',
  hairline: '#DFD3BA',
  ink: '#1E1913',
  inkMuted: '#5C5243',
  inkFaint: '#8C8170',
  accent: '#2B5B3F',
  onAccent: '#FBF7EC',
  accentSoft: '#E1E8D9',
  gold: '#A9873F',
  highlight: '#EFE2BE',
  correct: '#2E7244',
  wrong: '#B42318',
  wrongSoft: '#F6D5CF',
  missing: '#8F5400',
  hiddenPill: '#E2D6BD',
  recording: '#B42318',
  onRecording: '#FFFFFF',
  shadow: '#3B2E17',
};

export const darkPalette: Palette = {
  bg: '#14120E',
  surface: '#1D1A15',
  sunken: '#27231C',
  hairline: '#3A3429',
  ink: '#EEE6D5',
  inkMuted: '#B6AB94',
  inkFaint: '#857B69',
  accent: '#8FBF9B',
  onAccent: '#0F1A12',
  accentSoft: '#233328',
  gold: '#C8A764',
  highlight: '#2E2819',
  correct: '#86C996',
  wrong: '#FF8A7A',
  wrongSoft: '#4A1F1A',
  missing: '#F0B55A',
  hiddenPill: '#302A21',
  recording: '#FF6B5A',
  onRecording: '#2A0E0A',
  shadow: '#000000',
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
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

/** Mindestgröße für alles Antippbare (pt). */
export const TOUCH = 48;

/**
 * UI-Schrift = Systemschrift (SF Pro). Grundschrift 17 pt, nichts unter 13 pt.
 * Folgt Dynamic Type (allowFontScaling bleibt an), mit Obergrenzen je Stil.
 */
export const type = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700' as const, letterSpacing: 0.2 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700' as const },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '600' as const },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600' as const },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' as const },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400' as const },
  callout: { fontSize: 16, lineHeight: 22, fontWeight: '400' as const },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400' as const },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  caption: { fontSize: 13, lineHeight: 16, fontWeight: '500' as const, letterSpacing: 0.3 },
} as const;

export const QURAN_FONT = 'AmiriQuran_400Regular';
/** Koran-Schrift: Grundgröße in pt, wird mit Settings.fontScale multipliziert. */
export const QURAN_BASE_SIZE = 30;
/** Zeilenhöhe relativ zur Schriftgröße – Amiri Quran braucht viel Luft für Zeichen. */
export const QURAN_LINE_HEIGHT = 2.0;

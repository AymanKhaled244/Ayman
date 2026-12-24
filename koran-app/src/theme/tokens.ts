/**
 * Gestaltung „Morgenlicht“: die erste helle Stunde nach dem Fajr.
 * Porzellan-Grund, Tannentinte, ein frisches Smaragdgrün als einzige Akzentfarbe,
 * oben ein sanftes Morgenrot mit Sonnenschein. Nachts wird daraus Abendglut auf
 * tiefem Tannengrün. Bewusst kein Türkis/Petrol.
 *
 * Wort-Status bleibt eindeutig: richtig = Grün, falsch = Rot (durchgezogen
 * unterstrichen), fehlt = Bernstein (gepunktet). Alle Textfarben erfüllen
 * WCAG AA (≥ 4,5 : 1) auf ihrem Untergrund – siehe Kommentare.
 */

export interface Palette {
  /** Seitenhintergrund (Porzellan / Tannennacht) */
  bg: string;
  /** Karten, Blätter, Leisten */
  surface: string;
  /** Vertiefte Flächen: Eingabefeld, Segment-Hintergrund, Fortschrittsschiene */
  sunken: string;
  /** Haarlinien */
  hairline: string;
  /** Haupttext (Tannentinte) */
  ink: string;
  /** Zweittext */
  inkMuted: string;
  /** Platzhalter, sehr leise Hinweise (nur groß oder dekorativ) */
  inkFaint: string;
  /** Akzent (Smaragd): Knöpfe, Auswahl, Links */
  accent: string;
  /** Text/Icon auf Akzentfläche */
  onAccent: string;
  /** Zarter Akzent-Hintergrund (Nummern-Kacheln, Hinweise) */
  accentSoft: string;
  /** Ornament: Verszeichen im Text, feine Zierlinien */
  gold: string;
  /** Markierung des gewählten Verses (warmes Morgenlicht) */
  highlight: string;
  /** Wort-Status */
  correct: string;
  wrong: string;
  wrongSoft: string;
  missing: string;
  missingSoft: string;
  /** Aussprache prüfen */
  vowel: string;
  vowelSoft: string;
  /** Verdecktes Wort (Auswendig) */
  hiddenPill: string;
  /** Aufnahme läuft */
  recording: string;
  /** Stopp-Symbol auf dem roten Aufnahmeknopf */
  onRecording: string;
  /** Schatten-Farbe */
  shadow: string;
  /** Morgenröte oben (Himmel) – geht nach unten in `dawnEnd` und dann in `bg` über */
  dawn: string;
  dawnEnd: string;
  /** Sonne: Lichthof oben rechts im Himmel (nur dekorativ) */
  sun: string;
  /** Halbtransparente Fläche über dem Himmel (Segment-Schiene, runde Knöpfe) */
  glass: string;
}

export const lightPalette: Palette = {
  bg: '#F5F7F1', //            Porzellan
  surface: '#FFFFFF',
  sunken: '#EBEFE5',
  hairline: '#DCE3D5',
  ink: '#15231B', //           Tannentinte – 15,1 : 1 auf bg
  inkMuted: '#536158', //      6,0 : 1 auf bg, 5,3 : 1 auf Morgenröte
  inkFaint: '#7A877E', //      nur dekorativ / groß
  accent: '#1C7548', //        Smaragd – 5,7 : 1 auf Weiß, 4,9 : 1 auf accentSoft
  onAccent: '#FFFFFF', //      5,7 : 1
  accentSoft: '#E2F2E7',
  gold: '#6B7B70', //          Salbei-Ornament (4,5 : 1 auf Weiß) – kein Bernstein, damit nichts wie „fehlt“ aussieht
  highlight: '#FFF1DE', //     Morgenlicht auf dem gewählten Vers
  correct: '#1C7548', //       5,1 : 1 auch auf highlight
  wrong: '#C9271C', //         5,5 : 1 auf Weiß, 4,6 : 1 auf wrongSoft
  wrongSoft: '#FDE4E0',
  missing: '#985800', //       5,6 : 1 auf Weiß, 5,0 : 1 auf missingSoft
  missingSoft: '#FFEFD3',
  vowel: '#3D5BA9', //         6,4 : 1 auf Weiß, 5,3 : 1 auf vowelSoft
  vowelSoft: '#E3EAF9',
  hiddenPill: '#E1E7DA',
  recording: '#C9271C',
  onRecording: '#FFFFFF',
  shadow: '#28463A',
  dawn: '#FCE3C8', //          Morgenröte
  dawnEnd: '#FFF3E5',
  sun: '#F4B26B',
  glass: 'rgba(255,255,255,0.78)',
};

export const darkPalette: Palette = {
  bg: '#101813', //            Tannennacht
  surface: '#18221B',
  sunken: '#202C24',
  hairline: '#2C3A31',
  ink: '#EAF0E6', //           15,6 : 1 auf bg
  inkMuted: '#A9B5AC', //      8,5 : 1 auf bg, 6,5 : 1 auf Abendglut
  inkFaint: '#6F7D74',
  accent: '#5FC08A', //        7,3 : 1 auf surface
  onAccent: '#0B1A11', //      8,0 : 1
  accentSoft: '#1D3326', //    accent darauf 6,1 : 1
  gold: '#8FA295', //          6,1 : 1 auf surface
  highlight: '#2A241B', //     Glut auf dem gewählten Vers
  correct: '#6CCB95', //       8,3 : 1
  wrong: '#FF7468', //         6,2 : 1 auf surface, 5,7 : 1 auf wrongSoft
  wrongSoft: '#3D1E1B',
  missing: '#F2B550', //       9,0 : 1 auf surface, 7,6 : 1 auf missingSoft
  missingSoft: '#3A2A12',
  vowel: '#9DB8FF', //         8,4 : 1 auf surface, 7,3 : 1 auf vowelSoft
  vowelSoft: '#1F2A45',
  hiddenPill: '#26332A',
  recording: '#FF6B5E',
  onRecording: '#2A0E0A',
  shadow: '#000000',
  dawn: '#3A2A1E', //          Abendglut
  dawnEnd: '#1A1C16',
  sun: '#C9824A',
  glass: 'rgba(32,44,36,0.72)',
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

/** Runde, weiche Formen – Karten 24, Kacheln 14, Knöpfe als Pille. */
export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 26,
  pill: 999,
} as const;

/** Mindestgröße für alles Antippbare (pt). */
export const TOUCH = 48;

/**
 * Schriften (alle SIL Open Font License, über @expo-google-fonts geladen):
 * - Titel: Bricolage Grotesque – nur Überschriften
 * - Text: Figtree
 * - Sure-Namen: Noto Kufi Arabic
 * Jede Stärke ist eine eigene Familie; `fontWeight` wird bei diesen Schriften nicht gesetzt.
 */
export const fonts = {
  display: 'BricolageGrotesque_700Bold',
  displaySemi: 'BricolageGrotesque_600SemiBold',
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semibold: 'Figtree_600SemiBold',
  bold: 'Figtree_700Bold',
  arabic: 'NotoKufiArabic_600SemiBold',
} as const;

/**
 * Schriftstile. Grundschrift 17 pt, nichts unter 13 pt.
 * Folgt Dynamic Type (allowFontScaling bleibt an), mit Obergrenzen je Stil.
 */
export const type = {
  largeTitle: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.7 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  title2: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.25 },
  title3: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 26 },
  headline: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 24 },
  callout: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  subhead: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 20 },
  footnote: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 16, letterSpacing: 0.2 },
} as const;

/** Weiche, leicht grün getönte Schatten (hell) bzw. dunkle Tiefe (nachts). */
export interface Elevation {
  /** Karten auf dem Grund */
  card: string;
  /** Hervorgehobene Karte (Weiterlesen, Ergebnis) */
  raised: string;
  /** Unteres Blatt (Aufnahme-Dock) – Schatten nach oben */
  dock: string;
  /** Hauptknopf / Mikrofon */
  button: string;
}

export const lightElevation: Elevation = {
  card: '0px 1px 2px rgba(40, 70, 50, 0.07)',
  raised: '0px 12px 30px -16px rgba(40, 70, 50, 0.32), 0px 1px 2px rgba(40, 70, 50, 0.06)',
  dock: '0px -10px 30px -16px rgba(40, 70, 50, 0.30)',
  button: '0px 12px 24px -10px rgba(28, 117, 72, 0.55)',
};

export const darkElevation: Elevation = {
  card: '0px 1px 2px rgba(0, 0, 0, 0.35)',
  raised: '0px 14px 30px -14px rgba(0, 0, 0, 0.65)',
  dock: '0px -12px 30px -14px rgba(0, 0, 0, 0.7)',
  button: '0px 12px 24px -10px rgba(0, 0, 0, 0.7)',
};

/** Himmelsverlauf: Morgenröte → helles Licht → Grund. */
export function skyGradient(c: Palette): string {
  return `linear-gradient(180deg, ${c.dawn} 0%, ${c.dawnEnd} 58%, ${c.bg} 100%)`;
}

/** Sonne: weicher Lichthof (nur Dekoration). */
export function sunGlow(c: Palette, scheme: 'light' | 'dark'): string {
  const a = scheme === 'dark' ? [0.32, 0.1] : [0.55, 0.18];
  const rgb = hexToRgb(c.sun);
  return `radial-gradient(closest-side, rgba(${rgb}, ${a[0]}) 0%, rgba(${rgb}, ${a[1]}) 60%, rgba(${rgb}, 0) 100%)`;
}

/** Farbe mit Deckkraft, z. B. für weiche Lichthöfe: alpha('#1C7548', 0.2). */
export function alpha(hex: string, a: number): string {
  return `rgba(${hexToRgb(hex)}, ${a})`;
}

function hexToRgb(hex: string): string {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ');
}

export const QURAN_FONT = 'AmiriQuran_400Regular';
/** Koran-Schrift: Grundgröße in pt, wird mit Settings.fontScale multipliziert. */
export const QURAN_BASE_SIZE = 30;
/** Zeilenhöhe relativ zur Schriftgröße – Amiri Quran braucht viel Luft für Zeichen. */
export const QURAN_LINE_HEIGHT = 2.0;

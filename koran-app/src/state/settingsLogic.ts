import { DEFAULT_RECITER_ID, isReciterId } from '@/audio/reciters';
import type { MistakeSound, Settings, Strictness, ThemePreference } from '@/types';

/** AsyncStorage-Schlüssel für die Einstellungen. */
export const SETTINGS_KEY = 'settings.v1';

export const FONT_SCALE_MIN = 0.8;
export const FONT_SCALE_MAX = 2.0;
export const FONT_SCALE_STEP = 0.1;

export const DEFAULT_SETTINGS: Settings = {
  fontScale: 1.0,
  theme: 'light', // Ayman: Hell ist Standard, Dunkel/System wählbar
  liveFeedback: true,
  strictness: 'normal',
  sounds: true,
  haptics: true,
  mistakeSound: 1,
  saveRecordings: true,
  reciterId: DEFAULT_RECITER_ID,
};

export const MISTAKE_SOUNDS: readonly MistakeSound[] = [1, 2, 3];

export function isMistakeSound(value: unknown): value is MistakeSound {
  return typeof value === 'number' && (MISTAKE_SOUNDS as readonly number[]).includes(value);
}

function isStrictness(value: unknown): value is Strictness {
  return value === 'normal' || value === 'strict';
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

const THEMES: readonly ThemePreference[] = ['system', 'light', 'dark'];

/** Begrenzt den Schriftfaktor auf 0.8–2.0 und rundet auf eine Nachkommastelle. */
export function clampFontScale(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_SETTINGS.fontScale;
  const clamped = Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, value));
  return Math.round(clamped * 10) / 10;
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value);
}

/** Liest gespeicherte Einstellungen robust ein; Unbekanntes fällt auf Standardwerte zurück. */
export function parseSettings(raw: string | null | undefined): Settings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object') return { ...DEFAULT_SETTINGS };
    const obj = data as Record<string, unknown>;
    return {
      fontScale:
        typeof obj.fontScale === 'number' ? clampFontScale(obj.fontScale) : DEFAULT_SETTINGS.fontScale,
      theme: isThemePreference(obj.theme) ? obj.theme : DEFAULT_SETTINGS.theme,
      // Ältere gespeicherte Einstellungen (nur fontScale/theme) → Standardwerte.
      liveFeedback: bool(obj.liveFeedback, DEFAULT_SETTINGS.liveFeedback),
      strictness: isStrictness(obj.strictness) ? obj.strictness : DEFAULT_SETTINGS.strictness,
      sounds: bool(obj.sounds, DEFAULT_SETTINGS.sounds),
      haptics: bool(obj.haptics, DEFAULT_SETTINGS.haptics),
      mistakeSound: isMistakeSound(obj.mistakeSound) ? obj.mistakeSound : DEFAULT_SETTINGS.mistakeSound,
      saveRecordings: bool(obj.saveRecordings, DEFAULT_SETTINGS.saveRecordings),
      // Ältere Einstellungen ohne Rezitator (oder ein entfernter Rezitator) → Standard.
      reciterId: isReciterId(obj.reciterId) ? obj.reciterId : DEFAULT_SETTINGS.reciterId,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Übernimmt eine Teil-Änderung und hält dabei alle Grenzen ein. */
export function mergeSettings(current: Settings, patch: Partial<Settings>): Settings {
  const next: Settings = { ...current };
  if (patch.fontScale !== undefined) next.fontScale = clampFontScale(patch.fontScale);
  if (patch.theme !== undefined && isThemePreference(patch.theme)) next.theme = patch.theme;
  if (typeof patch.liveFeedback === 'boolean') next.liveFeedback = patch.liveFeedback;
  if (isStrictness(patch.strictness)) next.strictness = patch.strictness;
  if (typeof patch.sounds === 'boolean') next.sounds = patch.sounds;
  if (typeof patch.haptics === 'boolean') next.haptics = patch.haptics;
  if (isMistakeSound(patch.mistakeSound)) next.mistakeSound = patch.mistakeSound;
  if (typeof patch.saveRecordings === 'boolean') next.saveRecordings = patch.saveRecordings;
  if (isReciterId(patch.reciterId)) next.reciterId = patch.reciterId;
  return next;
}

/** Inhaltlich gleich? (Dann nichts speichern/neu zeichnen.) */
export function sameSettings(a: Settings, b: Settings): boolean {
  return (
    a.fontScale === b.fontScale &&
    a.theme === b.theme &&
    a.liveFeedback === b.liveFeedback &&
    a.strictness === b.strictness &&
    a.sounds === b.sounds &&
    a.haptics === b.haptics &&
    a.mistakeSound === b.mistakeSound &&
    a.saveRecordings === b.saveRecordings &&
    a.reciterId === b.reciterId
  );
}

export function serializeSettings(settings: Settings): string {
  return JSON.stringify({
    fontScale: settings.fontScale,
    theme: settings.theme,
    liveFeedback: settings.liveFeedback,
    strictness: settings.strictness,
    sounds: settings.sounds,
    haptics: settings.haptics,
    mistakeSound: settings.mistakeSound,
    saveRecordings: settings.saveRecordings,
    reciterId: settings.reciterId,
  });
}

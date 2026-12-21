import type { Settings, ThemePreference } from '@/types';

/** AsyncStorage-Schlüssel für die Einstellungen. */
export const SETTINGS_KEY = 'settings.v1';

export const FONT_SCALE_MIN = 0.8;
export const FONT_SCALE_MAX = 2.0;
export const FONT_SCALE_STEP = 0.1;

export const DEFAULT_SETTINGS: Settings = {
  fontScale: 1.0,
  theme: 'system',
};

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
  return next;
}

export function serializeSettings(settings: Settings): string {
  return JSON.stringify({ fontScale: settings.fontScale, theme: settings.theme });
}

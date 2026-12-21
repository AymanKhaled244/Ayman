/// <reference types="jest" />
import {
  DEFAULT_SETTINGS,
  clampFontScale,
  mergeSettings,
  parseSettings,
  serializeSettings,
} from '../settingsLogic';

describe('clampFontScale', () => {
  it('keeps values inside 0.8–2.0', () => {
    expect(clampFontScale(1)).toBe(1);
    expect(clampFontScale(0.5)).toBe(0.8);
    expect(clampFontScale(3)).toBe(2);
  });

  it('rounds to one decimal so repeated 0.1 steps do not drift', () => {
    let v = 1;
    for (let i = 0; i < 7; i++) v = clampFontScale(v + 0.1);
    expect(v).toBe(1.7);
    expect(clampFontScale(1.2000000000000002)).toBe(1.2);
  });

  it('falls back to 1.0 for junk', () => {
    expect(clampFontScale(Number.NaN)).toBe(1);
    expect(clampFontScale(Infinity)).toBe(1);
  });
});

describe('parseSettings', () => {
  it('returns defaults for missing or broken data', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{oops')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('42')).toEqual(DEFAULT_SETTINGS);
  });

  it('reads valid values and clamps out-of-range ones', () => {
    expect(parseSettings('{"fontScale":1.5,"theme":"dark"}')).toEqual({ fontScale: 1.5, theme: 'dark' });
    expect(parseSettings('{"fontScale":9,"theme":"purple"}')).toEqual({ fontScale: 2, theme: 'system' });
  });

  it('round-trips through serializeSettings', () => {
    const s = { fontScale: 1.3, theme: 'light' as const };
    expect(parseSettings(serializeSettings(s))).toEqual(s);
  });
});

describe('mergeSettings', () => {
  it('applies a partial update with clamping', () => {
    expect(mergeSettings(DEFAULT_SETTINGS, { fontScale: 0.1 })).toEqual({ fontScale: 0.8, theme: 'system' });
    expect(mergeSettings(DEFAULT_SETTINGS, { theme: 'dark' })).toEqual({ fontScale: 1, theme: 'dark' });
  });

  it('does not mutate the input', () => {
    const current = { ...DEFAULT_SETTINGS };
    mergeSettings(current, { fontScale: 2 });
    expect(current).toEqual(DEFAULT_SETTINGS);
  });
});

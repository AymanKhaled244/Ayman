/// <reference types="jest" />
import {
  DEFAULT_SETTINGS,
  clampFontScale,
  mergeSettings,
  parseSettings,
  sameSettings,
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
    expect(parseSettings('{"fontScale":1.5,"theme":"dark"}')).toEqual({
      ...DEFAULT_SETTINGS,
      fontScale: 1.5,
      theme: 'dark',
    });
    expect(parseSettings('{"fontScale":9,"theme":"purple"}')).toEqual({
      ...DEFAULT_SETTINGS,
      fontScale: 2,
      theme: 'light',
    });
  });

  it('reads old settings.v1 (only fontScale/theme) with feedback defaults switched on', () => {
    const old = parseSettings('{"fontScale":1.2,"theme":"light"}');
    expect(old).toEqual({
      fontScale: 1.2,
      theme: 'light',
      liveFeedback: true,
      strictness: 'normal',
      sounds: true,
      haptics: true,
      mistakeSound: 1,
      saveRecordings: true,
      reciterId: 'alafasy',
    });
  });

  it('reads older settings without reciterId (migration) and rejects unknown reciters', () => {
    const before = '{"fontScale":1.1,"theme":"dark","liveFeedback":false,"sounds":true,"haptics":true,"mistakeSound":2}';
    expect(parseSettings(before)).toEqual({
      fontScale: 1.1,
      theme: 'dark',
      liveFeedback: false,
      strictness: 'normal',
      sounds: true,
      haptics: true,
      mistakeSound: 2,
      saveRecordings: true,
      reciterId: 'alafasy',
    });
    expect(parseSettings('{"reciterId":"minshawi"}').reciterId).toBe('minshawi');
    expect(parseSettings('{"reciterId":"gibt-es-nicht"}').reciterId).toBe('alafasy');
    expect(parseSettings('{"reciterId":7}').reciterId).toBe('alafasy');
  });

  it('reads the feedback switches and rejects junk values', () => {
    expect(
      parseSettings('{"liveFeedback":false,"sounds":false,"haptics":false,"mistakeSound":3}'),
    ).toEqual({ ...DEFAULT_SETTINGS, liveFeedback: false, sounds: false, haptics: false, mistakeSound: 3 });
    expect(parseSettings('{"liveFeedback":"no","sounds":0,"haptics":null,"mistakeSound":7}')).toEqual(
      DEFAULT_SETTINGS,
    );
    expect(parseSettings('{"mistakeSound":"2"}').mistakeSound).toBe(1);
  });

  it('Genauigkeit: nur „normal“ und „streng“, sonst normal', () => {
    expect(parseSettings('{"strictness":"strict"}').strictness).toBe('strict');
    expect(parseSettings('{"strictness":"max"}').strictness).toBe('normal');
    expect(mergeSettings(DEFAULT_SETTINGS, { strictness: 'strict' }).strictness).toBe('strict');
    expect(mergeSettings(DEFAULT_SETTINGS, { strictness: 'max' as never }).strictness).toBe('normal');
    expect(sameSettings(DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS, strictness: 'strict' })).toBe(false);
  });

  it('round-trips through serializeSettings', () => {
    const s = {
      fontScale: 1.3,
      theme: 'light' as const,
      liveFeedback: false,
      strictness: 'strict' as const,
      sounds: true,
      haptics: false,
      mistakeSound: 2 as const,
      saveRecordings: false,
      reciterId: 'husary-muallim',
    };
    expect(parseSettings(serializeSettings(s))).toEqual(s);
  });
});

describe('mergeSettings', () => {
  it('applies a partial update with clamping', () => {
    expect(mergeSettings(DEFAULT_SETTINGS, { fontScale: 0.1 })).toEqual({ ...DEFAULT_SETTINGS, fontScale: 0.8 });
    expect(mergeSettings(DEFAULT_SETTINGS, { theme: 'dark' })).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' });
  });

  it('updates the feedback switches and ignores invalid sound choices', () => {
    expect(mergeSettings(DEFAULT_SETTINGS, { sounds: false, haptics: false })).toEqual({
      ...DEFAULT_SETTINGS,
      sounds: false,
      haptics: false,
    });
    expect(mergeSettings(DEFAULT_SETTINGS, { liveFeedback: false }).liveFeedback).toBe(false);
    expect(mergeSettings(DEFAULT_SETTINGS, { mistakeSound: 3 }).mistakeSound).toBe(3);
    expect(mergeSettings(DEFAULT_SETTINGS, { mistakeSound: 9 as never }).mistakeSound).toBe(1);
  });

  it('changes the reciter only to a known one', () => {
    expect(mergeSettings(DEFAULT_SETTINGS, { reciterId: 'sudais' }).reciterId).toBe('sudais');
    expect(mergeSettings(DEFAULT_SETTINGS, { reciterId: 'unbekannt' }).reciterId).toBe('alafasy');
  });

  it('sameSettings compares every field', () => {
    expect(sameSettings(DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS })).toBe(true);
    expect(sameSettings(DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS, haptics: false })).toBe(false);
    expect(sameSettings(DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS, mistakeSound: 2 })).toBe(false);
    expect(sameSettings(DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS, reciterId: 'husary' })).toBe(false);
  });

  it('does not mutate the input', () => {
    const current = { ...DEFAULT_SETTINGS };
    mergeSettings(current, { fontScale: 2 });
    expect(current).toEqual(DEFAULT_SETTINGS);
  });
});

/// <reference types="jest" />
import { bytesToMegabytes, formatDuration, formatPercent, plural, toArabicIndic, verseMarker } from '../format';

describe('format', () => {
  it('writes Arabic-Indic digits', () => {
    expect(toArabicIndic(0)).toBe('٠');
    expect(toArabicIndic(12)).toBe('١٢');
    expect(toArabicIndic(286)).toBe('٢٨٦');
  });

  it('builds the verse end marker in logical RTL order', () => {
    expect(verseMarker(12)).toBe('\uFD3F١٢\uFD3E');
  });

  it('formats durations', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(7400)).toBe('0:07');
    expect(formatDuration(83_000)).toBe('1:23');
    expect(formatDuration(-5)).toBe('0:00');
  });

  it('converts bytes to whole megabytes', () => {
    expect(bytesToMegabytes(60_000_000)).toBe(60);
    expect(bytesToMegabytes(147_951_465)).toBe(148);
    expect(bytesToMegabytes(10)).toBe(1);
    expect(bytesToMegabytes(0)).toBeNull();
    expect(bytesToMegabytes(Number.NaN)).toBeNull();
  });

  it('formats percentages', () => {
    expect(formatPercent(0.424)).toBe('42\u202F%');
    expect(formatPercent(2)).toBe('100\u202F%');
  });

  it('pluralizes German nouns', () => {
    expect(plural(1, 'Vers', 'Verse')).toBe('1 Vers');
    expect(plural(7, 'Vers', 'Verse')).toBe('7 Verse');
  });
});

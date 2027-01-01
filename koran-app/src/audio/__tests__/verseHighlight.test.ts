/// <reference types="jest" />
import {
  sameRange,
  wordAudioKey,
} from '../verseHighlight';
import { getReciter, reciterShortLabel } from '../reciters';

describe('sameRange', () => {
  it('treats equal values as equal, even as new tuples', () => {
    expect(sameRange([1, 2], [1, 2])).toBe(true);
    expect(sameRange(null, undefined)).toBe(true);
    expect(sameRange(null, null)).toBe(true);
  });

  it('detects differences', () => {
    expect(sameRange([1, 2], [1, 3])).toBe(false);
    expect(sameRange([0, 0], null)).toBe(false);
    expect(sameRange(undefined, [0, 0])).toBe(false);
  });
});

describe('reciterShortLabel', () => {
  it('uses the family name', () => {
    expect(reciterShortLabel(getReciter('alafasy'))).toBe('Alafasy');
    expect(reciterShortLabel(getReciter('sudais'))).toBe('As-Sudais');
    expect(reciterShortLabel(getReciter('husary-muallim'))).toBe('Al-Husary');
    expect(reciterShortLabel(getReciter('abdulbasit-mujawwad'))).toBe('Abdus-Samad');
  });
});


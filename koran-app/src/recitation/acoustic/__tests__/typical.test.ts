import type { SlipKind } from '../ears';
import { typicalSlip } from '../typical';
import { judge, limitFor, type Judged } from '../verdict';

const slip = (letter: number, kind: SlipKind, from: string, to: string, muaalem: number | null, tajweed: number | null, tilawa: number | null, atEnd = false): Judged => ({
  slip: { word: 0, letter, kind, from, to },
  opinions: { muaalem, tajweed, tilawa },
  atEnd,
});
const word = (surah: number, verse: number, wordIndex: number) => ({ surah, verse, wordIndex });
const U = '\u064f';
const I = '\u0650';
const A = '\u064e';

describe('typische Fehler', () => {
  // Werte in der Mitte dessen, was echte Leser ergeben haben
  it('kufwan statt kufuwan: Die allgemeine Regel überhört es, diese nicht', () => {
    const kufwan = slip(1, 'lost', U, '', 8.4, 9.1, -6.6);
    expect(judge(kufwan)).toBeLessThan(limitFor(kufwan));
    expect(typicalSlip(word(112, 4, 3), kufwan)).toBeGreaterThan(0);
  });

  it('richtig gelesenes kufuwan bleibt richtig', () => {
    expect(typicalSlip(word(112, 4, 3), slip(1, 'lost', U, '', -3, -4, -16.3))).toBeLessThanOrEqual(0);
    expect(typicalSlip(word(112, 4, 3), slip(1, 'lost', U, '', 2.1, 3.7, -12.5))).toBeLessThanOrEqual(0);
  });

  it('ein verschluckter Vokal zählt nur an der bekannten Stelle', () => {
    expect(typicalSlip(word(1, 5, 3), slip(1, 'lost', U, '', 8.4, 9.1, -6.6))).toBe(-Infinity);
  });

  it('as-samad statt aṣ-ṣamad', () => {
    expect(typicalSlip(word(112, 2, 1), slip(2, 'letter', 'ص', 'س', 8.5, 14.5, -7.6))).toBeGreaterThan(0);
    expect(typicalSlip(word(112, 2, 1), slip(2, 'letter', 'ص', 'س', -13.8, -16.5, -12.4))).toBeLessThanOrEqual(0);
  });

  it('nur bekannte Verwechslungen, nur in der bekannten Richtung', () => {
    expect(typicalSlip(word(1, 6, 0), slip(1, 'letter', 'ه', 'ح', 9, 9, 2))).toBe(-Infinity);
    expect(typicalSlip(word(1, 7, 8), slip(2, 'letter', 'ض', 'ل', 9, 9, 2))).toBe(-Infinity);
  });

  it('yalad statt yalid', () => {
    expect(typicalSlip(word(112, 3, 1), slip(1, 'vowel', I, A, -2.6, 1.4, -6.4))).toBeGreaterThan(0);
    expect(typicalSlip(word(112, 3, 1), slip(1, 'vowel', I, A, -11.5, -18, -18.7))).toBe(-Infinity);
    expect(typicalSlip(word(2, 3, 1), slip(1, 'vowel', I, A, -2.6, 1.4, -6.4))).toBe(-Infinity);
  });

  it('ohne Meinung von Muaalem oder Tilawa kein Hinweis', () => {
    expect(typicalSlip(word(112, 4, 3), slip(1, 'lost', U, '', null, 9, 0))).toBe(-Infinity);
    expect(typicalSlip(word(112, 4, 3), slip(1, 'lost', U, '', 9, 9, null))).toBe(-Infinity);
  });
});

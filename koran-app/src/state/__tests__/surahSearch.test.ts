/// <reference types="jest" />
import type { SurahInfo } from '@/types';
import { getSurahs } from '@/quran';
import { filterSurahs, pageFromQuery, normalizeArabicName, toWesternDigits } from '../surahSearch';

const S = (
  number: number,
  nameTransliterated: string,
  nameGerman: string,
  nameArabic: string,
): SurahInfo => ({ number, nameTransliterated, nameGerman, nameArabic, verseCount: 7, revelation: 'meccan' });

const SURAHS: SurahInfo[] = [
  S(1, 'Al-Faatiha', 'Die Eröffnende', 'الفاتحة'),
  S(2, 'Al-Baqara', 'Die Kuh', 'البقرة'),
  S(3, 'Aal-i-Imraan', 'Die Sippe Imrans', 'آل عمران'),
  S(12, 'Yusuf', 'Josef', 'يوسف'),
  S(36, 'Yaseen', 'Ya-Sin', 'يس'),
  S(112, 'Al-Ikhlaas', 'Die Aufrichtigkeit', 'الإخلاص'),
  S(114, 'An-Naas', 'Die Menschen', 'الناس'),
];

const numbers = (list: SurahInfo[]) => list.map((s) => s.number);

describe('filterSurahs', () => {
  it('returns everything for an empty query', () => {
    expect(filterSurahs(SURAHS, '   ')).toHaveLength(SURAHS.length);
  });

  it('finds an exact surah number, also in Arabic-Indic digits', () => {
    expect(numbers(filterSurahs(SURAHS, '2'))).toEqual([2]);
    expect(numbers(filterSurahs(SURAHS, '١١٤'))).toEqual([114]);
    expect(numbers(filterSurahs(SURAHS, '99'))).toEqual([]);
  });

  it('matches transliteration loosely (case, hyphens, doubled vowels)', () => {
    expect(numbers(filterSurahs(SURAHS, 'fatiha'))).toEqual([1]);
    expect(numbers(filterSurahs(SURAHS, 'AL-BAQARA'))).toEqual([2]);
    expect(numbers(filterSurahs(SURAHS, 'imran'))).toEqual([3]);
    expect(numbers(filterSurahs(SURAHS, 'ikhlas'))).toEqual([112]);
  });

  it('ignores article assimilation (al-nas finds An-Naas)', () => {
    expect(numbers(filterSurahs(SURAHS, 'al-nas'))).toEqual([114]);
  });

  it('matches the German meaning', () => {
    expect(numbers(filterSurahs(SURAHS, 'kuh'))).toEqual([2]);
    expect(numbers(filterSurahs(SURAHS, 'eröffnende'))).toEqual([1]);
    expect(numbers(filterSurahs(SURAHS, 'josef'))).toEqual([12]);
  });

  it('matches Arabic names with or without diacritics and hamza forms', () => {
    expect(numbers(filterSurahs(SURAHS, 'البقرة'))).toEqual([2]);
    expect(numbers(filterSurahs(SURAHS, 'الْبَقَرَة'))).toEqual([2]);
    expect(numbers(filterSurahs(SURAHS, 'الاخلاص'))).toEqual([112]);
  });
});

describe('usual German spellings (all 114 surahs)', () => {
  it.each([
    ['ichlas', 112],
    ['al-ichlas', 112],
    ['kauthar', 108],
    ['kafirun', 109],
    ['duha', 93],
    ['muminun', 23],
    ['mariam', 19],
    ['jusuf', 12],
    ['juma', 62],
    ['yasin', 36],
    ['rahman', 55],
    ['mulk', 67],
    ['waqia', 56],
    ['luqman', 31],
  ])('%s finds surah %i', (query, number) => {
    expect(numbers(filterSurahs(getSurahs() as SurahInfo[], query))).toContain(number);
  });

  it('finds nothing for nonsense', () => {
    expect(filterSurahs(getSurahs() as SurahInfo[], 'xyzxyz')).toEqual([]);
  });
});

describe('helpers', () => {
  it('converts Arabic-Indic digits', () => {
    expect(toWesternDigits('٢٨٦')).toBe('286');
    expect(toWesternDigits('۱۲')).toBe('12');
  });

  it('normalizes Arabic names', () => {
    expect(normalizeArabicName('ٱلْفَاتِحَة')).toBe('الفاتحه');
  });
});

describe('pageFromQuery', () => {
  it('understands page numbers the way people type them', () => {
    expect(pageFromQuery('Seite 42', 604)).toBe(42);
    expect(pageFromQuery(' s. 604 ', 604)).toBe(604);
    expect(pageFromQuery('٤٢', 604)).toBe(42);
    for (const q of ['605', '0', 'Baqara', 'Seite', '']) expect(pageFromQuery(q, 604)).toBeNull();
  });
});

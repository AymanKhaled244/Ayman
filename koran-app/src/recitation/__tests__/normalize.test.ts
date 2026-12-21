/// <reference types="jest" />

import {
  levenshtein,
  normalizeArabic,
  normalizeWord,
  skeleton,
  tokenize,
  tokenizeDetailed,
  wordSimilarity,
} from '../normalize';
import { WORD_MATCH_THRESHOLD } from '../align';

describe('normalizeArabic', () => {
  it('removes tashkeel, dagger alif and maps alif wasla', () => {
    expect(normalizeArabic('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ')).toBe('بسم الله الرحمن الرحيم');
  });

  it('strips attached Quranic pause marks and collapses spaces', () => {
    expect(normalizeArabic('ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ')).toBe(
      'ذلك الكتب لا ريب فيه هدي للمتقين',
    );
    expect(normalizeArabic('  رَيْبَ   ۛ  ')).toBe('ريب');
    expect(normalizeArabic('۞ إِنَّ')).toBe('ان');
  });

  it('maps hamza carriers, alif maqsura and ta marbuta, drops standalone hamza', () => {
    expect(normalizeArabic('أ إ آ ٱ')).toBe('ا ا ا ا');
    expect(normalizeArabic('على موسى')).toBe('علي موسي');
    expect(normalizeArabic('الصلاة رحمة')).toBe('الصلاه رحمه');
    expect(normalizeArabic('يؤمنون')).toBe('يومنون');
    expect(normalizeArabic('الملائكة')).toBe('الملايكه');
    expect(normalizeArabic('شيء السماء')).toBe('شي السما');
    expect(normalizeArabic('ءَامَنُوا۟')).toBe('امنوا');
    expect(normalizeArabic('ءَامَنُوا۟')).toBe(normalizeArabic('آمنوا'));
  });

  it('removes tatweel and small high/low letters', () => {
    expect(normalizeArabic('إِبْرَٰهِـۧمَ')).toBe('ابرهم');
    expect(normalizeArabic('لَّهُۥ')).toBe('له');
    expect(normalizeArabic('أَحَدٌۢ')).toBe('احد');
  });

  it('is independent of Unicode normalization form and mark order (Tanzil is not NFC)', () => {
    // آ as ا + U+0653 (maddah) vs precomposed U+0622
    expect(normalizeArabic('\u0627\u0653\u0645\u0646\u0648\u0627')).toBe(normalizeArabic('\u0622\u0645\u0646\u0648\u0627'));
    // أ as ا + U+0654 (hamza above) vs precomposed U+0623
    expect(normalizeArabic('\u0627\u0654\u0646\u0639\u0645\u062A')).toBe('\u0627\u0646\u0639\u0645\u062A');
    // shadda before kasra vs kasra before shadda: بِّسْمِ
    expect(normalizeArabic('\u0628\u0651\u0650\u0633\u0652\u0645\u0650')).toBe('\u0628\u0633\u0645');
    expect(normalizeArabic('\u0628\u0650\u0651\u0633\u0652\u0645\u0650')).toBe('\u0628\u0633\u0645');
    // ئ as ي + U+0654, ؤ as و + U+0654
    expect(normalizeArabic('\u064A\u0654')).toBe('\u064A');
    expect(normalizeArabic('\u0648\u0654')).toBe('\u0648');
  });

  it('treats punctuation, digits and Latin text as separators', () => {
    expect(normalizeArabic('الحمد لله، رب العالمين. (١) 2 ok؟')).toBe('الحمد لله رب العالمين');
    expect(normalizeArabic('الله،الرحمن')).toBe('الله الرحمن');
    expect(normalizeArabic('')).toBe('');
    expect(normalizeArabic('!!! 123 abc')).toBe('');
  });

  it('maps Persian letters and the Allah ligature', () => {
    expect(normalizeArabic('\u06A9\u062A\u0627\u0628 \u0641\u06CC')).toBe('كتاب في');
    expect(normalizeArabic('\uFDF2')).toBe('الله');
  });

  it('removes invisible format characters without splitting words', () => {
    expect(normalizeArabic('ال\u200Cرحمن\u200F')).toBe('الرحمن');
  });
});

describe('tokenize / tokenizeDetailed', () => {
  it('returns normalized words', () => {
    expect(tokenize('قُلْ هُوَ ٱللَّهُ أَحَدٌ')).toEqual(['قل', 'هو', 'الله', 'احد']);
    expect(tokenize('   ')).toEqual([]);
  });

  it('keeps raw spelling alongside the normalized form and drops mark-only tokens', () => {
    expect(tokenizeDetailed('رَيْبَ ۛ فِيهِ، هُدًى')).toEqual([
      { raw: 'رَيْبَ', norm: 'ريب' },
      { raw: 'فِيهِ', norm: 'فيه' },
      { raw: 'هُدًى', norm: 'هدي' },
    ]);
  });

  it('normalizeWord joins the pieces of one display word', () => {
    expect(normalizeWord('رَيْبَ ۛ')).toBe('ريب');
  });
});

describe('levenshtein / skeleton', () => {
  it('computes edit distances', () => {
    expect(levenshtein('', '')).toBe(0);
    expect(levenshtein('abc', '')).toBe(3);
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('الكتب', 'الكتاب')).toBe(1);
  });

  it('removes long-vowel letters for the skeleton', () => {
    expect(skeleton('ابراهيم')).toBe('برهم');
    expect(skeleton('ابرهم')).toBe('برهم');
    expect(skeleton('يا')).toBe('');
  });
});

describe('wordSimilarity', () => {
  const same: [string, string][] = [
    ['ٱلرَّحْمَٰنِ', 'الرحمن'],
    ['ٱلصَّلَوٰةَ', 'الصلاة'],
    ['عَلَىٰ', 'على'],
    ['ٱلْكِتَٰبُ', 'الكتاب'],
    ['إِبْرَٰهِـۧمَ', 'إبراهيم'],
    ['شَىْءٍ', 'شيء'],
    ['وَٱلضُّحَىٰ', 'والضحى'],
    ['ٱلْعَٰلَمِينَ', 'العالمين'],
    ['يَٰقَوْمِ', 'ياقوم'],
    // further Uthmani/imla'i pairs
    ['مَٰلِكِ', 'مالك'],
    ['ٱلصِّرَٰطَ', 'الصراط'],
    ['صِرَٰطَ', 'صراط'],
    ['ءَامَنُوا۟', 'آمنوا'],
    ['ٱلسَّمَٰوَٰتِ', 'السماوات'],
    ['ٱلرِّبَوٰا۟', 'الربا'],
    ['ٱلنَّفَّٰثَٰتِ', 'النفاثات'],
    ['رَزَقْنَٰهُمْ', 'رزقناهم'],
    ['ٱلْحَيَوٰةُ', 'الحياة'],
    ['ٱلْمَلَٰٓئِكَةُ', 'الملائكة'],
    ['يُؤْمِنُونَ', 'يومنون'],
  ];
  it.each(same)('%s ~ %s ≥ threshold', (a, b) => {
    expect(wordSimilarity(a, b)).toBeGreaterThanOrEqual(WORD_MATCH_THRESHOLD);
  });

  const different: [string, string][] = [
    ['ٱلرَّحِيمِ', 'الرحمن'],
    ['ٱلْمُسْتَقِيمَ', 'المغضوب'],
    ['قُلْ', 'هو'],
    ['نَعْبُدُ', 'نستعين'],
    // short words that differ only in a long vowel are different words
    ['قُلْ', 'قال'],
    ['كُن', 'كان'],
  ];
  it.each(different)('%s ~ %s < threshold', (a, b) => {
    expect(wordSimilarity(a, b)).toBeLessThan(WORD_MATCH_THRESHOLD);
  });

  it('is 1 for identical words regardless of tashkeel, 0 against empty', () => {
    expect(wordSimilarity('ٱلْحَمْدُ', 'الحمد')).toBe(1);
    expect(wordSimilarity('الحمد', '')).toBe(0);
    expect(wordSimilarity('', '')).toBe(1);
  });

  it('is symmetric and within 0..1', () => {
    const pairs: [string, string][] = [...same, ...different];
    for (const [a, b] of pairs) {
      const s = wordSimilarity(a, b);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1);
      expect(wordSimilarity(b, a)).toBeCloseTo(s, 10);
    }
  });
});

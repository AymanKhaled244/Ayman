import type { RefWord } from '@/types';

const HAS_LETTER = /[\u0621-\u063A\u0641-\u064A\u0671-\u06D3]/;

/**
 * Builds RefWords by splitting verses at spaces, like the Quran data module:
 * mark-only tokens (ۛ ۚ ۞ …) are attached to the previous word (or, at the
 * verse start, to the next one). With `attachMarks: false` they stay separate
 * RefWords (defensive case).
 */
export function makeRef(
  verses: string[],
  opts: { surah?: number; firstVerse?: number; attachMarks?: boolean } = {},
): RefWord[] {
  const surah = opts.surah ?? 1;
  const firstVerse = opts.firstVerse ?? 1;
  const attach = opts.attachMarks ?? true;
  const out: RefWord[] = [];
  verses.forEach((text, vi) => {
    const verse = firstVerse + vi;
    const displays: string[] = [];
    let prefix = '';
    for (const tok of text.split(' ').filter(Boolean)) {
      if (attach && !HAS_LETTER.test(tok)) {
        if (displays.length > 0) displays[displays.length - 1] += ' ' + tok;
        else prefix = prefix ? `${prefix} ${tok}` : tok;
      } else {
        displays.push(prefix ? `${prefix} ${tok}` : tok);
        prefix = '';
      }
    }
    displays.forEach((display, wordIndex) => out.push({ surah, verse, wordIndex, display }));
  });
  return out;
}

/** Al-Fatiha, Uthmani (Tanzil style). */
export const FATIHA_UTHMANI = [
  'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
  'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ',
  'ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
  'مَٰلِكِ يَوْمِ ٱلدِّينِ',
  'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ',
  'ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ',
  'صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ',
];

/** Al-Fatiha as Whisper would typically write it (imla'i, no diacritics). */
export const FATIHA_IMLAI_WORDS = (
  'بسم الله الرحمن الرحيم الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين ' +
  'إياك نعبد وإياك نستعين اهدنا الصراط المستقيم صراط الذين أنعمت عليهم غير المغضوب عليهم ولا الضالين'
).split(' ');

export const FATIHA_IMLAI = FATIHA_IMLAI_WORDS.join(' ');

/** Al-Fatiha imla'i WITH tashkeel. */
export const FATIHA_IMLAI_TASHKEEL =
  'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ، الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ. الرَّحْمَنِ الرَّحِيمِ مَالِكِ يَوْمِ الدِّينِ ' +
  'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ';

export const statuses = (r: { words: { status: string }[] }) => r.words.map((w) => w.status);

/**
 * Runs `fn` several times and returns the first (cold) and the fastest run in
 * ms. Assertions use the fastest run so that CPU contention from parallel test
 * workers does not make the performance tests flaky.
 */
export function measure<T>(fn: () => T, runs = 3): { result: T; firstMs: number; minMs: number } {
  let result!: T;
  let firstMs = 0;
  let minMs = Number.POSITIVE_INFINITY;
  for (let k = 0; k < runs; k++) {
    const t0 = performance.now();
    result = fn();
    const ms = performance.now() - t0;
    if (k === 0) firstMs = ms;
    if (ms < minMs) minMs = ms;
  }
  return { result, firstMs, minMs };
}

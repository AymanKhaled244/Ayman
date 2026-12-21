/// <reference types="jest" />

import type { AlignmentResult } from '@/types';

import { alignRecitation, WORD_MATCH_THRESHOLD } from '../align';
import { cleanTranscript } from '../hallucination';
import { evaluateRecitation } from '../evaluate';
import {
  FATIHA_IMLAI,
  FATIHA_IMLAI_TASHKEEL,
  FATIHA_IMLAI_WORDS,
  FATIHA_UTHMANI,
  makeRef,
  measure,
  statuses,
} from '../__testutils__/helpers';

const fatiha = makeRef(FATIHA_UTHMANI);
const N = fatiha.length; // 29

function count(r: AlignmentResult, s: string): number {
  return r.words.filter((w) => w.status === s).length;
}

function expectCountsConsistent(r: AlignmentResult) {
  expect(r.correctCount).toBe(count(r, 'correct'));
  expect(r.recitedCount).toBe(count(r, 'correct') + count(r, 'wrong') + count(r, 'missing'));
}

describe('alignRecitation – basics', () => {
  it('exports the threshold', () => {
    expect(WORD_MATCH_THRESHOLD).toBe(0.75);
    expect(N).toBe(29);
  });

  it('identical text (Uthmani reference vs plain imla\'i transcript) → all correct', () => {
    const r = alignRecitation(fatiha, FATIHA_IMLAI);
    expect(statuses(r)).toEqual(new Array(N).fill('correct'));
    expect(r.extraWords).toEqual([]);
    expect(r.recitedCount).toBe(N);
    expect(r.correctCount).toBe(N);
  });

  it('keeps RefWord fields unchanged in the result', () => {
    const r = alignRecitation(fatiha, FATIHA_IMLAI);
    r.words.forEach((w, k) => {
      expect(w.surah).toBe(fatiha[k].surah);
      expect(w.verse).toBe(fatiha[k].verse);
      expect(w.wordIndex).toBe(fatiha[k].wordIndex);
      expect(w.display).toBe(fatiha[k].display);
      expect(w.heard).toBeUndefined();
    });
    expect(r.words[4]).toMatchObject({ verse: 2, wordIndex: 0 });
  });

  it('transcript with tashkeel and punctuation gives the same result as without', () => {
    const plain = alignRecitation(fatiha, FATIHA_IMLAI);
    const voweled = alignRecitation(fatiha, FATIHA_IMLAI_TASHKEEL);
    expect(statuses(voweled)).toEqual(statuses(plain));
    expect(voweled.extraWords).toEqual([]);
    expect(voweled.correctCount).toBe(N);
  });

  it('one word swapped → that word is wrong with heard, the rest correct', () => {
    const words = [...FATIHA_IMLAI_WORDS];
    const k = words.indexOf('نعبد');
    words[k] = 'نشكر';
    const r = alignRecitation(fatiha, words.join(' '));
    expect(r.words[k].status).toBe('wrong');
    expect(r.words[k].heard).toBe('نشكر');
    expect(count(r, 'wrong')).toBe(1);
    expect(count(r, 'correct')).toBe(N - 1);
    expect(r.extraWords).toEqual([]);
    expect(r.recitedCount).toBe(N);
    expect(r.correctCount).toBe(N - 1);
  });

  it('heard keeps the original spelling of the transcript word', () => {
    const words = [...FATIHA_IMLAI_WORDS];
    words[1] = 'الْعَظِيمِ';
    const r = alignRecitation(fatiha, words.join(' '));
    expect(r.words[1]).toMatchObject({ status: 'wrong', heard: 'الْعَظِيمِ' });
  });

  it('one word skipped → missing', () => {
    const words = [...FATIHA_IMLAI_WORDS];
    const k = words.indexOf('يوم');
    words.splice(k, 1);
    const r = alignRecitation(fatiha, words.join(' '));
    expect(r.words[k].status).toBe('missing');
    expect(r.words[k].heard).toBeUndefined();
    expect(count(r, 'missing')).toBe(1);
    expect(count(r, 'correct')).toBe(N - 1);
    expect(r.recitedCount).toBe(N);
  });

  it('second-to-last word skipped at the very end → missing, last word correct', () => {
    const words = [...FATIHA_IMLAI_WORDS];
    words.splice(N - 2, 1); // drop "ولا"
    const r = alignRecitation(fatiha, words.join(' '));
    expect(r.words[N - 2].status).toBe('missing');
    expect(r.words[N - 1].status).toBe('correct');
  });

  it('first word skipped → missing (start is fixed at reference[0])', () => {
    const r = alignRecitation(fatiha, FATIHA_IMLAI_WORDS.slice(1).join(' '));
    expect(r.words[0].status).toBe('missing');
    expect(count(r, 'correct')).toBe(N - 1);
  });

  it('only the first half recited → rest pending, recitedCount = half', () => {
    const half = 14;
    const r = alignRecitation(fatiha, FATIHA_IMLAI_WORDS.slice(0, half).join(' '));
    expect(statuses(r).slice(0, half)).toEqual(new Array(half).fill('correct'));
    expect(statuses(r).slice(half)).toEqual(new Array(N - half).fill('pending'));
    expect(r.recitedCount).toBe(half);
    expect(r.correctCount).toBe(half);
    expect(r.extraWords).toEqual([]);
  });

  it('empty transcript → all pending, recitedCount 0', () => {
    for (const hyp of ['', '   ', '،.!']) {
      const r = alignRecitation(fatiha, hyp);
      expect(statuses(r)).toEqual(new Array(N).fill('pending'));
      expect(r.recitedCount).toBe(0);
      expect(r.correctCount).toBe(0);
      expect(r.extraWords).toEqual([]);
    }
  });

  it('empty reference → every transcript word is extra', () => {
    const r = alignRecitation([], 'بسم الله');
    expect(r.words).toEqual([]);
    expect(r.extraWords).toEqual(['بسم', 'الله']);
    expect(r.recitedCount).toBe(0);
  });

  it('extra words at the end go to extraWords', () => {
    const r = alignRecitation(fatiha, FATIHA_IMLAI + ' آمين صدق الله العظيم');
    expect(count(r, 'correct')).toBe(N);
    expect(r.extraWords).toEqual(['آمين', 'صدق', 'الله', 'العظيم']);
  });

  it('extra words at the start (isti\'adha) go to extraWords', () => {
    const r = alignRecitation(fatiha, 'أعوذ بالله من الشيطان الرجيم ' + FATIHA_IMLAI);
    expect(count(r, 'correct')).toBe(N);
    expect(r.extraWords).toEqual(['أعوذ', 'بالله', 'من', 'الشيطان', 'الرجيم']);
  });

  it('an extra word in the middle goes to extraWords, neighbours stay correct', () => {
    const words = [...FATIHA_IMLAI_WORDS];
    words.splice(8, 0, 'سبحان');
    const r = alignRecitation(fatiha, words.join(' '));
    expect(count(r, 'correct')).toBe(N);
    expect(r.extraWords).toEqual(['سبحان']);
  });

  it('repeating a phrase (self-correction) → repeated words are extra', () => {
    const w = FATIHA_IMLAI_WORDS;
    const hyp = [...w.slice(0, 6), ...w.slice(4, 6), ...w.slice(6)].join(' ');
    const r = alignRecitation(fatiha, hyp);
    expect(count(r, 'correct')).toBe(N);
    expect(r.extraWords).toHaveLength(2);
  });

  it('trailing garbage after the last good match does not turn the rest into wrong', () => {
    const hyp = FATIHA_IMLAI_WORDS.slice(0, 8).join(' ') + ' سيارة كمبيوتر هاتف طاولة كرسي نافذة';
    const r = alignRecitation(fatiha, hyp);
    expect(statuses(r).slice(0, 8)).toEqual(new Array(8).fill('correct'));
    expect(count(r, 'wrong')).toBe(0);
    expect(count(r, 'pending')).toBe(N - 8);
    expect(r.recitedCount).toBe(8);
    expect(r.extraWords).toEqual(['سيارة', 'كمبيوتر', 'هاتف', 'طاولة', 'كرسي', 'نافذة']);
  });

  it('several misheard words in the middle → wrong, not missing + extra', () => {
    const words = [...FATIHA_IMLAI_WORDS];
    words[4] = 'الشكر';
    words[5] = 'لكم';
    const r = alignRecitation(fatiha, words.join(' '));
    expect(r.words[4]).toMatchObject({ status: 'wrong', heard: 'الشكر' });
    expect(r.words[5]).toMatchObject({ status: 'wrong', heard: 'لكم' });
    expect(count(r, 'correct')).toBe(N - 2);
    expect(r.extraWords).toEqual([]);
  });

  it('a whole skipped verse in the middle → block of missing, continuation correct', () => {
    // skip verse 6 (اهدنا الصراط المستقيم)
    const w = FATIHA_IMLAI_WORDS;
    const hyp = [...w.slice(0, 17), ...w.slice(20)].join(' ');
    const r = alignRecitation(fatiha, hyp);
    expect(statuses(r).slice(17, 20)).toEqual(['missing', 'missing', 'missing']);
    expect(count(r, 'correct')).toBe(N - 3);
    expect(r.extraWords).toEqual([]);
  });

  it('several skipped verses → block of missing, continuation correct', () => {
    // skip verses 2–4 (9 words), recite 5–7
    const w = FATIHA_IMLAI_WORDS;
    const hyp = [...w.slice(0, 4), ...w.slice(13)].join(' ');
    const r = alignRecitation(fatiha, hyp);
    expect(statuses(r).slice(4, 13)).toEqual(new Array(9).fill('missing'));
    expect(count(r, 'correct')).toBe(N - 9);
    expect(r.extraWords).toEqual([]);
  });

  it('counts are always consistent with the statuses', () => {
    const hyps = [
      '',
      FATIHA_IMLAI,
      FATIHA_IMLAI_WORDS.slice(3, 20).join(' '),
      'كلام غير مفهوم تماما هنا',
      FATIHA_IMLAI_WORDS.filter((_, k) => k % 3 !== 0).join(' '),
    ];
    for (const h of hyps) expectCountsConsistent(alignRecitation(fatiha, h));
  });
});

describe('alignRecitation – Uthmani vs imla\'i word boundaries (merges)', () => {
  it('"يا أيها الذين آمنوا" vs "يَٰٓأَيُّهَا ٱلَّذِينَ ءَامَنُوا۟" → all correct', () => {
    const ref = makeRef(['يَٰٓأَيُّهَا ٱلَّذِينَ ءَامَنُوا۟'], { surah: 2, firstVerse: 104 });
    const r = alignRecitation(ref, 'يا أيها الذين آمنوا');
    expect(statuses(r)).toEqual(['correct', 'correct', 'correct']);
    expect(r.extraWords).toEqual([]);
    expect(r.recitedCount).toBe(3);
  });

  it('works with the Tanzil code point order (ا + maddah, not NFC)', () => {
    // يَٰٓأَيُّهَا ٱلَّذِينَ ءَامَنُوا۟ with explicit code points
    const ref = makeRef([
      '\u064A\u064E\u0670\u0653\u0623\u064E\u064A\u0651\u064F\u0647\u064E\u0627 ' +
        '\u0671\u0644\u0651\u064E\u0630\u0650\u064A\u0646\u064E ' +
        '\u0621\u064E\u0627\u0645\u064E\u0646\u064F\u0648\u0627\u06DF',
    ]);
    const r = alignRecitation(ref, '\u064A\u0627 \u0623\u064A\u0647\u0627 \u0627\u0644\u0630\u064A\u0646 \u0627\u0653\u0645\u0646\u0648\u0627');
    expect(statuses(r)).toEqual(['correct', 'correct', 'correct']);
  });

  it('"ياأيها" written as one word also matches', () => {
    const ref = makeRef(['يَٰٓأَيُّهَا ٱلنَّاسُ']);
    const r = alignRecitation(ref, 'ياأيها الناس');
    expect(statuses(r)).toEqual(['correct', 'correct']);
  });

  it('a prefix split off by the recognizer ("و الله") is merged', () => {
    const ref = makeRef(['وَٱللَّهُ غَفُورٌ رَّحِيمٌ']);
    const r = alignRecitation(ref, 'و الله غفور رحيم');
    expect(statuses(r)).toEqual(['correct', 'correct', 'correct']);
    expect(r.extraWords).toEqual([]);
  });

  it('two reference words ↔ one transcript word ("عَن مَّن" vs "عمن")', () => {
    const ref = makeRef(['فَأَعْرِضْ عَن مَّن تَوَلَّىٰ عَن ذِكْرِنَا'], { surah: 53, firstVerse: 29 });
    const r = alignRecitation(ref, 'فأعرض عمن تولى عن ذكرنا');
    expect(statuses(r)).toEqual(['correct', 'correct', 'correct', 'correct', 'correct', 'correct']);
    expect(r.extraWords).toEqual([]);
  });

  it('2↔2: shifted word boundary with assimilated sun letter ("يأبش هداء")', () => {
    const ref = makeRef(['وَلَا يَأْبَ ٱلشُّهَدَآءُ إِذَا مَا دُعُوا۟'], { surah: 2, firstVerse: 282 });
    const r = alignRecitation(ref, 'ولا يأبش هداء إذا ما دعوا');
    expect(statuses(r)).toEqual(new Array(6).fill('correct'));
    expect(r.extraWords).toEqual([]);
  });

  it('2↔2 does not let a long word hide a wrong short neighbour', () => {
    // كبرت heard as كاروا: only the skeleton of the concatenation would match
    const ref = makeRef(['كَبُرَتْ كَلِمَةً تَخْرُجُ مِنْ أَفْوَٰهِهِمْ'], { surah: 18, firstVerse: 5 });
    const r = alignRecitation(ref, 'كاروا اتكلمة تخرج من أفواههم');
    expect(r.words[0].status).toBe('wrong');
  });

  it('a merge never hides a skipped short word', () => {
    const ref = makeRef(['وَٱلْمُؤْمِنُونَ ۚ كُلٌّ ءَامَنَ بِٱللَّهِ']);
    const r = alignRecitation(ref, 'والمؤمنون آمن بالله');
    expect(statuses(r)).toEqual(['correct', 'missing', 'correct', 'correct']);
  });

  it('a merge never swallows an unrelated extra word', () => {
    const ref = makeRef(['وَٱلْمُؤْمِنُونَ ۚ كُلٌّ ءَامَنَ بِٱللَّهِ']);
    const r = alignRecitation(ref, 'والمؤمنون يا كل آمن بالله');
    expect(statuses(r)).toEqual(['correct', 'correct', 'correct', 'correct']);
    expect(r.extraWords).toEqual(['يا']);
  });
});

describe('alignRecitation – reference marks', () => {
  const verse = 'ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ';
  const hyp = 'ذلك الكتاب لا ريب فيه هدى للمتقين';

  it('attached pause marks ("رَيْبَ ۛ") are ignored', () => {
    const ref = makeRef([verse], { surah: 2, firstVerse: 2 });
    expect(ref).toHaveLength(7);
    expect(ref[3].display).toBe('رَيْبَ ۛ');
    const r = alignRecitation(ref, hyp);
    expect(statuses(r)).toEqual(new Array(7).fill('correct'));
  });

  it('mark-only RefWords never become missing', () => {
    const ref = makeRef([verse], { surah: 2, firstVerse: 2, attachMarks: false });
    expect(ref).toHaveLength(9);
    const r = alignRecitation(ref, hyp);
    expect(count(r, 'missing')).toBe(0);
    expect(count(r, 'pending')).toBe(0);
    expectCountsConsistent(r);
    const partial = alignRecitation(ref, 'ذلك الكتاب لا');
    expect(statuses(partial)).toEqual(['correct', 'correct', 'correct', ...new Array(6).fill('pending')]);
  });

  it('leading ۞ is ignored', () => {
    const ref = makeRef(['۞ إِنَّ ٱللَّهَ']);
    expect(ref[0].display).toBe('۞ إِنَّ');
    const r = alignRecitation(ref, 'إن الله');
    expect(statuses(r)).toEqual(['correct', 'correct']);
  });
});

describe('alignRecitation with cleaned transcripts', () => {
  it('a hallucination loop is cleaned and does not produce extra words', () => {
    const loop = new Array(6).fill('الحمد لله رب العالمين').join(' ');
    const raw = 'بسم الله الرحمن الرحيم ' + loop + ' [موسيقى] شكرا للمشاهدة';
    const r = alignRecitation(fatiha, cleanTranscript(raw));
    expect(statuses(r).slice(0, 8)).toEqual(new Array(8).fill('correct'));
    expect(count(r, 'pending')).toBe(N - 8);
    expect(r.extraWords).toEqual([]);
  });

  it('evaluateRecitation flags "nothing recognized" for pure hallucinations', () => {
    const r = evaluateRecitation(fatiha, '[موسيقى] شكرا للمشاهدة Thank you.');
    expect(r.nothingRecognized).toBe(true);
    expect(r.cleanedTranscript).toBe('');
    expect(r.recitedCount).toBe(0);
    expect(r.correctCount).toBe(0);
  });

  it('evaluateRecitation: a 1–3 word hallucination on silence counts as nothing recognized', () => {
    for (const raw of ['فِيهِ', 'فَرَحْوَةً', 'سيارة كبيرة']) {
      const r = evaluateRecitation(fatiha, raw);
      expect(r.nothingRecognized).toBe(true);
      expect(r.correctCount).toBe(0);
      expect(r.recitedCount).toBe(0);
      expect(statuses(r)).toEqual(new Array(N).fill('pending'));
    }
    // one correct word is a (short) recitation, not "nothing"
    expect(evaluateRecitation(fatiha, 'بسم').nothingRecognized).toBe(false);
  });

  it('evaluateRecitation strips a leading Basmala only if the reference does not start with it', () => {
    const ikhlas = makeRef(['قُلْ هُوَ ٱللَّهُ أَحَدٌ'], { surah: 112 });
    const r = evaluateRecitation(ikhlas, 'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ قل هو الله أحد');
    expect(r.extraWords).toEqual([]);
    expect(r.correctCount).toBe(4);
    const f = evaluateRecitation(fatiha, FATIHA_IMLAI);
    expect(f.correctCount).toBe(N);
    expect(f.words[0].status).toBe('correct');
  });

  it('evaluateRecitation aligns a normal transcript', () => {
    const r = evaluateRecitation(fatiha, FATIHA_IMLAI + ' صدق الله العظيم');
    expect(r.nothingRecognized).toBe(false);
    expect(r.correctCount).toBe(N);
    expect(r.extraWords).toEqual([]);
  });
});

describe('alignRecitation – options', () => {
  it('threshold is tunable', () => {
    const ref = makeRef(['ٱلرَّحِيمِ']);
    expect(alignRecitation(ref, 'الرحمن').words[0].status).toBe('wrong');
    expect(alignRecitation(ref, 'الرحمن', { threshold: 0.6 }).words[0].status).toBe('correct');
  });

  it('costs are tunable', () => {
    // With very expensive substitutions a misheard word becomes missing + extra.
    const words = [...FATIHA_IMLAI_WORDS];
    words[2] = 'كتاب';
    const r = alignRecitation(fatiha, words.join(' '), { costs: { substituteMin: 5, substituteMax: 5 } });
    expect(r.words[2].status).toBe('missing');
    expect(r.extraWords).toEqual(['كتاب']);
  });
});

// ---------------------------------------------------------------------------
// Performance
// ---------------------------------------------------------------------------

/** Deterministic pseudo-random Arabic words (LCG). */
function syntheticWords(count: number, seed: number): string[] {
  const letters = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
  const marks = ['\u064E', '\u064F', '\u0650', '\u0652', '', ''];
  let x = seed >>> 0;
  const rnd = () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 0x100000000;
  };
  const out: string[] = [];
  for (let k = 0; k < count; k++) {
    const len = 2 + Math.floor(rnd() * 7);
    let w = '';
    for (let c = 0; c < len; c++) {
      w += letters[Math.floor(rnd() * letters.length)] + marks[Math.floor(rnd() * marks.length)];
    }
    out.push(w);
  }
  return out;
}

describe('alignRecitation – performance', () => {
  const refWords = syntheticWords(300, 42);
  const ref = makeRef([refWords.join(' ')]);

  it('300 reference words × 300 transcript words (realistic, ~10% errors) < 200 ms', () => {
    expect(ref).toHaveLength(300);
    const plain = refWords.map((w) => w.replace(/[\u064B-\u065F]/g, ''));
    const noise = syntheticWords(60, 7);
    const hypWords: string[] = [];
    plain.forEach((w, k) => {
      if (k % 23 === 5) return; // skipped
      if (k % 17 === 3) hypWords.push(noise[k % 60]); // substituted
      else hypWords.push(w);
      if (k % 31 === 11) hypWords.push(noise[(k + 1) % 60]); // inserted
    });
    const hyp = hypWords.join(' ');
    const { result: r, firstMs, minMs } = measure(() => alignRecitation(ref, hyp));
    // eslint-disable-next-line no-console
    console.log(`perf realistic 300×${hypWords.length}: first ${firstMs.toFixed(1)} ms, best ${minMs.toFixed(1)} ms`);
    expect(minMs).toBeLessThan(200);
    expect(r.recitedCount).toBeGreaterThan(280);
    expect(r.correctCount).toBeGreaterThan(240);
  });

  it('300 × 300 worst case (completely different transcript) < 200 ms', () => {
    const hyp = syntheticWords(300, 999).join(' ');
    const { firstMs, minMs } = measure(() => alignRecitation(ref, hyp));
    // eslint-disable-next-line no-console
    console.log(`perf unrelated 300×300: first ${firstMs.toFixed(1)} ms, best ${minMs.toFixed(1)} ms`);
    expect(minMs).toBeLessThan(200);
  });

  it('300 × 300 identical transcript < 200 ms and all correct', () => {
    const { result: r, firstMs, minMs } = measure(() => alignRecitation(ref, refWords.join(' ')));
    // eslint-disable-next-line no-console
    console.log(`perf identical 300×300: first ${firstMs.toFixed(1)} ms, best ${minMs.toFixed(1)} ms`);
    expect(minMs).toBeLessThan(200);
    expect(r.correctCount).toBe(300);
  });
});

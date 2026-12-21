/// <reference types="jest" />

/**
 * Tests against the real Tanzil Uthmani data (src/quran): the text is not
 * NFC-normalized and RefWord.display carries attached marks ("رَيْبَ ۛ", "۞ إِنَّ").
 */
import type { AlignmentResult, RefWord } from '@/types';

import { getRefWords } from '../../quran';
import { alignRecitation } from '../align';
import { evaluateRecitation } from '../evaluate';
import { normalizeWord } from '../normalize';
import { FATIHA_IMLAI, FATIHA_IMLAI_TASHKEEL, measure } from '../__testutils__/helpers';

const statuses = (r: AlignmentResult) => r.words.map((w) => w.status);
const allCorrect = (n: number) => new Array(n).fill('correct');

describe('alignment with real Tanzil data', () => {
  it('Al-Fatiha (1:1–7) vs imla\'i transcript → all correct', () => {
    const ref = getRefWords(1, 1, 7);
    expect(ref).toHaveLength(29);
    expect(statuses(alignRecitation(ref, FATIHA_IMLAI))).toEqual(allCorrect(29));
    expect(statuses(alignRecitation(ref, FATIHA_IMLAI_TASHKEEL))).toEqual(allCorrect(29));
  });

  it('Al-Baqarah 2:1–5 (pause marks, ءا, ئ, small letters) → all correct', () => {
    const ref = getRefWords(2, 1, 5);
    const hyp =
      'الم ذلك الكتاب لا ريب فيه هدى للمتقين ' +
      'الذين يؤمنون بالغيب ويقيمون الصلاة ومما رزقناهم ينفقون ' +
      'والذين يؤمنون بما أنزل إليك وما أنزل من قبلك وبالآخرة هم يوقنون ' +
      'أولئك على هدى من ربهم وأولئك هم المفلحون';
    const r = alignRecitation(ref, hyp);
    expect(r.words.filter((w) => w.status !== 'correct').map((w) => `${w.display}:${w.status}`)).toEqual([]);
    expect(r.extraWords).toEqual([]);
    expect(r.recitedCount).toBe(ref.length);
  });

  it('Ayat al-Kursi (2:255) → all correct', () => {
    const ref = getRefWords(2, 255, 255);
    const hyp =
      'الله لا إله إلا هو الحي القيوم لا تأخذه سنة ولا نوم له ما في السماوات وما في الأرض ' +
      'من ذا الذي يشفع عنده إلا بإذنه يعلم ما بين أيديهم وما خلفهم ولا يحيطون بشيء من علمه ' +
      'إلا بما شاء وسع كرسيه السماوات والأرض ولا يئوده حفظهما وهو العلي العظيم';
    const r = alignRecitation(ref, hyp);
    expect(r.words.filter((w) => w.status !== 'correct').map((w) => `${w.display}:${w.status}`)).toEqual([]);
    expect(r.extraWords).toEqual([]);
  });

  it('verse starting with ۞ (2:26) aligns its first word', () => {
    const ref = getRefWords(2, 26, 26);
    expect(ref[0].display.startsWith('۞')).toBe(true);
    const r = alignRecitation(ref, 'إن الله لا يستحيي أن يضرب مثلا');
    expect(statuses(r).slice(0, 7)).toEqual(allCorrect(7));
    expect(r.recitedCount).toBe(7);
  });

  it('multi-verse recitation stopping in the middle of a verse', () => {
    const ref = getRefWords(112, 1, 4);
    const r = evaluateRecitation(ref, 'أعوذ بالله من الشيطان الرجيم قل هو الله أحد الله الصمد لم يلد');
    expect(statuses(r).slice(0, 8)).toEqual(allCorrect(8));
    expect(statuses(r).slice(8).every((s) => s === 'pending')).toBe(true);
    expect(r.recitedCount).toBe(8);
    expect(r.extraWords).toEqual([]);
    expect(r.words[7]).toMatchObject({ verse: 3, wordIndex: 1, status: 'correct' });
    expect(r.words[8]).toMatchObject({ verse: 3, wordIndex: 2, status: 'pending' });
  });
});

// ---------------------------------------------------------------------------
// Performance on real vocabulary (Al-Baqarah 2:280–286 incl. 2:282)
// ---------------------------------------------------------------------------

function plainTranscript(ref: RefWord[]): string[] {
  return ref.map((w) => normalizeWord(w.display));
}

describe('performance with real data', () => {
  const ref = getRefWords(2, 279, 286).slice(0, 300);

  it('has 300 reference words', () => {
    expect(ref).toHaveLength(300);
  });

  it('300 × ~300 with errors < 200 ms', () => {
    const words = plainTranscript(ref);
    const hyp: string[] = [];
    words.forEach((w, k) => {
      if (k % 29 === 7) return; // skipped
      hyp.push(k % 13 === 4 ? 'كلمة' : w); // misheard
      if (k % 37 === 20) hyp.push('زيادة'); // extra
    });
    const { result: r, firstMs, minMs } = measure(() => alignRecitation(ref, hyp.join(' ')));
    // eslint-disable-next-line no-console
    console.log(`perf real 300×${hyp.length}: first ${firstMs.toFixed(1)} ms, best ${minMs.toFixed(1)} ms`);
    expect(minMs).toBeLessThan(200);
    expect(r.recitedCount).toBe(300);
    const wrong = r.words.filter((w) => w.status === 'wrong').length;
    const missing = r.words.filter((w) => w.status === 'missing').length;
    expect(wrong).toBe(words.filter((_, k) => k % 13 === 4 && k % 29 !== 7).length);
    expect(missing).toBe(words.filter((_, k) => k % 29 === 7).length);
    expect(r.extraWords.every((w) => w === 'زيادة')).toBe(true);
  });

  it('300 × 300 against a different passage < 200 ms', () => {
    const other = plainTranscript(getRefWords(3, 1, 40)).slice(0, 300);
    const { result: r, firstMs, minMs } = measure(() => alignRecitation(ref, other.join(' ')));
    // eslint-disable-next-line no-console
    console.log(`perf real unrelated 300×${other.length}: first ${firstMs.toFixed(1)} ms, best ${minMs.toFixed(1)} ms`);
    expect(minMs).toBeLessThan(200);
    expect(r.correctCount).toBeLessThan(150);
  });
});

import { getRefWords } from '@/quran';

import { isSpellingVariant } from '../differentWord';
import { evaluateRecitation } from '../evaluate';

/** Mushaf-Wort (Original) an einer Stelle, `index` 0-basiert. */
const ref = (surah: number, verse: number, index: number): string =>
  getRefWords(surah, verse, verse)[index].display;

const statuses = (surah: number, verse: number, heard: string, strictWords?: boolean): string[] =>
  evaluateRecitation(getRefWords(surah, verse, verse), heard, { strictWords }).words.map((w) => w.status);

describe('isSpellingVariant', () => {
  it.each([
    [21, 112, 0, 'قال'], // Uthmani: hochgestelltes a
    [12, 25, 8, 'لدى'],
    [69, 11, 2, 'طغى'],
    [12, 82, 0, 'واسأل'],
    [2, 218, 11, 'رحمت'],
    [2, 218, 11, 'رحمة'],
    [2, 3, 3, 'ويقيمون'],
    [2, 3, 4, 'الصلاة'],
    [2, 164, 6, 'الليل'],
  ])('%i:%i Wort %i = %s (nur Schreibweise)', (s, v, i, heard) => {
    expect(isSpellingVariant(ref(s, v, i), heard)).toBe(true);
  });

  it.each([
    [112, 1, 0, 'قال'], // qul / qala
    [97, 1, 0, 'إني'], // inna / inni
    [112, 1, 1, 'هي'],
    [2, 186, 6, 'يجيب'], // udschibu / yudschibu
  ])('%i:%i Wort %i ≠ %s (anderes Wort)', (s, v, i, heard) => {
    expect(isSpellingVariant(ref(s, v, i), heard)).toBe(false);
  });
});

describe('ähnliche, aber andere Wörter (Clips aus tools/model/error-test)', () => {
  it('naʿlamu statt yaʿlamu wird falsch', () => {
    const heard = 'ألا نعلم من خلق وهو اللطيف الخبير';
    expect(statuses(67, 14, heard)).toEqual(['correct', 'wrong', 'correct', 'correct', 'correct', 'correct', 'correct']);
    // Live nachsichtig: dort werden Wörter oft angeschnitten.
    expect(statuses(67, 14, heard, false)).not.toContain('wrong');
  });

  it('zeigt, was gehört wurde', () => {
    const r = evaluateRecitation(getRefWords(67, 14, 14), 'ألا نعلم من خلق وهو اللطيف الخبير');
    expect(r.words[1].heard).toBe('نعلم');
    expect(r.correctCount).toBe(6);
  });

  it('Verschreiber der Erkennung, die kein Koran-Wort ergeben, bleiben richtig', () => {
    expect(statuses(1, 5, 'إياك نعبد وإياك نفتعين')).not.toContain('wrong');
  });

  it('richtig rezitiert, normale Schreibweise → alles richtig', () => {
    expect(statuses(67, 14, 'ألا يعلم من خلق وهو اللطيف الخبير')).not.toContain('wrong');
    expect(statuses(39, 10, 'قل يا عباد الذين آمنوا اتقوا ربكم')).not.toContain('wrong');
  });
});

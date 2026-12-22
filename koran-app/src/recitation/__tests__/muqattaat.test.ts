import { getRefWords, getSurahs } from '@/quran';

import { evaluateRecitation } from '../evaluate';
import { isMuqattaat } from '../muqattaat';

describe('Muqatta‘at', () => {
  it('erkennt genau die 30 Stellen im Koran, alle am Versanfang', () => {
    const found = getSurahs().flatMap((s) => getRefWords(s.number, 1, Infinity).filter((w) => isMuqattaat(w.display)));
    expect(found).toHaveLength(30);
    expect(found.every((w) => w.wordIndex === 0 && (w.verse === 1 || (w.surah === 42 && w.verse === 2)))).toBe(true);
  });

  it('gilt auch für die Whisper-Modelle: „almar“ statt Alif-Lam-Mim ist nicht falsch', () => {
    const r = evaluateRecitation(getRefWords(31, 1, 2), '\u0627\u0644\u0645\u0631 \u062a\u0644\u0643 \u0622\u064a\u0627\u062a \u0627\u0644\u0643\u062a\u0627\u0628 \u0627\u0644\u062d\u0643\u064a\u0645');
    expect(r.words.map((w) => w.status)).toEqual(['unsure', 'correct', 'correct', 'correct', 'correct']);
    expect([r.correctCount, r.recitedCount]).toEqual([4, 4]);
  });
});

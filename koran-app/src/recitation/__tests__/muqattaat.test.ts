import { getRefWords, getSurahs } from '@/quran';

import { isMuqattaat } from '../muqattaat';

describe('Muqatta‘at', () => {
  it('erkennt genau die 30 Stellen im Koran, alle am Versanfang', () => {
    const found = getSurahs().flatMap((s) => getRefWords(s.number, 1, Infinity).filter((w) => isMuqattaat(w.display)));
    expect(found).toHaveLength(30);
    expect(found.every((w) => w.wordIndex === 0 && (w.verse === 1 || (w.surah === 42 && w.verse === 2)))).toBe(true);
  });
});

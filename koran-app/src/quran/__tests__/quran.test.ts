/// <reference types="jest" />

import {
  BISMILLAH,
  TANZIL_ATTRIBUTION,
  getRefWords,
  getSurah,
  getSurahs,
  getVerseWords,
  getVerses,
} from '../index';

// Unabhängige Gegenprobe zur Implementierung: "nur Zeichen" = kein Unicode-Buchstabe/keine Ziffer.
const hasLetter = (s: string) => /[\p{L}\p{Nd}]/u.test(s);
const ANNOTATION_MARKS = /[\u06D6-\u06DC\u06DE\u06E9]/;

const allSurahNumbers = Array.from({ length: 114 }, (_, i) => i + 1);

// Tanzil ist NICHT Unicode-normalisiert (z. B. Schadda vor Kasra). Erwartete Texte daher als
// \u-Escapes, damit kein Editor sie beim Speichern umsortiert (NFC). Sichtbare Form im Kommentar.
const T = {
  /** بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ */
  bismillah:
    '\u0628\u0650\u0633\u0652\u0645\u0650 \u0671\u0644\u0644\u0651\u064E\u0647\u0650 \u0671\u0644\u0631\u0651\u064E\u062D\u0652\u0645\u064E\u0670\u0646\u0650 \u0671\u0644\u0631\u0651\u064E\u062D\u0650\u064A\u0645\u0650',
  /** بِسْمِ */
  bismi: '\u0628\u0650\u0633\u0652\u0645\u0650',
  /** بِّسْمِ – Tanzil-Schreibung der vorangestellten Basmala in Sure 95 und 97 */
  bismiShadda: '\u0628\u0651\u0650\u0633\u0652\u0645\u0650',
  /** ٱلرَّحْمَٰنِ ٱلرَّحِيمِ */
  rahmanRahim:
    '\u0671\u0644\u0631\u0651\u064E\u062D\u0652\u0645\u064E\u0670\u0646\u0650 \u0671\u0644\u0631\u0651\u064E\u062D\u0650\u064A\u0645\u0650',
  /** ٱلْحَمْدُ */
  hamd: '\u0671\u0644\u0652\u062D\u064E\u0645\u0652\u062F\u064F',
  /** الٓمٓ */
  alm: '\u0627\u0644\u0653\u0645\u0653',
  /** بَرَآءَةٌ */
  baraa: '\u0628\u064E\u0631\u064E\u0627\u0653\u0621\u064E\u0629\u064C',
  /** 2:2 ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ – als Anzeige-Wörter */
  v2_2: [
    '\u0630\u064E\u0670\u0644\u0650\u0643\u064E',
    '\u0671\u0644\u0652\u0643\u0650\u062A\u064E\u0670\u0628\u064F',
    '\u0644\u064E\u0627',
    '\u0631\u064E\u064A\u0652\u0628\u064E \u06DB',
    '\u0641\u0650\u064A\u0647\u0650 \u06DB',
    '\u0647\u064F\u062F\u064B\u0649',
    '\u0644\u0651\u0650\u0644\u0652\u0645\u064F\u062A\u0651\u064E\u0642\u0650\u064A\u0646\u064E',
  ],
  /** ۞ إِنَّ (2:26, erstes Wort) */
  rub2_26: '\u06DE \u0625\u0650\u0646\u0651\u064E',
  /** يَسْجُدُونَ ۩ (7:206, letztes Wort) */
  sajda7_206: '\u064A\u064E\u0633\u0652\u062C\u064F\u062F\u064F\u0648\u0646\u064E \u06E9',
  /** مَّرْقَدِنَا ۜ ۗ (36:52, zwei Zeichen hintereinander) */
  double36_52: '\u0645\u0651\u064E\u0631\u0652\u0642\u064E\u062F\u0650\u0646\u064E\u0627 \u06DC \u06D7',
};

describe('Suren', () => {
  it('hat 114 Suren in Reihenfolge 1..114', () => {
    const surahs = getSurahs();
    expect(surahs).toHaveLength(114);
    surahs.forEach((s, i) => expect(s.number).toBe(i + 1));
  });

  it('hat vollständige Infos zu jeder Sure', () => {
    for (const s of getSurahs()) {
      expect(s.nameArabic).toMatch(/[\u0621-\u064A]/);
      expect(s.nameTransliterated.length).toBeGreaterThan(0);
      expect(s.nameGerman.length).toBeGreaterThan(0);
      expect(['meccan', 'medinan']).toContain(s.revelation);
      expect(getVerses(s.number)).toHaveLength(s.verseCount);
    }
  });

  it('kennt bekannte Suren', () => {
    expect(getSurah(1)).toMatchObject({
      nameArabic: 'الفاتحة',
      nameGerman: 'Die Eröffnende',
      verseCount: 7,
      revelation: 'meccan',
    });
    expect(getSurah(2)).toMatchObject({ nameGerman: 'Die Kuh', verseCount: 286, revelation: 'medinan' });
    expect(getSurah(112).nameGerman).toBe('Die Aufrichtigkeit');
    expect(getSurah(114).nameGerman).toBe('Die Menschen');
  });

  it('wirft außerhalb von 1..114', () => {
    for (const n of [0, 115, -1, 1.5, NaN]) {
      expect(() => getSurah(n)).toThrow(RangeError);
      expect(() => getVerses(n)).toThrow(RangeError);
      expect(() => getRefWords(n, 1, 1)).toThrow(RangeError);
    }
  });
});

describe('Verse', () => {
  it('hat insgesamt 6236 Verse', () => {
    const total = allSurahNumbers.reduce((sum, n) => sum + getVerses(n).length, 0);
    expect(total).toBe(6236);
  });

  it('hat die richtige Versanzahl für Al-Fatiha und Al-Baqara', () => {
    expect(getVerses(1)).toHaveLength(7);
    expect(getVerses(2)).toHaveLength(286);
  });

  it('Al-Fatiha Vers 2 beginnt mit ٱلْحَمْدُ', () => {
    expect(getVerses(1)[1].startsWith(T.hamd)).toBe(true);
  });

  it('BISMILLAH ist Vers 1:1', () => {
    expect(BISMILLAH).toBe(T.bismillah);
    expect(getVerses(1)[0]).toBe(BISMILLAH);
  });

  it('entfernt die vorangestellte Basmala aus Vers 1 (außer Sure 1)', () => {
    expect(getVerses(2)[0].startsWith(T.bismi)).toBe(false);
    expect(getVerses(2)[0]).toBe(T.alm);
    for (const n of allSurahNumbers.slice(1)) {
      const first = getVerses(n)[0];
      expect(first.startsWith(T.bismi)).toBe(false);
      expect(first.startsWith(T.bismiShadda)).toBe(false);
      expect(first).not.toContain(T.rahmanRahim);
      expect(first.length).toBeGreaterThan(0);
    }
  });

  it('Sure 9 Vers 1 hat keine Basmala', () => {
    expect(getVerses(9)[0].startsWith(T.baraa)).toBe(true);
    expect(getVerses(9)[0]).not.toContain(T.rahmanRahim);
  });

  it('lässt die Basmala innerhalb von 27:30 unangetastet', () => {
    expect(getVerses(27)[29]).toContain(BISMILLAH);
  });

  it('enthält keine doppelten oder Rand-Leerzeichen', () => {
    for (const n of allSurahNumbers) {
      for (const v of getVerses(n)) {
        expect(v).toBe(v.trim());
        expect(v).not.toMatch(/\s{2}|[^\S ]/);
      }
    }
  });
});

describe('getRefWords', () => {
  it('Invariante: Anzeige-Wörter ergeben zusammen genau den Vers (alle 6236 Verse)', () => {
    let checked = 0;
    for (const n of allSurahNumbers) {
      const verses = getVerses(n);
      const words = getRefWords(n, 1, verses.length);
      const byVerse = new Map<number, string[]>();
      for (const w of words) {
        const list = byVerse.get(w.verse) ?? [];
        list.push(w.display);
        byVerse.set(w.verse, list);
      }
      verses.forEach((text, i) => {
        const displays = byVerse.get(i + 1);
        if (!displays || displays.join(' ') !== text) {
          throw new Error(`Invariante verletzt in ${n}:${i + 1}`);
        }
        checked++;
      });
    }
    expect(checked).toBe(6236);
  });

  it('kein Wort besteht nur aus Koran-Zeichen; wordIndex zählt fortlaufend', () => {
    for (const n of allSurahNumbers) {
      const words = getRefWords(n, 1, Infinity);
      let expectedIndex = 0;
      let prevVerse = 0;
      for (const w of words) {
        if (!hasLetter(w.display)) throw new Error(`Nur-Zeichen-Wort in ${n}:${w.verse}: "${w.display}"`);
        if (w.verse !== prevVerse) {
          expectedIndex = 0;
          prevVerse = w.verse;
        }
        expect(w.wordIndex).toBe(expectedIndex++);
        expect(w.surah).toBe(n);
      }
    }
  });

  it('enthält die Koran-Zeichen im Text (Pausenzeichen, ۞, ۩) und hängt sie richtig an', () => {
    expect(getRefWords(2, 2, 2).map((w) => w.display)).toEqual(T.v2_2);
    // 2:26 beginnt mit ۞ → vor das erste Wort
    const v26 = getRefWords(2, 26, 26);
    expect(v26[0].display).toBe(T.rub2_26);
    expect(v26[0].wordIndex).toBe(0);
    // 7:206 endet mit ۩ → an das letzte Wort
    const v206 = getRefWords(7, 206, 206);
    expect(v206[v206.length - 1].display).toBe(T.sajda7_206);
    // 36:52: zwei Zeichen hintereinander
    expect(getRefWords(36, 52, 52).some((w) => w.display === T.double36_52)).toBe(true);

    const markCount = allSurahNumbers
      .flatMap((n) => getRefWords(n, 1, Infinity))
      .filter((w) => ANNOTATION_MARKS.test(w.display)).length;
    expect(markCount).toBeGreaterThan(0);
  });

  it('getRefWords(2, 1, 5) liefert die Verse 1–5 mit richtigen Versnummern', () => {
    const words = getRefWords(2, 1, 5);
    expect(words[0]).toEqual({ surah: 2, verse: 1, wordIndex: 0, display: T.alm });
    expect([...new Set(words.map((w) => w.verse))]).toEqual([1, 2, 3, 4, 5]);
    for (let v = 1; v <= 5; v++) {
      const text = words
        .filter((w) => w.verse === v)
        .map((w) => w.display)
        .join(' ');
      expect(text).toBe(getVerses(2)[v - 1]);
    }
    // Versnummern sind aufsteigend sortiert
    words.forEach((w, i) => i > 0 && expect(w.verse).toBeGreaterThanOrEqual(words[i - 1].verse));
  });

  it('begrenzt toVerse auf die Versanzahl', () => {
    const words = getRefWords(1, 6, 99);
    expect([...new Set(words.map((w) => w.verse))]).toEqual([6, 7]);
    expect(getRefWords(114, 1, Infinity)).toEqual(getRefWords(114, 1, 6));
  });

  it('liefert [] bei toVerse < fromVerse und wirft bei ungültigem fromVerse', () => {
    expect(getRefWords(1, 3, 2)).toEqual([]);
    expect(() => getRefWords(1, 0, 3)).toThrow(RangeError);
    expect(() => getRefWords(1, 8, 9)).toThrow(RangeError);
    expect(() => getRefWords(1, 1, NaN)).toThrow(RangeError);
  });

  it('Al-Fatiha hat 29 Wörter (mit Basmala)', () => {
    expect(getRefWords(1, 1, 7)).toHaveLength(29);
  });
});

describe('Lizenz', () => {
  it('nennt Tanzil mit Link', () => {
    expect(TANZIL_ATTRIBUTION).toContain('Tanzil');
    expect(TANZIL_ATTRIBUTION).toContain('https://tanzil.net');
    expect(TANZIL_ATTRIBUTION).toContain('CC BY 3.0');
  });
});

describe('getVerseWords', () => {
  it('counts exactly like the recognition in all 6236 verses and keeps the text unchanged', () => {
    let verses = 0;
    const off: string[] = [];
    for (const { number, verseCount } of getSurahs()) {
      const shown = getVerseWords(number);
      const texts = getVerses(number);
      expect(shown).toHaveLength(verseCount);
      const perVerse = new Map<number, number>();
      for (const w of getRefWords(number, 1, verseCount)) perVerse.set(w.verse, (perVerse.get(w.verse) ?? 0) + 1);
      shown.forEach((ws, i) => {
        verses++;
        if (ws.length !== perVerse.get(i + 1) || ws.join(' ') !== texts[i]) off.push(`${number}:${i + 1}`);
      });
    }
    expect(verses).toBe(6236);
    expect(off).toEqual([]);
  });
});

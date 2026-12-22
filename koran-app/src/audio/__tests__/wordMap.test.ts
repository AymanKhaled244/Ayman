/// <reference types="jest" />
import { getRefWords, getSurahs } from '@/quran';

import { chapterAudioUrl, timingUrl, wordAudioUrl, wordAudioUrlFromNumber } from '../urls';
import { DEFAULT_RECITER_ID, RECITERS, getReciter, isReciterId, reciterLabel } from '../reciters';
import {
  exceptionKeys,
  ourToSourcePosition,
  ourWordCount,
  sourceToOurRange,
  sourceWordCount,
  verseException,
  wordAudioNumber,
} from '../wordMap';

function wordCount(surah: number, verse: number): number {
  return getRefWords(surah, verse, verse).length;
}

describe('reciters', () => {
  it('has unique ids and the default exists', () => {
    const ids = RECITERS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(isReciterId(DEFAULT_RECITER_ID)).toBe(true);
    expect(isReciterId('nope')).toBe(false);
    expect(isReciterId(7)).toBe(false);
  });

  it('falls back to Alafasy for unknown ids', () => {
    expect(getReciter('nope').id).toBe('alafasy');
    expect(getReciter(undefined).id).toBe('alafasy');
    expect(getReciter('minshawi').qdcId).toBe(9);
  });

  it('adds the style only when two entries share a name', () => {
    expect(reciterLabel(getReciter('alafasy'))).toBe('Mishary Rashid Alafasy');
    expect(reciterLabel(getReciter('husary-muallim'))).toContain('Muallim');
  });
});

describe('url builders', () => {
  it('builds chapter audio and timing urls', () => {
    const alafasy = getReciter('alafasy');
    expect(chapterAudioUrl(alafasy, 1)).toBe('https://download.quranicaudio.com/qdc/mishari_al_afasy/murattal/1.mp3');
    expect(chapterAudioUrl(getReciter('sudais'), 114)).toBe(
      'https://download.quranicaudio.com/qdc/abdurrahmaan_as_sudais/murattal/114.mp3',
    );
    expect(timingUrl(alafasy, 2)).toBe(
      'https://api.qurancdn.com/api/qdc/audio/reciters/7/audio_files?chapter=2&segments=true',
    );
    expect(() => chapterAudioUrl(alafasy, 0)).toThrow(RangeError);
    expect(() => timingUrl(alafasy, 115)).toThrow(RangeError);
  });

  it('pads word audio numbers', () => {
    expect(wordAudioUrlFromNumber(1, 1, 1)).toBe('https://audio.qurancdn.com/wbw/001_001_001.mp3');
    expect(wordAudioUrlFromNumber(2, 255, 12)).toBe('https://audio.qurancdn.com/wbw/002_255_012.mp3');
  });

  it('maps our words to word audio files (simple verse)', () => {
    expect(wordAudioUrl(1, 1, 0)).toBe('https://audio.qurancdn.com/wbw/001_001_001.mp3');
    expect(wordAudioUrl(1, 7, 8)).toBe('https://audio.qurancdn.com/wbw/001_007_009.mp3');
  });
});

describe('wordAudioNumber', () => {
  it('numbers files by word position – pause marks do NOT get a number (2:2 has two ۛ)', () => {
    // ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ  → CDN: 001…007 (008/009 = 404)
    expect([0, 1, 2, 3, 4, 5, 6].map((i) => wordAudioNumber(2, 2, i))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(wordAudioUrl(2, 2, 6)).toBe('https://audio.qurancdn.com/wbw/002_002_007.mp3');
  });

  it('ignores a leading ۞ (2:26)', () => {
    expect(wordAudioNumber(2, 26, 0)).toBe(1);
    expect(wordAudioNumber(2, 26, 38)).toBe(39);
  });

  it('uses the source position in mismatched verses (merged words share one file)', () => {
    // 37:130 سَلَٰمٌ عَلَىٰٓ إِلْ يَاسِينَ – quran.com: „إِلْ يَاسِينَ“ ist ein Wort
    expect([0, 1, 2, 3].map((i) => wordAudioNumber(37, 130, i))).toEqual([1, 2, 3, 3]);
    // 8:6 … بَعْدَ مَا … → 4, 4, danach eins weniger
    expect([2, 3, 4, 5, 11].map((i) => wordAudioNumber(8, 6, i))).toEqual([3, 4, 4, 5, 11]);
  });

  it('returns null outside the verse', () => {
    expect(wordAudioNumber(1, 1, 4)).toBeNull();
    expect(wordAudioNumber(1, 8, 0)).toBeNull();
    expect(wordAudioNumber(115, 1, 0)).toBeNull();
    expect(wordAudioNumber(1, 1, -1)).toBeNull();
    expect(wordAudioUrl(1, 1, 4)).toBeNull();
  });

  it('ourWordCount agrees with getRefWords', () => {
    for (const [s, v] of [[1, 1], [2, 2], [2, 26], [8, 6], [36, 52], [2, 282]]) {
      expect(ourWordCount(s, v)).toBe(getRefWords(s, v, v).length);
    }
    expect(ourWordCount(1, 99)).toBe(0);
  });
});

describe('source ↔ our word mapping', () => {
  it('is 1:1 for normal verses', () => {
    expect(sourceToOurRange(1, 7, 1, 9)).toEqual([0, 0]);
    expect(sourceToOurRange(1, 7, 9, 9)).toEqual([8, 8]);
    expect(sourceToOurRange(1, 7, 10, 9)).toBeNull();
    expect(sourceToOurRange(1, 7, 0, 9)).toBeNull();
    expect(ourToSourcePosition(1, 7, 8, 9)).toBe(9);
    expect(sourceWordCount(1, 7, 9)).toBe(9);
  });

  it('maps a merged source word onto both of our words (8:6 بَعْدَ مَا)', () => {
    const n = wordCount(8, 6);
    expect(n).toBe(12);
    expect(sourceWordCount(8, 6, n)).toBe(11);
    expect(sourceToOurRange(8, 6, 3, n)).toEqual([2, 2]);
    expect(sourceToOurRange(8, 6, 4, n)).toEqual([3, 4]);
    expect(sourceToOurRange(8, 6, 5, n)).toEqual([5, 5]);
    expect(sourceToOurRange(8, 6, 11, n)).toEqual([11, 11]);
    expect(sourceToOurRange(8, 6, 12, n)).toBeNull();
    expect(ourToSourcePosition(8, 6, 4, n)).toBe(4);
    expect(ourToSourcePosition(8, 6, 5, n)).toBe(5);
  });

  it('refuses to map when our word count no longer matches the exception list', () => {
    expect(sourceToOurRange(8, 6, 4, 13)).toBeNull();
    expect(ourToSourcePosition(8, 6, 4, 13)).toBeNull();
  });

  it('exception list matches our current tokenisation (catches text/tokeniser drift)', () => {
    const keys = exceptionKeys();
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      const [s, v] = key.split(':').map(Number);
      const ex = verseException(s, v)!;
      expect({ key, ours: wordCount(s, v) }).toEqual({ key, ours: ex.ours });
      if (ex.map) {
        expect(ex.map).toHaveLength(ex.source);
        // Jedes unserer Wörter genau einmal abgedeckt, in Reihenfolge
        const covered: number[] = [];
        for (const [a, b] of ex.map) for (let i = a; i <= b; i++) covered.push(i);
        expect(covered).toEqual(Array.from({ length: ex.ours }, (_, i) => i));
      }
    }
  });

  it('every word of the Quran gets a word-audio file number within the source word count', () => {
    let total = 0;
    for (const surah of getSurahs()) {
      for (const w of getRefWords(surah.number, 1, Infinity)) {
        total++;
        const n = wordAudioNumber(w.surah, w.verse, w.wordIndex);
        const count = getRefWords(w.surah, w.verse, w.verse).length;
        if (n === null || n < 1 || n > sourceWordCount(w.surah, w.verse, count)) {
          throw new Error(`kein gültiges Wort-Audio für ${w.surah}:${w.verse}:${w.wordIndex}`);
        }
      }
    }
    expect(total).toBe(77433);
  });
});

/// <reference types="jest" />
import { getRefWords, getSurahs } from '@/quran';

import { reciterCredits } from '../credits';
import { RECITER_GROUPS, RECITERS, getReciter } from '../reciters';
import { buildTimeline, highlightAt, parseMp3quranTiming } from '../segments';
import { sourceFor } from '../sources';
import { MP3QURAN_WORDS } from '../wordMap';

describe('sources', () => {
  it('gives every reciter a source and every group a reciter', () => {
    for (const r of RECITERS) expect(sourceFor(r).audioUrl(114)).toMatch(/^https:\/\/.+114\.mp3$/);
    for (const g of RECITER_GROUPS) expect(RECITERS.some((r) => r.group === g.id)).toBe(true);
    expect(new Set(RECITERS.map((r) => sourceFor(r).key)).size).toBe(RECITERS.length);
  });

  it('switches the source with one order', () => {
    const husary = getReciter('husary');
    const mp3 = sourceFor(husary, ['mp3quran', 'quranCom']);
    expect(mp3.audioUrl(2)).toBe('https://cdn.mp3quran.net/audio/mahmoud-husary/r1/002.mp3');
    expect(mp3.timingUrl(2)).toBe('https://api.mp3quran.net/v4/recitations/mahmoud-husary/r1/surahs/2/word-timings');
    const qdc = sourceFor(husary, ['quranCom', 'mp3quran']);
    expect(qdc.audioUrl(2)).toBe('https://download.quranicaudio.com/qdc/khalil_al_husary/murattal/2.mp3');
    expect(qdc.timingUrl(2)).toBe('https://api.qurancdn.com/api/qdc/audio/reciters/6/audio_files?chapter=2&segments=true');
    expect(sourceFor(getReciter('dosari'), ['quranCom']).audioUrl(1)).toBe('https://download.quranicaudio.com/quran/yasser_ad-dussary/001.mp3');
  });

  it('falls back to the other source when the preferred one does not have the reciter', () => {
    expect(sourceFor(getReciter('abdulbasit')).id).toBe('quranCom');
    expect(sourceFor(getReciter('banna'), ['quranCom', 'mp3quran']).id).toBe('mp3quran');
  });

  it('rejects surahs that do not exist', () => {
    for (const r of [getReciter('husary'), getReciter('abdulbasit')]) {
      expect(() => sourceFor(r).audioUrl(0)).toThrow(RangeError);
      expect(() => sourceFor(r).timingUrl(115)).toThrow(RangeError);
    }
  });

  it('keeps the old Abdul Basit setting working', () => {
    expect(getReciter('abdulbasit-mujawwad').id).toBe('abdulbasit');
  });

  it('credits every reciter under its source', () => {
    const [mp3, qdc] = reciterCredits().split('\n');
    expect(mp3).toContain('Yasser Ad-Dosari');
    expect(qdc).toBe('Quran Foundation: Abdul Basit Abdus-Samad.');
  });
});

describe('parseMp3quranTiming', () => {
  // Al-Ichlas als erfundenes Beispiel: 112:1 „huwa“ wiederholt, 112:3 Wort 2 nur geschätzt, 112:4 beginnt vor dem Ende von 112:3
  const json = (surah = 112) => ({
    data: {
      surah,
      words: [
        [1, 1, 1000, 1500, 1], [1, 2, 1500, 1900, 1], [1, 2, 2000, 2400, 2], [1, 3, 2400, 3000, 1], [1, 4, 3000, 3600, 1],
        [2, 1, 4000, 4600, 1], [2, 2, 4600, 5200, 1],
        [3, 1, 6000, 6300, 1], [3, 2, 6300, 6700, 1], [3, 3, 6700, 7000, 1], [3, 4, 7000, 7700, 1],
        [4, 1, 7600, 8000, 1], [4, 2, 8000, 8600, 1], [4, 3, 8500, 9000, 1], [4, 4, 9000, 9500, 1], [4, 5, 9500, 9900, 1],
      ],
      estimated: [8],
    },
  });
  const counts = (v: number) => [4, 2, 4, 5][v - 1] ?? 0;
  const timing = parseMp3quranTiming(json(), 112, 'mp3quran:x/r1');
  const at = (ms: number, versesOnly = false) => highlightAt(buildTimeline(timing, counts, { words: MP3QURAN_WORDS, versesOnly }), ms, counts);

  it('marks the word that is sounding, also when it is repeated', () => {
    expect(at(1200)).toEqual({ verse: 1, words: [0, 0] });
    expect(at(1700)).toEqual({ verse: 1, words: [1, 1] });
    expect(at(2200)).toEqual({ verse: 1, words: [1, 1] });
    expect(at(8550)).toEqual({ verse: 4, words: [2, 2] });
  });

  it('never marks a guessed word', () => {
    expect(timing.verses[2].segments.map((s) => s.position)).toEqual([1, 3, 4]);
  });

  it('ends a verse where the next one begins', () => {
    expect(timing.verses[2]).toMatchObject({ fromMs: 6000, toMs: 7600 });
    expect(timing.verses[3]).toMatchObject({ fromMs: 7600, toMs: 9900 });
  });

  it('marks only the verse where the times do not fit the recording', () => {
    expect(at(1700, true)).toEqual({ verse: 1, words: null });
  });

  it('rejects junk and the wrong surah', () => {
    expect(() => parseMp3quranTiming(json(111), 112, 'x')).toThrow();
    for (const bad of [null, {}, { data: { surah: 112 } }, { data: { surah: 112, words: [] } }]) expect(() => parseMp3quranTiming(bad, 112, 'x')).toThrow();
  });

  it('has a word map that fits our text', () => {
    for (const [key, ex] of Object.entries(MP3QURAN_WORDS)) {
      const [s, v] = key.split(':').map(Number);
      expect(getRefWords(s, v, v)).toHaveLength(ex.ours);
      expect(ex.map?.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i))).toEqual(Array.from({ length: ex.ours }, (_, i) => i));
    }
    expect(getSurahs()).toHaveLength(114);
  });
});

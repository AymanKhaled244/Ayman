/// <reference types="jest" />
import {
  claimAudio,
  currentAudioOwner,
  isRecordingActive,
  releaseAudio,
  resetAudioFocus,
  setRecordingActive,
  subscribeRecording,
} from '../audioFocus';
import { formatRate, isWordInRange, nextRate, pickAudioUrl, repeatSeekTarget, verseWordCounts } from '../playback';
import { getReciter } from '../reciters';
import type { ChapterTiming } from '../segments';
import { sourceFor } from '../sources';

const alafasy = sourceFor(getReciter('alafasy'), ['quranCom']);

function timingWith(audioUrl: string | null): ChapterTiming {
  return { surah: 1, recitation: 'quranCom:7', audioUrl, verses: [] };
}

describe('pickAudioUrl', () => {
  it('uses our url by default', () => {
    expect(pickAudioUrl(alafasy, 1, null)).toBe('https://download.quranicaudio.com/qdc/mishari_al_afasy/murattal/1.mp3');
  });

  it('follows the timing file when it is on a trusted host', () => {
    const other = 'https://download.quranicaudio.com/qdc/mishari_al_afasy/streaming/mp3/1.mp3';
    expect(pickAudioUrl(alafasy, 1, timingWith(other))).toBe(other);
  });

  it('ignores untrusted hosts', () => {
    expect(pickAudioUrl(alafasy, 1, timingWith('https://evil.example/1.mp3'))).toContain('download.quranicaudio.com/qdc/mishari');
    expect(pickAudioUrl(alafasy, 1, timingWith('http://download.quranicaudio.com/x.mp3'))).toContain('/murattal/1.mp3');
  });
});

describe('repeat and rate helpers', () => {
  it('jumps back at the end of the verse', () => {
    const w = { fromMs: 1000, toMs: 5000 };
    expect(repeatSeekTarget(w, 3000)).toBeNull();
    expect(repeatSeekTarget(w, 4950)).toBe(1000);
    expect(repeatSeekTarget(w, 7000)).toBe(1000);
    expect(repeatSeekTarget(null, 7000)).toBeNull();
  });

  it('cycles rates and formats them in German', () => {
    expect(nextRate(1)).toBe(1.25);
    expect(nextRate(1.25)).toBe(0.75);
    expect(nextRate(0.75)).toBe(1);
    expect(nextRate(3)).toBe(0.75);
    expect(formatRate(0.75)).toBe('0,75×');
    expect(formatRate(1)).toBe('1×');
  });

  it('isWordInRange', () => {
    expect(isWordInRange([3, 4], 3)).toBe(true);
    expect(isWordInRange([3, 4], 4)).toBe(true);
    expect(isWordInRange([3, 4], 5)).toBe(false);
    expect(isWordInRange(null, 0)).toBe(false);
  });

  it('counts our words per verse', () => {
    expect(verseWordCounts(1)).toEqual([4, 4, 2, 3, 4, 3, 9]);
    expect(verseWordCounts(2)).toHaveLength(286);
  });
});

describe('audioFocus', () => {
  beforeEach(() => resetAudioFocus());

  it('lets the newcomer win and stops the previous player', () => {
    const stopA = jest.fn();
    const stopB = jest.fn();
    expect(claimAudio('recitation', stopA)).toBe(true);
    expect(claimAudio('word', stopB)).toBe(true);
    expect(stopA).toHaveBeenCalledTimes(1);
    expect(currentAudioOwner()).toBe('word');
    releaseAudio(stopA); // nicht mehr Halter → nichts passiert
    expect(currentAudioOwner()).toBe('word');
    releaseAudio(stopB);
    expect(currentAudioOwner()).toBeNull();
  });

  it('re-claiming with the same stop does not stop itself', () => {
    const stop = jest.fn();
    claimAudio('recitation', stop);
    claimAudio('recitation', stop);
    expect(stop).not.toHaveBeenCalled();
  });

  it('never plays while recording and stops playback when recording starts', () => {
    const stop = jest.fn();
    const seen: boolean[] = [];
    const unsub = subscribeRecording((r) => seen.push(r));
    claimAudio('recitation', stop);
    setRecordingActive(true);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(isRecordingActive()).toBe(true);
    expect(claimAudio('word', jest.fn())).toBe(false);
    setRecordingActive(true); // keine doppelte Meldung
    setRecordingActive(false);
    expect(claimAudio('word', jest.fn())).toBe(true);
    expect(seen).toEqual([true, false]);
    unsub();
  });

  it('swallows errors thrown by stop', () => {
    claimAudio('recitation', () => {
      throw new Error('boom');
    });
    expect(() => claimAudio('word', jest.fn())).not.toThrow();
  });
});

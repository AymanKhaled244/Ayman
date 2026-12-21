/// <reference types="jest" />
import {
  addLearned,
  countLearned,
  isLearnedIn,
  parseProgress,
  removeLearned,
  serializeProgress,
  type LearnedMap,
} from '../progressLogic';

describe('learned verses', () => {
  it('adds verses sorted and without duplicates', () => {
    let map: LearnedMap = {};
    map = addLearned(map, 2, 5);
    map = addLearned(map, 2, 1);
    map = addLearned(map, 2, 5);
    expect(map).toEqual({ '2': [1, 5] });
    expect(countLearned(map, 2)).toBe(2);
    expect(isLearnedIn(map, 2, 5)).toBe(true);
    expect(isLearnedIn(map, 2, 4)).toBe(false);
    expect(isLearnedIn(map, 3, 1)).toBe(false);
  });

  it('returns the same object when nothing changes', () => {
    const map: LearnedMap = { '1': [1] };
    expect(addLearned(map, 1, 1)).toBe(map);
    expect(removeLearned(map, 1, 2)).toBe(map);
    expect(addLearned(map, 0, 1)).toBe(map);
    expect(addLearned(map, 115, 1)).toBe(map);
    expect(addLearned(map, 1, 0)).toBe(map);
  });

  it('removes verses and drops empty surahs', () => {
    let map: LearnedMap = { '1': [1, 2] };
    map = removeLearned(map, 1, 1);
    expect(map).toEqual({ '1': [2] });
    map = removeLearned(map, 1, 2);
    expect(map).toEqual({});
    expect(countLearned(map, 1)).toBe(0);
  });

  it('does not mutate the input', () => {
    const map: LearnedMap = { '1': [1] };
    addLearned(map, 1, 2);
    removeLearned(map, 1, 1);
    expect(map).toEqual({ '1': [1] });
  });
});

describe('parseProgress', () => {
  it('handles missing and broken data', () => {
    expect(parseProgress(null)).toEqual({ learned: {}, lastPosition: null });
    expect(parseProgress('nope')).toEqual({ learned: {}, lastPosition: null });
  });

  it('cleans invalid entries', () => {
    const raw = JSON.stringify({
      learned: { '2': [3, 1, 3, -1, 'x', 2.5], '999': [1], abc: [1], '5': [] },
      lastPosition: { surah: 2, verse: 255 },
    });
    expect(parseProgress(raw)).toEqual({ learned: { '2': [1, 3] }, lastPosition: { surah: 2, verse: 255 } });
  });

  it('drops an invalid last position', () => {
    expect(parseProgress('{"lastPosition":{"surah":0,"verse":1}}').lastPosition).toBeNull();
  });

  it('round-trips', () => {
    const data = { learned: { '1': [1, 2, 3] }, lastPosition: { surah: 1, verse: 3 } };
    expect(parseProgress(serializeProgress(data))).toEqual(data);
  });
});

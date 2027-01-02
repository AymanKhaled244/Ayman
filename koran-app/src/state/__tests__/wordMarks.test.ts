/// <reference types="jest" />
import { memorizeMarks, practiceMarks, sameMarks } from '../wordMarks';

describe('practiceMarks', () => {
  it('returns null for verses without result or only pending words', () => {
    expect(practiceMarks(undefined, 3)).toBeNull();
    expect(practiceMarks(['pending', 'pending'], 2)).toBeNull();
  });

  it('maps statuses to marks, pending stays plain', () => {
    expect(practiceMarks(['correct', 'wrong', 'missing', 'pending'], 4)).toEqual([
      'correct',
      'wrong',
      'missing',
      'plain',
    ]);
  });
});

describe('memorizeMarks', () => {
  it('shows verses before the start verse normally', () => {
    expect(memorizeMarks(1, 3, 2, new Set(), new Map())).toBeNull();
  });

  it('hides unrevealed words and flashes wrong ones', () => {
    expect(memorizeMarks(2, 3, 2, new Set(['2:0']), new Map([['2:0', 'vowel'], ['2:2', 'missing']]))).toEqual(['vowel', 'hidden', 'hiddenMissing']);
  });

  it('returns null once a verse is fully revealed', () => {
    expect(memorizeMarks(2, 2, 1, new Set(['2:0', '2:1']), new Map())).toBeNull();
  });
});

describe('sameMarks', () => {
  it('compares by content', () => {
    expect(sameMarks(null, null)).toBe(true);
    expect(sameMarks(['plain'], ['plain'])).toBe(true);
    expect(sameMarks(['plain'], ['hidden'])).toBe(false);
    expect(sameMarks(['plain'], null)).toBe(false);
  });
});

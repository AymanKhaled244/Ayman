import { addRecording, formatRecording, parseRecordings, removeRecording, savedMistakes, type Recording, type SavedMistake } from '../logic';

const entry = (id: string, createdAt: number): Recording => ({
  id,
  createdAt,
  surah: 112,
  fromVerse: 1,
  toVerse: 4,
  seconds: 12,
  correct: 14,
  recited: 15,
  file: `${id}.wav`,
});

describe('gespeicherte Aufnahmen', () => {
  it('die neueste steht vorn', () => {
    const list = addRecording(addRecording([], entry('a', 1000)), entry('b', 2000));
    expect(list.map((r) => r.id)).toEqual(['b', 'a']);
  });

  it('löschen entfernt nur die eine', () => {
    expect(removeRecording([entry('b', 2), entry('a', 1)], 'b').map((r) => r.id)).toEqual(['a']);
  });

  it('kaputte Einträge fallen weg, der Rest bleibt', () => {
    const raw = JSON.stringify([entry('a', 1), { id: 'x' }, null, 5, { ...entry('c', 3), surah: 999 }]);
    expect(parseRecordings(raw).map((r) => r.id)).toEqual(['a']);
    expect(parseRecordings('{oops')).toEqual([]);
    expect(parseRecordings(null)).toEqual([]);
  });

  it('alte Einträge ohne Fehlerliste gehen weiter, eine kaputte Liste kostet nicht die Aufnahme', () => {
    const good: SavedMistake = { kind: 'wrong', verse: 2, wordIndex: 1, heard: 'x', startMs: 100, endMs: 900 };
    const raw = JSON.stringify([
      { ...entry('neu', 3), mistakes: [good, null, { ...good, kind: 'egal' }, { ...good, startMs: 'x' }, { ...good, heard: 5 }] },
      { ...entry('kaputt', 2), mistakes: 'x' },
      entry('alt', 1),
    ]);
    expect(parseRecordings(raw)).toEqual([{ ...entry('neu', 3), mistakes: [good] }, entry('kaputt', 2), entry('alt', 1)]);
  });

  it('merkt sich jede markierte Stelle mit ihrer Zeit, in der Reihenfolge des Textes', () => {
    const clip = { startMs: 100, endMs: 900 };
    const list = savedMistakes({
      correct: 3,
      recited: 6,
      unheard: 0,
      mistakes: [
        { kind: 'wrong', verse: 1, wordIndex: 3, expected: 'a', heard: 'b', clip },
        { kind: 'missing', verse: 2, wordIndex: 0, expected: 'c', heard: undefined, clip },
        { kind: 'vowel', verse: 3, wordIndex: 0, expected: 'ohne Zeit' },
      ],
      unsure: [{ verse: 1, wordIndex: 1, expected: 'd', clip }],
    });
    expect(list).toStrictEqual([
      { kind: 'unsure', verse: 1, wordIndex: 1, ...clip },
      { kind: 'wrong', verse: 1, wordIndex: 3, heard: 'b', ...clip },
      { kind: 'missing', verse: 2, wordIndex: 0, ...clip },
    ]);
  });

  it('beschreibt eine Aufnahme mit Sure, Versen und Ergebnis', () => {
    expect(formatRecording(entry('a', 0), 'Al-Ikhlaas')).toEqual({
      title: 'Al-Ikhlaas · Vers 1–4',
      detail: '0:12 · 14 von 15 richtig',
    });
    expect(formatRecording({ ...entry('a', 0), toVerse: 1, seconds: 75 }, 'Al-Ikhlaas')).toEqual({
      title: 'Al-Ikhlaas · Vers 1',
      detail: '1:15 · 14 von 15 richtig',
    });
  });
});

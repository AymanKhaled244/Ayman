import { addRecording, formatRecording, parseRecordings, removeRecording, type Recording } from '../logic';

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

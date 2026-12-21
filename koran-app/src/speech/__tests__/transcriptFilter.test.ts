import { cleanTranscript, collapseRepetitions } from '../transcriptFilter';

describe('cleanTranscript', () => {
  it('leere oder nicht-arabische Ausgabe → "" (Nichts erkannt)', () => {
    expect(cleanTranscript('')).toBe('');
    expect(cleanTranscript(null)).toBe('');
    expect(cleanTranscript('   ')).toBe('');
    expect(cleanTranscript(' Thank you.')).toBe('');
    expect(cleanTranscript('...')).toBe('');
    expect(cleanTranscript('[Music]')).toBe('');
  });

  it('typische Halluzinationen → ""', () => {
    expect(cleanTranscript('شكرا')).toBe('');
    expect(cleanTranscript(' شكراً لكم على المشاهدة.')).toBe('');
    expect(cleanTranscript('ترجمة نانسي قنقر')).toBe('');
    expect(cleanTranscript('اشتركوا في القناة')).toBe('');
    expect(cleanTranscript('[موسيقى]')).toBe('');
    expect(cleanTranscript('شكرا شكرا شكرا شكرا')).toBe('');
  });

  it('echte Rezitation bleibt erhalten', () => {
    const text = 'بسم الله الرحمن الرحيم الحمد لله رب العالمين';
    expect(cleanTranscript(` ${text} `)).toBe(text);
  });

  it('zwei gleiche Wörter hintereinander (89:21 "دكا دكا") bleiben erhalten', () => {
    expect(cleanTranscript('كلا إذا دكت الأرض دكا دكا')).toBe('كلا إذا دكت الأرض دكا دكا');
  });

  it('Wiederholungsschleifen werden auf eine Wiederholung gekürzt', () => {
    expect(cleanTranscript('الحمد لله رب العالمين العالمين العالمين العالمين العالمين')).toBe(
      'الحمد لله رب العالمين',
    );
    expect(cleanTranscript('الرحمن الرحيم مالك يوم الدين مالك يوم الدين مالك يوم الدين')).toBe(
      'الرحمن الرحيم مالك يوم الدين',
    );
  });

  it('Anmerkungen in Klammern werden entfernt', () => {
    expect(cleanTranscript('[موسيقى] قل هو الله أحد (تصفيق)')).toBe('قل هو الله أحد');
  });
});

describe('collapseRepetitions', () => {
  it('lässt kurze Wiederholungen (< 3) stehen', () => {
    expect(collapseRepetitions(['a', 'b', 'a', 'b'])).toEqual(['a', 'b', 'a', 'b']);
  });
  it('kürzt Phrasen-Schleifen', () => {
    expect(collapseRepetitions(['x', 'a', 'b', 'a', 'b', 'a', 'b', 'y'])).toEqual(['x', 'a', 'b', 'y']);
  });
});

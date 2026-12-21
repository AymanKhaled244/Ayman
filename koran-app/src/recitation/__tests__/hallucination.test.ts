/// <reference types="jest" />

import { cleanTranscript } from '../hallucination';

describe('cleanTranscript', () => {
  it('keeps a normal transcript (original spelling, punctuation removed)', () => {
    expect(cleanTranscript('بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ.')).toBe('بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ');
    expect(cleanTranscript('الحمد لله، رب العالمين')).toBe('الحمد لله رب العالمين');
  });

  it('returns "" for empty input and pure noise', () => {
    expect(cleanTranscript('')).toBe('');
    expect(cleanTranscript('   ')).toBe('');
    expect(cleanTranscript('[موسيقى]')).toBe('');
    expect(cleanTranscript('(تصفيق)')).toBe('');
    expect(cleanTranscript('[BLANK_AUDIO]')).toBe('');
    expect(cleanTranscript('♪ ♪ ♪')).toBe('');
    expect(cleanTranscript('Thank you for watching!')).toBe('');
    expect(cleanTranscript('شكرا للمشاهدة')).toBe('');
    expect(cleanTranscript('شكراً لكم على المشاهدة.')).toBe('');
    expect(cleanTranscript('اشتركوا في القناة')).toBe('');
    expect(cleanTranscript('ترجمة نانسي قنقر')).toBe('');
    expect(cleanTranscript('موسيقى')).toBe('');
    expect(cleanTranscript('شكرا')).toBe('');
    expect(cleanTranscript('123 ...')).toBe('');
  });

  it('removes bracketed segments, Latin text and known phrases around real words', () => {
    expect(cleanTranscript('[موسيقى] قل هو الله أحد (music) شكرا للمشاهدة')).toBe('قل هو الله أحد');
    expect(cleanTranscript('قل هو الله أحد Subtitles by Amara.org الله الصمد')).toBe('قل هو الله أحد الله الصمد');
    expect(cleanTranscript('<|endoftext|> الله الصمد {x}')).toBe('الله الصمد');
    expect(cleanTranscript('قل أعوذ برب الفلق اشتركوا في القناة ترجمة نانسي قنقر')).toBe('قل أعوذ برب الفلق');
  });

  it('matches phrases regardless of tashkeel and hamza/ta marbuta spelling', () => {
    expect(cleanTranscript('الله الصمد شُكْرًا لِلْمُشَاهَدَةِ')).toBe('الله الصمد');
    expect(cleanTranscript('الله الصمد اشتركوا فى القناه')).toBe('الله الصمد');
  });

  it('removes a trailing "شكرا" but keeps it inside the text (34:13)', () => {
    expect(cleanTranscript('الله الصمد شكرا')).toBe('الله الصمد');
    expect(cleanTranscript('اعملوا آل داود شكرا وقليل من عبادي الشكور')).toBe(
      'اعملوا آل داود شكرا وقليل من عبادي الشكور',
    );
  });

  it('removes the isti\'adha at the start and "صدق الله العظيم" at the end only', () => {
    expect(cleanTranscript('أعوذ بالله من الشيطان الرجيم بسم الله الرحمن الرحيم صدق الله العظيم')).toBe(
      'بسم الله الرحمن الرحيم',
    );
    expect(cleanTranscript('قل صدق الله فاتبعوا ملة إبراهيم')).toBe('قل صدق الله فاتبعوا ملة إبراهيم');
  });

  it('collapses a phrase repeated ≥ 3 times to one occurrence', () => {
    const loop = new Array(5).fill('الحمد لله رب العالمين').join(' ');
    expect(cleanTranscript(loop)).toBe('الحمد لله رب العالمين');
    expect(cleanTranscript('بسم الله الرحمن الرحيم ' + loop + ' الرحمن الرحيم')).toBe(
      'بسم الله الرحمن الرحيم الحمد لله رب العالمين الرحمن الرحيم',
    );
    expect(cleanTranscript('الله الله الله الله الله')).toBe('الله');
  });

  it('drops a cut-off partial repetition right after a loop', () => {
    const loop = new Array(4).fill('إياك نعبد وإياك نستعين').join(' ');
    expect(cleanTranscript(loop + ' إياك نعبد')).toBe('إياك نعبد وإياك نستعين');
  });

  it('keeps legitimate double repetitions (e.g. "دكا دكا", "صفا صفا")', () => {
    expect(cleanTranscript('دكا دكا')).toBe('دكا دكا');
    expect(cleanTranscript('والملك صفا صفا')).toBe('والملك صفا صفا');
    expect(cleanTranscript('فبأي آلاء ربكما تكذبان فبأي آلاء ربكما تكذبان')).toBe(
      'فبأي آلاء ربكما تكذبان فبأي آلاء ربكما تكذبان',
    );
  });

  it('loops made of tashkeel variants are still detected', () => {
    expect(cleanTranscript('اللَّهُ الصَّمَدُ الله الصمد اللهُ الصمدُ')).toBe('اللَّهُ الصَّمَدُ');
  });

  it('a loop of a hallucination phrase disappears completely', () => {
    expect(cleanTranscript('شكرا للمشاهدة شكرا للمشاهدة شكرا للمشاهدة')).toBe('');
  });

  it('is idempotent', () => {
    const inputs = [
      'أعوذ بالله من الشيطان الرجيم بسم الله الرحمن الرحيم صدق الله العظيم',
      new Array(5).fill('قل هو الله أحد').join(' ') + ' شكرا',
      'ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ',
    ];
    for (const s of inputs) {
      const once = cleanTranscript(s);
      expect(cleanTranscript(once)).toBe(once);
    }
  });
});

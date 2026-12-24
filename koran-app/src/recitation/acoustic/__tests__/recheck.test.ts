import { getRefWords } from '@/quran';
import { summarizeResult } from '@/state/recitationSession';
import type { RefWord } from '@/types';

import { foldPosteriors, type AcousticFrames } from '../alignAcoustic';
import { alignStrict, SAMPLES_PER_FRAME } from '../recheck';
import { checkWord } from '../wordCheck';
import { CTC_BLANK, CTC_CHARS, CTC_VOCAB_SIZE } from '../vocab';

/** Künstlicher Ton mit Vokalzeichen: jedes Zeichen 2 Rahmen, danach 1 Rahmen Leerlauf. */
function speak(words: readonly string[]): Float32Array {
  const outputs: number[] = [CTC_BLANK, CTC_BLANK];
  for (const word of words) {
    for (const ch of word) {
      const v = CTC_CHARS.indexOf(ch);
      if (v > 0) outputs.push(v, v, CTC_BLANK);
    }
    outputs.push(0, CTC_BLANK);
  }
  const p = new Float32Array(outputs.length * CTC_VOCAB_SIZE).fill(Math.log(1e-5));
  outputs.forEach((v, t) => (p[t * CTC_VOCAB_SIZE + v] = 0));
  return p;
}
const frames = (p: Float32Array): AcousticFrames => foldPosteriors(p, p.length / CTC_VOCAB_SIZE);

/** `cut` = so viele Rahmen fehlen am Ende (2 = keine Wortgrenze nach dem letzten Wort) */
async function recite(ref: RefWord[], words: readonly string[], second: readonly string[] = words, cut = 0) {
  const spoken = (w: readonly string[]): Float32Array => {
    const p = speak(w);
    return p.slice(0, p.length - cut * CTC_VOCAB_SIZE);
  };
  const first = spoken(words);
  const again = spoken(second);
  const audio = frames(first);
  let looks = 0;
  const result = await alignStrict(ref, [{ audio, samples: audio.frames * SAMPLES_PER_FRAME }], async (from, to) => {
    looks++;
    return frames(again.slice((from / SAMPLES_PER_FRAME) * CTC_VOCAB_SIZE, (to / SAMPLES_PER_FRAME) * CTC_VOCAB_SIZE));
  });
  const marks = result.words.filter((w) => w.status !== 'correct').map((w) => `${w.verse}:${w.wordIndex} ${w.status}`);
  return { result, marks, looks };
}

const ref = getRefWords(31, 2, 7);
const text = ref.map((w) => w.display);
const index = (verse: number, wordIndex: number): number => ref.findIndex((w) => w.verse === verse && w.wordIndex === wordIndex);
const replaced = (verse: number, wordIndex: number, change: (word: string) => string): string[] => {
  const words = [...text];
  const i = index(verse, wordIndex);
  words[i] = change(words[i]);
  expect(words[i]).not.toBe(text[i]);
  return words;
};

describe('alignStrict: zwei richtige Lesarten', () => {
  it.each([
    [2, 245, 13],
    [7, 69, 21],
    [52, 37, 6],
    [88, 22, 2],
  ])('sad mit kleinem sin als s gelesen (%i:%i)', async (surah, verse, i) => {
    const verses = getRefWords(surah, verse, verse);
    const words = verses.map((w) => w.display);
    words[i] = words[i].replace('\u0635', '\u0633');
    expect(words[i]).not.toBe(verses[i].display);
    expect((await recite(verses, words)).marks).toEqual([]);
  });

  it('duʿf in 30:54', async () => {
    const verses = getRefWords(30, 54, 54);
    const words = verses.map((w) => w.display.replace(/^\u0636\u064e\u0639/, '\u0636\u064f\u0639'));
    expect(words.filter((w, k) => w !== verses[k].display)).toHaveLength(3);
    expect((await recite(verses, words)).marks).toEqual([]);
  });
});

describe('alignStrict: Fehler, die der Abgleich früher durchließ', () => {
  it.each<[string, number, number, (w: string) => string, string]>([
    ['Kurzvokal: tulka statt tilka', 2, 0, (w) => w.replace('\u0650', '\u064f'), 'vowel'],
    ['Vorsilbe bi- zu viel', 4, 2, (w) => '\u0628\u0650' + w, 'wrong'],
    ['Vorsilbe wa- zu viel', 5, 1, (w) => '\u0648\u064e' + w, 'wrong'],
    ['Konsonant: nun statt qaf', 4, 8, (w) => w.replace('\u0642', '\u0646'), 'wrong'],
    ['Endung -hum statt -hu', 7, 13, (w) => w + '\u0645\u0652', 'wrong'],
    ['Endung -kum statt -hu', 7, 13, (w) => w.replace('\u0647\u064f', '\u0643\u064f\u0645\u0652'), 'wrong'],
    ['Endung -hu fehlt', 7, 13, (w) => w.replace('\u0647\u064f', ''), 'wrong'],
  ])('%s', async (_name, verse, wordIndex, change, status) => {
    const { marks } = await recite(ref, replaced(verse, wordIndex, change));
    expect(marks).toEqual([`${verse}:${wordIndex} ${status}`]);
  });

  it('nennt, was gehört wurde', async () => {
    const letter = await recite(ref, replaced(7, 13, (w) => w + '\u0645\u0652'));
    expect(letter.result.words[index(7, 13)].heard).toBe('\u0641\u064e\u0628\u064e\u0634\u0651\u0650\u0631\u0652\u0647\u064f\u0645\u0652');
    const vowel = await recite(ref, replaced(2, 0, (w) => w.replace('\u0650', '\u064f')));
    expect(vowel.result.words[0].heard).toBe('\u062a\u064f\u0644\u0652\u0643\u064e');
    expect(vowel.result.words[0].display).toBe(text[0]);
  });
});

describe('alignStrict: kein Fehler', () => {
  it('fehlerfrei gelesen: alles richtig, kein zweiter Blick nötig', async () => {
    const { marks, looks } = await recite(ref, text);
    expect(marks).toEqual([]);
    expect(looks).toBe(0);
  });

  it('Pausenform (Waqf): Endvokal und Tanwin fallen an jedem Wort weg', async () => {
    const stopped = text.map((w) => w.replace(/[\u064b-\u0650]+(?=[^\u0621-\u064a]*$)/, ''));
    expect(stopped).not.toEqual(text);
    expect((await recite(ref, stopped)).marks).toEqual([]);
  });

  it('Pausenform: ta marbuta als ha', async () => {
    const stopped = text.map((w) => w.replace(/\u0629[\u064b-\u0650]*$/, '\u0647\u0652'));
    expect(stopped).not.toEqual(text);
    expect((await recite(ref, stopped)).marks).toEqual([]);
  });

  it('andere Schreibweise: Alif-Formen und Alif maqsura', async () => {
    const respelled = text.map((w) => w.replace(/[\u0671\u0623\u0625]/g, '\u0627').replace(/\u0649/g, '\u064a'));
    expect(respelled).not.toEqual(text);
    expect((await recite(ref, respelled)).marks).toEqual([]);
  });

  it('Angleichung: nun geht im nächsten Buchstaben auf (mir rabbihim)', () => {
    const i = index(5, 3);
    const check = (next: string) => {
      const p = speak(['\u0645\u0650\u0631']);
      const end = p.length / CTC_VOCAB_SIZE;
      return checkWord(p, text[i], { from: 2, to: end - 2 }, 0, end, next).issues.filter((x) => x.kind !== 'vowel');
    };
    expect(check(text[i + 1])).toEqual([]);
    expect(check('\u0642\u064e\u0628\u0652\u0644\u0650')).toHaveLength(1); // vor qaf bleibt nun hörbar
  });

  it('Wiederholung nach dem Luftholen', async () => {
    const i = index(6, 0);
    const words = [...text.slice(0, i + 2), ...text.slice(i, i + 3), ...text.slice(i)];
    expect((await recite(ref, words)).marks).toEqual([]);
  });

  it('ein Hörfehler des Modells, der im zweiten Blick verschwindet', async () => {
    const { marks, looks } = await recite(ref, replaced(4, 8, (w) => w.replace('\u0642', '\u0646')), text);
    expect(looks).toBeGreaterThan(0);
    expect(marks).toEqual([]);
  });

  it('ein rotes Wort, das im zweiten Blick richtig klingt', async () => {
    // Gleich viele Zeichen, damit beide Fassungen im Ton gleich liegen.
    const i = index(2, 3);
    const other = (w: string): string => [...w].map((ch) => (/[\u062d\u0643\u0645\u0644]/.test(ch) ? '\u0634' : ch)).join('');
    const wrong = replaced(2, 3, other);
    expect((await recite(ref, wrong)).marks).toEqual(['2:3 wrong']);
    expect((await recite(ref, wrong, text)).result.words[i].status).toBe('correct');
  });
});

describe('alignStrict: Ende der Aufnahme', () => {
  const upTo = (verse: number, wordIndex: number): string[] => text.slice(0, index(verse, wordIndex));

  it('falsche Endung im allerletzten Wort, ohne Wortgrenze danach', async () => {
    const said = [...upTo(7, 13), text[index(7, 13)] + '\u0645\u0652'];
    expect((await recite(ref, said, said, 2)).marks.filter((m) => !m.endsWith('pending'))).toEqual(['7:13 wrong']);
  });

  it('mitten im Vers etwas ganz anderes zum Schluss: nicht sicher erkannt', async () => {
    const said = [...upTo(4, 5), '\u0642\u064e\u0628\u0652\u0644\u0650'];
    expect((await recite(ref, said)).marks.filter((m) => !m.endsWith('pending'))).toEqual(['4:5 unsure']);
  });

  it('letztes Wort erst undeutlich, allein aber sauber: richtig', async () => {
    const blurred = [...upTo(4, 5), '\u0642\u064e\u0628\u0652\u0644\u0650\u0643\u064f\u0645'];
    const { marks, result } = await recite(ref, blurred, upTo(4, 6));
    expect(marks.filter((m) => !m.endsWith('pending'))).toEqual([]);
    expect(result.words[index(4, 5)].status).toBe('correct');
  });

  it('mitten im Vers sauber aufgehört: nichts markiert', async () => {
    expect((await recite(ref, upTo(4, 5))).marks.filter((m) => !m.endsWith('pending'))).toEqual([]);
  });

  it('nach dem Versende noch etwas gesagt: nichts markiert', async () => {
    const said = [...upTo(5, 0), '\u0635\u064e\u062f\u064e\u0642\u064e'];
    expect((await recite(ref, said)).marks.filter((m) => !m.endsWith('pending'))).toEqual([]);
  });
});

describe('alignStrict: zwei Fehler in einem Vers', () => {
  it('das erste falsche Wort schluckt nicht den Rest', async () => {
    // 2:2 so, wie es in einer Aufnahme stand: „lil-muttaqin“ statt „al-kitab“, „hudan“ fehlt, am Ende „al-muttaqin“.
    const verse = getRefWords(2, 2, 2);
    const w = verse.map((x) => x.display);
    const { result } = await recite(verse, [w[0], w[6], w[2], w[3], w[4], '\u0671\u0644\u0652' + w[6].slice(4)]);
    expect(result.words.slice(0, 5).map((x) => x.status)).toEqual(['correct', 'wrong', 'correct', 'correct', 'correct']);
  });
});

describe('alignStrict: Auslassungen im zweiten Blick', () => {
  const without = (verse: number, wordIndex: number): string[] => text.filter((_, i) => i !== index(verse, wordIndex));

  it('wirklich ausgelassen bleibt ausgelassen', async () => {
    const { marks, looks } = await recite(ref, without(4, 5));
    expect(marks).toEqual(['4:5 missing']);
    expect(looks).toBeGreaterThan(0);
  });

  it('Fatiha ohne Basmala: Bruchstücke am Anfang von Vers 2 sind kein Fehler', async () => {
    const all = getRefWords(1, 1, 4);
    const said = all.map((w) => w.display);
    const { result } = await recite(all, said.slice(6));
    const status = (verse: number) => result.words.filter((w) => w.verse === verse).map((w) => w.status);
    expect(status(1)).toEqual(['missing', 'missing', 'missing', 'missing']);
    expect(status(2)).toEqual(['unsure', 'unsure', 'correct', 'correct']);
    // Mit Basmala bleibt eine Auslassung in Vers 2 eine Auslassung.
    const later = await recite(all, [...said.slice(0, 4), ...said.slice(6)]);
    expect(later.marks).toEqual(['2:0 missing', '2:1 missing']);
  });
});

describe('alignStrict: Muqatta‘at und ausgelassene Verse', () => {
  it('Alif-Lam-Mim wird nie falsch, auch wenn das Modell nur Basmala-Bruchstücke hört', async () => {
    const all = getRefWords(31, 1, 5);
    const said = all.slice(1).map((w) => w.display);
    const { result } = await recite(all, ['\u0628\u0650\u0633', '\u0671\u0644\u0644\u0651\u0647\u064e', '\u0671\u0644\u0631\u0651\u064e\u0631', ...said]);
    expect(result.words[0].status).toBe('unsure');
    expect(result.words.slice(1).every((w) => w.status === 'correct')).toBe(true);
    expect(result.recitedCount).toBe(all.length - 1);
    expect(summarizeResult(result).mistakes).toEqual([]);
    expect(summarizeResult(result).unsure).toEqual([{ verse: 1, wordIndex: 0, expected: all[0].display }]);
  });

  it('ein ganz ausgelassener Vers ist eine einzige Zeile', async () => {
    const { result } = await recite(ref, ref.filter((w) => w.verse !== 6).map((w) => w.display));
    expect(summarizeResult(result).mistakes).toEqual([{ kind: 'verse', verse: 6, wordIndex: 0, expected: text[index(6, 0)] }]);
  });

  it('halb ausgelassene Verse bleiben Wort für Wort', async () => {
    const { result } = await recite(ref, ref.filter((w) => w.verse !== 6 || w.wordIndex < 14).map((w) => w.display));
    expect(summarizeResult(result).mistakes.map((m) => `${m.verse}:${m.wordIndex} ${m.kind}`)).toEqual(['6:14 missing', '6:15 missing', '6:16 missing', '6:17 missing']);
  });
});

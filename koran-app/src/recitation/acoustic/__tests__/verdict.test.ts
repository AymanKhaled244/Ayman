import { getRefWords } from '@/quran';
import { getSounds } from '@/quran/phonemes';

import type { EarHeard } from '../ctc';
import { placeSounds, sequenceLog } from '../ctc';
import { scoreSlips, type SlipKind } from '../ears';
import { gatherOpinions, judge, LIMIT, limitFor, pausal, spellSlip } from '../verdict';

const TAJWEED = '\u0621\u0628\u062a\u062b\u062c\u062d\u062e\u062f\u0630\u0631\u0632\u0633\u0634\u0635\u0636\u0637\u0638\u0639\u063a\u0641\u0642\u0643\u0644\u0645\u0646\u0647\u0648\u064a\u0627\u06e6\u06e5\u064e\u064f\u0650\u06ea\u0640\u0672\u0687\u06ba\u06fe\u06dc\u0619';
const A = '\u064e';
const I = '\u0650';
const U = '\u064f';

/** Ein Modell, das genau diese Laute hört: je Laut 2 Rahmen, dann 1 Rahmen Leerlauf. */
function hearing(sounds: string, doubt = 1e-3): EarHeard {
  const classes = TAJWEED.length + 1;
  const outputs = [0, 0, ...[...sounds].flatMap((s) => [TAJWEED.indexOf(s) + 1, TAJWEED.indexOf(s) + 1, 0]), 0, 0];
  const logProbs = new Float32Array(outputs.length * classes).fill(Math.log(doubt));
  outputs.forEach((c, t) => (logProbs[t * classes + c] = Math.log(0.95)));
  return { frames: outputs.length, classes, logProbs, frameMs: 20, startMs: 0 };
}

const verse3 = getSounds(112, 3);
const text = verse3.map((w) => w.sounds).join('');

describe('Lautschrift', () => {
  it('hat für jedes Wort des Korans Laute', () => {
    for (let surah = 1; surah <= 114; surah++) {
      const words = getRefWords(surah, 1, Infinity);
      const verses = words[words.length - 1].verse;
      for (let v = 1; v <= verses; v++) {
        const sounds = getSounds(surah, v);
        expect(sounds).toHaveLength(words.filter((w) => w.verse === v).length);
        expect(sounds.every((w) => w.sounds.length > 0 && w.sounds.length === w.letters.length)).toBe(true);
      }
    }
  });

  it('beim Anhalten fällt der Endvokal weg, -an wird lang, -at wird -ah', () => {
    const words = getRefWords(112, 1, 4);
    const kufuwan = words.findIndex((w) => w.verse === 4 && w.wordIndex === 3);
    expect(pausal(getSounds(112, 4)[3], words[kufuwan].display).sounds).toBe(`\u0643${U}\u0641${U}\u0648${A}\u0627\u0627`);
    expect(pausal(getSounds(112, 1)[1], words[1].display).sounds).toBe(`\u0647${U}\u0648`);
    const jinnah = getRefWords(114, 6, 6)[1];
    expect(pausal(getSounds(114, 6)[1], jinnah.display).sounds.endsWith('\u0647')).toBe(true);
  });
});

describe('CTC', () => {
  it('die gehörte Folge passt besser als eine andere, die Laute stehen in Reihenfolge', () => {
    const heard = hearing('\u0642\u064f\u0644');
    const id = (s: string): number[] => [...s].map((c) => TAJWEED.indexOf(c) + 1);
    const right = sequenceLog(heard, 0, heard.frames, id('\u0642\u064f\u0644'), 0);
    expect(right).toBeGreaterThan(sequenceLog(heard, 0, heard.frames, id('\u0642\u064e\u0644'), 0) + 5);
    const places = placeSounds(heard, 0, heard.frames, id('\u0642\u064f\u0644'), 0) ?? [];
    expect(places.map((p) => p.from)).toEqual([2, 5, 8]);
    expect(placeSounds(heard, 0, 2, id('\u0642\u064f\u0644'), 0)).toBeNull();
  });
});

describe('scoreSlips', () => {
  const best = async (said: string) => {
    const slips = await scoreSlips('tajweed', hearing(said), verse3);
    const top = slips.filter((s) => s.score > 1).sort((a, b) => b.score - a.score)[0]?.slip;
    return top ? `${top.word}:${top.letter} ${top.kind} ${top.from}>${top.to}` : 'nichts';
  };

  it('richtig gelesen: nichts passt besser als der Soll-Text', async () => {
    expect(await best(text)).toBe('nichts');
  });

  it.each([
    ['yulid statt yalid', text.replace(`\u064a${A}\u0644`, `\u064a${U}\u0644`), `1:0 vowel ${A}>${U}`],
    ['yaldid statt yalid: Vokal verschluckt', text.replace(`\u0644${I}\u062f`, '\u0644\u062f'), `1:1 lost ${I}>`],
    ['yulad statt yūlad', text.replace('\u06e5\u06e5', ''), `3:0 short ${U}>${U}`],
    ['yālid statt yalid', text.replace(`\u064a${A}\u0644`, `\u064a${A}\u0627\u0627\u0644`), `1:0 long ${A}>\u0627`],
    ['yīlad statt yūlad: anderer langer Vokal', text.replace(`${U}\u06e5\u06e5`, `${I}\u06e6\u06e6`), `3:0 other ${U}>${I}`],
    ['yarid statt yalid: ganz anderer Buchstabe', text.replace(`${A}\u0644${I}`, `${A}\u0631${I}`), '1:1 letter \u0644>\u0631'],
    ['yaid statt yalid: Buchstabe fehlt', text.replace(`${A}\u0644${I}`, `${A}${I}`), '1:1 gone \u0644>'],
  ])('%s', async (_name, said, expected) => {
    expect(await best(said)).toBe(expected);
  });

  it('jēʾa (Imala) und jīʾa statt jāʾa fallen auf, jāʾa nicht', async () => {
    const jaa = getSounds(110, 1)[1];
    const said = async (vowel: string) => {
      const slips = await scoreSlips('tajweed', hearing(jaa.sounds.replace(/\u064e\u0627+/, vowel)), [jaa]);
      return slips.find((s) => s.slip.kind === 'other')?.score ?? NaN;
    };
    expect(await said(`${A}${'\u0627'.repeat(4)}`)).toBeLessThan(-5);
    expect(await said(`${I}\u06e6\u06e6`)).toBeGreaterThan(5);
    expect(await said('\u06ea\u0640\u0640')).toBeGreaterThan(5);
    expect(spellSlip('\u062c\u064e\u0627\u0653\u0621\u064e', { word: 0, letter: 0, kind: 'other', from: A, to: I })).toBe('\u062c\u0650\u064a\u0653\u0621\u064e');
  });

  it('zeigt das Wort, wie es gehört wurde', () => {
    const [, yalid, , yulad] = getRefWords(112, 3, 3).map((w) => w.display);
    const shown = (word: string, letter: number, kind: SlipKind, from: string, to: string) => spellSlip(word, { word: 0, letter, kind, from, to });
    expect(shown(yalid, 1, 'vowel', I, A)).toBe('\u064a\u064e\u0644\u064e\u062f\u0652');
    expect(shown(yalid, 2, 'letter', '\u062f', '\u062a')).toBe('\u064a\u064e\u0644\u0650\u062a\u0652');
    expect(shown(yalid, 1, 'lost', I, '')).toBe('\u064a\u064e\u0644\u0652\u062f\u0652');
    expect(shown(yalid, 1, 'gone', '\u0644', '')).toBe('\u064a\u064e\u062f\u0652');
    expect(shown(yulad, 0, 'short', U, U)).toBe('\u064a\u064f\u0644\u064e\u062f\u0652');
    expect(shown('\u0639\u0650\u0644\u0652\u0645\u064e', 2, 'long', A, '\u0627')).toBe('\u0639\u0650\u0644\u0652\u0645\u064e\u0627');
    // Langes a mit Träger: ʿalā → ʿala und ʿalī, aṣ-ṣalāta → aṣ-ṣalata
    const ala = '\u0639\u064e\u0644\u064e\u0649\u0670';
    expect(shown(ala, 1, 'short', A, A)).toBe('\u0639\u064e\u0644\u064e');
    expect(shown(ala, 1, 'other', A, I)).toBe('\u0639\u064e\u0644\u0650\u064a');
    expect(shown('\u0635\u064e\u0644\u064e\u0648\u0670\u0629\u064e', 1, 'short', A, A)).toBe('\u0635\u064e\u0644\u064e\u0629\u064e');
  });
});

describe('Urteil', () => {
  const slip = { word: 0, letter: 0, kind: 'vowel', from: A, to: U } as const;

  it('ein anderer langer Vokal zählt nur, wenn alle drei ihn hören', () => {
    const long = { ...slip, kind: 'other' } as const;
    expect(judge({ slip: long, opinions: { muaalem: 6, tajweed: 5, tilawa: 4 } })).toBeGreaterThan(LIMIT);
    expect(judge({ slip: long, opinions: { muaalem: 60, tajweed: 60, tilawa: -1 } })).toBe(-Infinity);
  });

  it('alle Aussprache-Modelle dafür: Hinweis, alle dagegen: keiner', () => {
    expect(judge({ slip, opinions: { muaalem: 6, tajweed: 5, tilawa: 4 } })).toBeGreaterThan(LIMIT);
    expect(judge({ slip, opinions: { muaalem: -6, tajweed: -5, tilawa: -4 } })).toBeLessThan(LIMIT);
  });

  it('letzter Buchstabe vor einer Pause: strenger, am strengsten bei „anderer Buchstabe“', () => {
    const opinions = { muaalem: 1, tajweed: 1, tilawa: 1 };
    const limit = (kind: SlipKind, atEnd: boolean): number => limitFor({ slip: { ...slip, kind }, opinions, atEnd });
    expect(limit('vowel', false)).toBe(LIMIT);
    expect(limit('letter', false)).toBeGreaterThan(LIMIT);
    expect(limit('gone', true)).toBeGreaterThan(LIMIT);
    expect(limit('letter', true)).toBeGreaterThan(limit('gone', true));
  });

  it('ein Modell allein reicht nicht (qul wie qal)', () => {
    expect(judge({ slip, opinions: { muaalem: -1, tajweed: 9, tilawa: 9 } })).toBe(-Infinity);
    expect(judge({ slip, opinions: { muaalem: 9, tajweed: -1, tilawa: -1 } })).toBe(-Infinity);
  });

  it('ohne Muaalem oder nur mit Muaalem gibt es kein Urteil', () => {
    expect(judge({ slip, opinions: { muaalem: null, tajweed: 9, tilawa: 9 } })).toBe(-Infinity);
    expect(judge({ slip, opinions: { muaalem: 9, tajweed: null, tilawa: null } })).toBe(-Infinity);
  });

  const gather = (surah: number, verse: number, heard: EarHeard, missing: number | null = null) => {
    const reference = getRefWords(surah, verse, verse);
    const frames = Math.ceil(heard.frames / 2);
    const at = (i: number): number => Math.round((i * frames) / reference.length);
    const spans = reference.map((_, i) => (i === missing ? null : { from: at(i), to: at(i + 1) }));
    const none = async (): Promise<EarHeard> => ({ ...heard, frames: 0 });
    return { reference, found: gatherOpinions({ reference, spans, pcm: new Int16Array(frames * 640), sampleAt: (f) => f * 640, frames, stopped: () => false, ears: { muaalem: none, tajweed: async () => heard, tilawa: none } }) };
  };

  it('-an als langes a (kufuwa beim Anhalten) ist kein Fehler', async () => {
    const said = getSounds(112, 4).map((w) => w.sounds).join('').replace(`\u0648${A}\u0646`, `\u0648${A}\u0627\u0627`);
    const { reference, found } = gather(112, 4, hearing(said));
    const kufuwan = (await found).get(3) ?? [];
    expect(kufuwan.length).toBeGreaterThan(0);
    expect(kufuwan.every(({ slip: s }) => spellSlip(reference[3].display, s) !== reference[3].display)).toBe(true);
    expect(kufuwan.some(({ slip: s }) => s.kind === 'long' && s.letter === 2)).toBe(false);
  });

  it('prüft nur gefundene Wörter', async () => {
    const found = await gather(112, 3, hearing(text), 3).found;
    expect(found.size).toBeGreaterThan(0);
    expect([...found.keys()].every((k) => k < 3)).toBe(true);
  });
});

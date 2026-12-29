import { getRefWords } from '@/quran';
import { getSounds } from '@/quran/phonemes';

import type { EarHeard } from '../ctc';
import { placeSounds, sequenceLog } from '../ctc';
import { scoreSlips } from '../ears';
import { gatherOpinions, judge, pausal, spellSlip } from '../verdict';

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
    return slips.filter((s) => s.score > 1).map(({ slip }) => `${slip.word}:${slip.letter} ${slip.from}>${slip.to}`);
  };

  it('richtig gelesen: nichts passt besser als der Soll-Text', async () => {
    expect(await best(text)).toEqual([]);
  });

  it('yulid statt yalid', async () => {
    expect(await best(text.replace(`\u064a${A}\u0644`, `\u064a${U}\u0644`))).toEqual([`1:0 ${A}>${U}`]);
  });

  it('yulad statt yūlad: langer Vokal zu kurz', async () => {
    expect(await best(text.replace('\u06e5\u06e5', ''))).toEqual([`3:0 ${U}>${U}`]);
  });

  it('yālid statt yalid: kurzer Vokal zu lang', async () => {
    expect(await best(text.replace(`\u064a${A}\u0644`, `\u064a${A}\u0627\u0627\u0644`))).toEqual([`1:0 ${A}>\u0627`]);
  });

  it('zeigt eine falsche Vokallänge im Wort', () => {
    const [, , , yulad] = getRefWords(112, 3, 3).map((w) => w.display);
    expect(spellSlip(yulad, { word: 3, letter: 0, kind: 'short', from: U, to: U })).toBe('\u064a\u064f\u0644\u064e\u062f\u0652');
    expect(spellSlip('\u0639\u0650\u0644\u0652\u0645\u064e', { word: 0, letter: 2, kind: 'long', from: A, to: '\u0627' })).toBe('\u0639\u0650\u0644\u0652\u0645\u064e\u0627');
  });

  it('zeigt das Wort, wie es gehört wurde', () => {
    const yalid = getRefWords(112, 3, 3)[1].display;
    expect(spellSlip(yalid, { word: 1, letter: 1, kind: 'vowel', from: I, to: A })).toBe('\u064a\u064e\u0644\u064e\u062f\u0652');
    expect(spellSlip(yalid, { word: 1, letter: 2, kind: 'letter', from: '\u062f', to: '\u062a' })).toBe('\u064a\u064e\u0644\u0650\u062a\u0652');
    expect(spellSlip(yalid, { word: 1, letter: 1, kind: 'lost', from: I, to: '' })).toBe('\u064a\u064e\u0644\u0652\u062f\u0652');
  });
});

describe('Urteil', () => {
  const slip = { word: 0, letter: 0, kind: 'vowel', from: A, to: U } as const;

  it('beide Aussprache-Modelle sicher: Hinweis, auch wenn das Buchstaben-Modell den bekannten Text hört', () => {
    expect(judge({ slip, opinions: { letters: -8, tilawa: 5, tajweed: 8 } })).toBeGreaterThan(0);
    expect(judge({ slip, opinions: { letters: -3, tilawa: -6, tajweed: -6 } })).toBeLessThan(0);
  });

  it('widerspricht ein Aussprache-Modell klar, gibt es keinen Hinweis (qul wie qal)', () => {
    expect(judge({ slip, opinions: { letters: 5, tilawa: 7, tajweed: -5.5 } })).toBe(-Infinity);
    expect(judge({ slip, opinions: { letters: 5, tilawa: 7, tajweed: null } })).toBe(-Infinity);
  });

  it('verschluckter Vokal: Ein Modell allein reicht nicht', () => {
    const lost = { ...slip, kind: 'lost', to: '' } as const;
    expect(judge({ slip: lost, opinions: { letters: null, tilawa: -4, tajweed: 9 } })).toBeLessThan(0);
    expect(judge({ slip: lost, opinions: { letters: null, tilawa: 4, tajweed: 9 } })).toBeGreaterThan(0);
  });

  it('-an als langes a (kufuwa beim Anhalten) ist kein Fehler', async () => {
    const reference = getRefWords(112, 4, 4);
    const said = getSounds(112, 4).map((w) => w.sounds).join('').replace(`\u0648${A}\u0646`, `\u0648${A}\u0627\u0627`);
    const heard = hearing(said);
    const frames = Math.ceil(heard.frames / 2);
    const ears = { tilawa: async () => heard, tajweed: async () => heard };
    const spans = reference.map((_, i) => ({ from: Math.round((i * frames) / 5), to: Math.round(((i + 1) * frames) / 5) }));
    const found = await gatherOpinions({ reference, spans, pcm: new Int16Array(frames * 640), sampleAt: (f) => f * 640, frames, stopped: () => false, letters: new Map(), ears });
    const kufuwan = found.get(3) ?? [];
    expect(kufuwan.length).toBeGreaterThan(0);
    expect(kufuwan.every(({ slip: s }) => spellSlip(reference[3].display, s) !== reference[3].display)).toBe(true);
    expect(kufuwan.some(({ slip: s }) => s.kind === 'long' && s.letter === 2)).toBe(false);
  });

  it('Vokallänge: Beide Aussprache-Modelle müssen dafür sein', () => {
    const short = { ...slip, kind: 'short', to: A } as const;
    expect(judge({ slip: short, opinions: { letters: null, tilawa: 3, tajweed: 2 } })).toBeGreaterThan(0);
    expect(judge({ slip: short, opinions: { letters: null, tilawa: 9, tajweed: 0.5 } })).toBe(-Infinity);
  });

  it('prüft nur gefundene Wörter und ordnet die Rahmen der drei Modelle einander zu', async () => {
    const reference = getRefWords(112, 3, 3);
    const heard = hearing(text.replace(`\u064a${A}\u0644`, `\u064a${U}\u0644`));
    const frames = Math.ceil(heard.frames / 2);
    const ears = { tilawa: async () => ({ ...heard, frames: 0 }), tajweed: async () => heard };
    const share = frames / 4;
    const spans = reference.map((_, i) => (i === 3 ? null : { from: Math.round(i * share), to: Math.round((i + 1) * share) }));
    const found = await gatherOpinions({ reference, spans, pcm: new Int16Array(frames * 640), sampleAt: (f) => f * 640, frames, stopped: () => false, letters: new Map(), ears });
    expect(found.has(3)).toBe(false);
    expect([...found.keys()].every((k) => k < 3)).toBe(true);
  });
});

import { getRefWords } from '@/quran';
import type { Strictness } from '@/types';

import { foldPosteriors } from '../alignAcoustic';
import { alignStrict } from '../recheck';
import { scattered } from '../soundLook';
import { modelOutputs } from '../soundScore';
import { CTC_BLANK, CTC_VOCAB_SIZE, SAMPLES_PER_FRAME } from '../vocab';

const LEVEL = 5000;
const PAUSE = 8;

/** Zeichen je Rahmen: jedes Zeichen 2 Rahmen und 1 Rahmen Leerlauf; nach den Wörtern in `pauses` eine Lesepause. */
function speak(words: readonly string[], pauses: readonly number[]): { outputs: number[]; quiet: Set<number> } {
  const outputs: number[] = [CTC_BLANK, CTC_BLANK];
  const quiet = new Set<number>();
  words.forEach((word, i) => {
    for (const v of modelOutputs(word)) outputs.push(v, v, CTC_BLANK);
    outputs.push(0, CTC_BLANK);
    if (!pauses.includes(i)) return;
    for (let k = 0; k < PAUSE; k++) quiet.add(outputs.push(CTC_BLANK) - 1);
  });
  return { outputs, quiet };
}

function logProbsOf(outputs: readonly number[], others = 1e-4): Float32Array {
  const p = new Float32Array(outputs.length * CTC_VOCAB_SIZE).fill(Math.log(others));
  outputs.forEach((v, t) => (p[t * CTC_VOCAB_SIZE + v] = Math.log(0.99)));
  return p;
}

/**
 * Das Modell „erinnert“ sich im ganzen Stück an den Soll-Text und hört erst in den Ketten, was wirklich gesagt wurde.
 * Ganz sicher ist es sich dabei nicht (`doubt` = Wahrscheinlichkeit jedes anderen Zeichens).
 * Jeder Rahmen des Tons trägt seine Nummer, damit die Kette weiß, welche Stelle gefragt ist.
 */
async function recite(verses: [surah: number, from: number, to: number], change: Record<number, string>, options: { pauses?: number[]; strictness?: Strictness; noise?: number; doubt?: number } = {}) {
  const ref = getRefWords(...verses);
  const { pauses = [ref.length - 1], strictness = 'normal', noise = 0, doubt = 1e-3 } = options;
  const text = ref.map((w) => w.display);
  const said = speak(text.map((w, i) => change[i] ?? w), pauses);
  const remembered = speak(text, pauses);
  // Gleich viele Zeichen, sonst passen die Rahmen nicht zusammen.
  expect(said.outputs).toHaveLength(remembered.outputs.length);
  const frames = said.outputs.length;
  const pcm = new Int16Array(frames * SAMPLES_PER_FRAME);
  for (let t = 0; t < frames; t++) pcm.fill(said.quiet.has(t) ? LEVEL * noise : LEVEL + t, t * SAMPLES_PER_FRAME, (t + 1) * SAMPLES_PER_FRAME);
  const audio = foldPosteriors(logProbsOf(remembered.outputs, doubt), frames);
  const chains: number[][] = [];
  const hear = async (chain: Int16Array) => {
    const at = Array.from({ length: chain.length / SAMPLES_PER_FRAME }, (_, t) => chain[t * SAMPLES_PER_FRAME + 1] - LEVEL);
    chains.push(at);
    return { frames: at.length, logProbs: logProbsOf(at.map((t) => said.outputs[t] ?? CTC_BLANK)) };
  };
  const result = await alignStrict(ref, [{ audio, samples: pcm.length }], async () => audio, { pcm, hear, strictness });
  const marks = result.words.flatMap((w) => (w.status === 'correct' ? [] : [`${w.verse}:${w.wordIndex} ${w.status} ${w.heard ?? ''}`]));
  return { marks, chains, ref };
}

const fatiha = getRefWords(1, 1, 7).map((w) => w.display);
const at = (verse: number, wordIndex: number): number => getRefWords(1, 1, 7).findIndex((w) => w.verse === verse && w.wordIndex === wordIndex);
const withEnd = (i: number, vowel: string): string => fatiha[i].replace(/[\u064e-\u0650]$/, vowel);

describe('lookAtSounds: falsche Laute, die das Modell im ganzen Vers aus dem Gedächtnis verbessert', () => {
  it('alles richtig: keine Hinweise, jedes Wort einmal in einer Kette', async () => {
    const { marks, chains, ref } = await recite([1, 1, 7], {});
    expect(marks).toEqual([]);
    expect(chains.length).toBeLessThanOrEqual(Math.ceil(ref.length / 6));
  });

  it.each([
    ['ar-rahmanu statt ar-rahmani', at(3, 0), '\u064f'],
    ['al-hamda statt al-hamdu', at(2, 0), '\u064e'],
    ['maliku statt maliki', at(4, 0), '\u064f'],
    ['naʿbuda statt naʿbudu', at(5, 1), '\u064e'],
  ])('Endvokal: %s', async (_name, i, vowel) => {
    const { marks, ref } = await recite([1, 1, 7], { [i]: withEnd(i, vowel) });
    expect(marks).toEqual([`${ref[i].verse}:${ref[i].wordIndex} vowel ${withEnd(i, vowel)}`]);
  });

  it('was schon im ganzen Vers völlig klar ist, wird nicht einzeln gehört', async () => {
    expect((await recite([1, 1, 7], {}, { doubt: 1e-7 })).chains).toEqual([]);
  });

  it('lange Aufnahmen: höchstens 90 s Wort-Ketten', async () => {
    const { chains, ref } = await recite([2, 1, 40], {});
    const seconds = chains.reduce((n, c) => n + c.length, 0) * 0.04;
    expect(ref.length).toBeGreaterThan(400);
    expect(seconds).toBeGreaterThan(80);
    expect(seconds).toBeLessThan(93);
  });

  it('beim Anhalten nach dem Wort zählt der Endvokal nicht', async () => {
    const i = at(3, 0);
    expect((await recite([1, 1, 7], { [i]: withEnd(i, '\u064f') }, { pauses: [i, 28] })).marks).toEqual([]);
  });

  it('Rauschen: die Pause ist am gleichmäßigen Grundpegel zu erkennen', async () => {
    const i = at(3, 0);
    expect((await recite([1, 1, 7], { [i]: withEnd(i, '\u064f') }, { pauses: [i, 28], noise: 0.06 })).marks).toEqual([]);
  });

  it('Hall in der Pause: am Pausenzeichen zählt auch der Abstand zum nächsten Wort', async () => {
    // 49:12 wattaqu llaha ۚ inna: angehalten klingt der Endvokal nach nichts, verbunden gelesen ist er falsch.
    const verse = getRefWords(49, 12, 12);
    const i = 26;
    expect(verse[i].display).toMatch(/\u064e \u06da$/);
    const change = { [i]: verse[i].display.replace('\u064e \u06da', '\u0650 \u06da') };
    const end = verse.length - 1;
    expect((await recite([49, 12, 12], change, { pauses: [i, end], noise: 0.12 })).marks).toEqual([]);
    expect((await recite([49, 12, 12], change, { pauses: [end], noise: 0.12 })).marks).toHaveLength(1);
  });

  it('Vokal im Wort: ihad statt ahad', async () => {
    const own = getRefWords(112, 1, 4)[3].display;
    const ihad = own.replace('\u0623\u064e', '\u0625\u0650');
    expect((await recite([112, 1, 4], { 3: ihad })).marks).toEqual([`1:3 vowel ${ihad}`]);
  });

  it('ähnlicher Buchstabe: kul statt qul', async () => {
    const own = getRefWords(112, 1, 4)[0].display;
    const { marks } = await recite([112, 1, 4], { 0: own.replace('\u0642', '\u0643') });
    expect(marks).toHaveLength(1);
    expect(marks[0]).toMatch(/^1:0 (vowel|wrong) \u0643/);
  });
});

describe('scattered', () => {
  it('jede Stelle genau einmal, nie zwei Wörter in Textfolge', () => {
    for (let n = 0; n <= 120; n++) {
      const order = scattered(n);
      expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
      if (n > 3) order.slice(1).forEach((x, k) => expect(x - order[k]).not.toBe(1));
    }
  });
});

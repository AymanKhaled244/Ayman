import { getRefWords } from '@/quran';
import { msToSamples } from '@/speech/pcm';

import { play, RECORDINGS } from '../__testutils__/recordings';
import { SAMPLES_PER_FRAME } from '../recheck';
import { recognizeRecitation, type Letters, type RecognizeProgress } from '../recognize';
import { CTC_BLANK, CTC_CHARS, CTC_VOCAB_SIZE } from '../vocab';

const LEVEL = 5000;

const never: Letters = async () => {
  throw new Error('Das Modell darf hier nicht gefragt werden');
};
const silent: Letters = async () => ({ frames: 0, logProbs: new Float32Array(0) });

describe('recognizeRecitation', () => {
  it('meldet den Fortschritt: erst jedes Stück, dann die Ausschnitte des zweiten Blicks', async () => {
    const seen: RecognizeProgress[] = [];
    const recording = RECORDINGS.correct;
    await recognizeRecitation({ ...play(recording), surah: 31, startVerse: 1, onProgress: (p) => seen.push(p) });
    const parts = recording.parts.length;
    expect(seen.slice(0, parts)).toEqual(recording.parts.map((_, i) => ({ step: 'listen', part: i + 1, parts })));
    expect(seen.slice(parts)).toEqual(
      Object.keys(recording.looks).map((key, i) => {
        const [from, to] = key.split('-').map(Number);
        return { step: 'recheck', look: i + 1, from, to };
      }),
    );
  });

  it('liefert zu jedem gesagten Wort die Stelle in der ganzen Aufnahme, trotz Pausen und Stücken', async () => {
    const { samples, letters } = play(RECORDINGS.mistakes);
    const outcome = await recognizeRecitation({ samples, letters, surah: 31, startVerse: 1 });
    if (outcome.kind !== 'result') throw new Error(outcome.kind);
    const { words, spans, times = [] } = outcome.result;
    expect(times).toHaveLength(words.length);
    expect(times.map((t) => t === null)).toEqual(spans.map((s) => s === null));
    // Im nachgestellten Ton trägt jeder 20-ms-Rahmen seine Nummer ohne Pausen: Die muss zum Rahmen des Modells passen.
    // Je Stück kann das Modell einen Rahmen mehr liefern, als Ton da ist.
    const loose = RECORDINGS.mistakes.parts.length * 2;
    let checked = 0;
    spans.forEach((span, i) => {
      const at = (times[i]?.startMs ?? 0) * 16;
      if (!span || samples[at] === 0) return;
      const number = samples[at] - LEVEL + 200 * (samples[at + 1] - LEVEL);
      expect(Math.abs(number - span.from * 2)).toBeLessThanOrEqual(loose);
      checked++;
    });
    expect(checked).toBeGreaterThan(80);
  });

  it('zu kurz oder zu leise: fragt das Modell gar nicht erst', async () => {
    const at = { surah: 31, startVerse: 1, letters: never };
    expect(await recognizeRecitation({ ...at, samples: new Int16Array(0) })).toEqual({ kind: 'nothing', reason: 'short' });
    expect(await recognizeRecitation({ ...at, samples: new Int16Array(msToSamples(590)).fill(LEVEL) })).toEqual({ kind: 'nothing', reason: 'short' });
    expect(await recognizeRecitation({ ...at, samples: new Int16Array(msToSamples(5000)).fill(250) })).toEqual({ kind: 'nothing', reason: 'quiet' });
  });

  it('nichts gehört oder falsche Sure: „nichts verstanden“', async () => {
    const samples = new Int16Array(msToSamples(5000)).fill(LEVEL);
    expect(await recognizeRecitation({ samples, surah: 31, startVerse: 1, letters: silent })).toEqual({ kind: 'nothing', reason: 'noMatch' });
  });

  it.each([1, 4, 10])('Abbruch nach %i Anfragen: hört sofort auf', async (limit) => {
    const { samples, letters } = play(RECORDINGS.correct);
    let asked = 0;
    const outcome = await recognizeRecitation({
      samples,
      surah: 31,
      startVerse: 1,
      letters: (pcm) => {
        asked++;
        return letters(pcm);
      },
      cancelled: () => asked >= limit,
    });
    expect(outcome).toEqual({ kind: 'cancelled' });
    expect(asked).toBe(limit);
  });

  it('Fehler des Modells kommen durch', async () => {
    const samples = new Int16Array(msToSamples(5000)).fill(LEVEL);
    await expect(recognizeRecitation({ samples, surah: 31, startVerse: 1, letters: never })).rejects.toThrow('Modell');
  });

  it('hört eine Stelle nochmal an, an der das Modell ausgesetzt hat (Basmala zu Beginn der Fatiha)', async () => {
    // Je Buchstabe 2 Rahmen, dann 2 Rahmen Leerlauf; beim ersten Mal fehlt die ganze Basmala.
    const outputs: number[] = [];
    let basmalaEnd = 0;
    for (const { verse, display } of getRefWords(1, 1, 3)) {
      for (const ch of display) {
        const v = CTC_CHARS.indexOf(ch);
        if (v > 0) outputs.push(v, v, CTC_BLANK, CTC_BLANK);
      }
      outputs.push(0, CTC_BLANK);
      if (verse === 1) basmalaEnd = outputs.length;
    }
    const hear = (from: number, to: number, dropout: boolean) => {
      const logProbs = new Float32Array((to - from) * CTC_VOCAB_SIZE).fill(Math.log(1e-5));
      for (let t = from; t < to; t++) logProbs[(t - from) * CTC_VOCAB_SIZE + (dropout && t < basmalaEnd ? CTC_BLANK : outputs[t])] = 0;
      return { frames: to - from, logProbs };
    };
    const samples = new Int16Array(outputs.length * SAMPLES_PER_FRAME).fill(LEVEL);
    const asked: number[] = [];
    const recite = (again: boolean) =>
      recognizeRecitation({
        samples,
        surah: 1,
        startVerse: 1,
        letters: async (pcm) => {
          const frames = pcm.length / SAMPLES_PER_FRAME;
          asked.push(frames);
          return hear(0, frames, frames === outputs.length || !again);
        },
      });
    const good = await recite(true);
    if (good.kind !== 'result') throw new Error(good.kind);
    expect(new Set(good.result.words.filter((w) => w.verse <= 3).map((w) => w.status))).toEqual(new Set(['correct']));
    expect(asked[1]).toBeGreaterThanOrEqual(basmalaEnd);
    expect(asked[1]).toBeLessThan(basmalaEnd + 5);

    // Setzt es auch allein aus: nicht gehört, aber kein Fehler.
    const bad = await recite(false);
    if (bad.kind !== 'result') throw new Error(bad.kind);
    expect(bad.result.words.filter((w) => w.status === 'missing' || w.status === 'wrong')).toEqual([]);
  });
});

import { FRAME_SAMPLES, msToSamples } from '@/speech/pcm';
import { summarizeResult } from '@/state/recitationSession';

import { readFrames, RECORDINGS, type Recording } from '../__testutils__/recordings';
import { recognizeRecitation, type Letters, type RecognizeProgress } from '../recognize';

/** So viele Rahmen Stille lässt `cutSilence` an jedem Rand stehen. */
const KEPT = 5;
const LEVEL = 5000;

/**
 * Den Ton gibt es nicht im Repo. Ersatz: gleich lange Stücke mit Pausen dazwischen, in denen jeder
 * 20-ms-Rahmen seine Nummer trägt. Daran erkennt das nachgestellte Modell, welcher Ausschnitt gefragt ist.
 */
function play(recording: Recording): { samples: Int16Array; letters: Letters } {
  const pause = msToSamples(3000);
  const total = recording.parts.reduce((n, p) => n + pause + p.samples, 0);
  const samples = new Int16Array(total);
  const partAt = new Map<number, string>();
  let at = pause;
  let heardBefore = 0; // Samples ohne Pausen
  for (const part of recording.parts) {
    partAt.set(heardBefore, part.heard);
    const frames = Math.ceil(part.samples / FRAME_SAMPLES);
    for (let f = KEPT; f < frames - KEPT; f++) {
      const number = heardBefore / FRAME_SAMPLES + f;
      const start = at + f * FRAME_SAMPLES;
      samples.fill(LEVEL, start, start + FRAME_SAMPLES);
      samples[start] += number % 200;
      samples[start + 1] += Math.floor(number / 200);
    }
    at += part.samples + pause;
    heardBefore += part.samples;
  }
  const letters: Letters = async (pcm) => {
    const loud = pcm.findIndex((x) => x > 0);
    const from = (pcm[loud] - LEVEL + 200 * (pcm[loud + 1] - LEVEL)) * FRAME_SAMPLES - loud;
    const part = partAt.get(from);
    const same = recording.parts.some((p) => p.samples === pcm.length);
    if (part !== undefined && same) return readFrames(part);
    // Zweiter Blick; an den Rändern der Stücke darf wieder etwas Stille weggefallen sein.
    const near = (a: number, b: number): boolean => Math.abs(a - b) <= 2 * KEPT * FRAME_SAMPLES;
    const look = Object.keys(recording.looks).find((key) => {
      const [a, b] = key.split('-').map(Number);
      return near(a, from) && near(b, from + pcm.length);
    });
    if (look === undefined) throw new Error(`Ausschnitt ${from}-${from + pcm.length} fehlt`);
    return readFrames(recording.looks[look]);
  };
  return { samples, letters };
}

const mistakes = async (recording: Recording): Promise<string[]> => {
  const outcome = await recognizeRecitation({ ...play(recording), surah: recording.surah, startVerse: recording.from });
  if (outcome.kind !== 'result') throw new Error(outcome.kind);
  return summarizeResult(outcome.result).mistakes.map((m) => `${m.verse}:${m.wordIndex} ${m.kind}`);
};

const never: Letters = async () => {
  throw new Error('Das Modell darf hier nicht gefragt werden');
};
const silent: Letters = async () => ({ frames: 0, logProbs: new Float32Array(0) });

describe('recognizeRecitation', () => {
  it('Aufnahme ohne Absicht falsch: nur der eine echte Versprecher', async () => {
    expect(await mistakes(RECORDINGS.correct)).toEqual(['7:13 wrong']);
  });

  it('Aufnahme mit absichtlichen Fehlern: dasselbe Ergebnis wie auf der Testseite', async () => {
    expect(await mistakes(RECORDINGS.mistakes)).toEqual([
      '2:0 vowel', '4:1 wrong', '4:2 wrong', '4:8 wrong', '6:0 verse', '7:13 wrong', '10:9 wrong', '10:11 wrong',
    ]);
  });

  it('meldet den Fortschritt: erst jedes Stück, dann die Ausschnitte des zweiten Blicks', async () => {
    const seen: RecognizeProgress[] = [];
    const recording = RECORDINGS.correct;
    await recognizeRecitation({ ...play(recording), surah: 31, startVerse: 1, onProgress: (p) => seen.push(p) });
    const parts = recording.parts.length;
    expect(seen.slice(0, parts)).toEqual(recording.parts.map((_, i) => ({ step: 'listen', part: i + 1, parts })));
    expect(seen.slice(parts)).toEqual(Object.keys(recording.looks).map((_, i) => ({ step: 'recheck', look: i + 1 })));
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
});

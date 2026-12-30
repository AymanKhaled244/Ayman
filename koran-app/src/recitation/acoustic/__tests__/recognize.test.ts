import { getRefWords } from '@/quran';
import { msToSamples } from '@/speech/pcm';

import { afterLead, frameNumber, play, RECORDINGS } from '../__testutils__/recordings';
import { SAMPLES_PER_FRAME } from '../recheck';
import { recognizeRecitation, START_LEAD_FRAMES, type Letters, type RecognizeProgress } from '../recognize';
import { modelOutputs } from '../soundScore';
import { CTC_BLANK, CTC_CHARS, CTC_VOCAB_SIZE } from '../vocab';

const LEVEL = 5000;
const STRAY = CTC_CHARS.indexOf('\u0646');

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
    const looks = Object.keys(recording.looks).length;
    expect(seen.slice(0, parts)).toEqual(recording.parts.map((_, i) => ({ step: 'listen', part: i + 1, parts })));
    const once = looks + recording.chains.length;
    expect(seen.slice(parts, parts + once)).toEqual(
      Object.keys(recording.looks).map((key, i) => {
        const [from, to] = key.split('-').map(Number);
        return expect.objectContaining({ step: 'recheck', look: i + 1, from, to });
      }).concat(recording.chains.map((_, i) => ({ step: 'recheck', look: looks + i + 1 }))),
    );
    // Alif-Lam-Mim am Anfang ist „nicht sicher“: Dann folgt der zweite Versuch, gezählt wird weiter.
    const rest = seen.slice(parts + once);
    expect(rest.length).toBeGreaterThan(0);
    expect(rest).toEqual(rest.map((_, i) => ({ step: 'recheck', look: once + i + 1 })));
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
      const number = frameNumber(samples, at);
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

  describe('zweiter Versuch mit Stille vor dem Anfang', () => {
    const lead = START_LEAD_FRAMES * SAMPLES_PER_FRAME;
    const text = getRefWords(110, 1, 1).flatMap(({ display }) => [...modelOutputs(display).flatMap((v) => [v, v, CTC_BLANK, CTC_BLANK]), 0, CTC_BLANK]);
    const samples = new Int16Array(text.length * SAMPLES_PER_FRAME);
    for (let t = 0; t < text.length; t++) samples.fill(LEVEL + t, t * SAMPLES_PER_FRAME, (t + 1) * SAMPLES_PER_FRAME);
    /** Versteht die ersten `lost` Rahmen nicht: `now` ohne, `later` mit Stille davor. */
    const recite = async (now: number, later: number) => {
      let tries = 0;
      const letters: Letters = async (pcm) => {
        const quiet = pcm.length > lead && pcm.subarray(0, lead).every((v) => v === 0);
        if (quiet) tries++;
        const frames = pcm.length / SAMPLES_PER_FRAME;
        const logProbs = new Float32Array(frames * CTC_VOCAB_SIZE).fill(Math.log(1e-5));
        for (let k = 0; k < frames; k++) {
          const t = pcm[k * SAMPLES_PER_FRAME] - LEVEL;
          logProbs[k * CTC_VOCAB_SIZE + (t < (quiet ? later : now) ? (t >= 0 && t % 4 < 2 ? STRAY : CTC_BLANK) : (text[t] ?? CTC_BLANK))] = 0;
        }
        return { frames, logProbs };
      };
      const outcome = await recognizeRecitation({ samples, surah: 110, startVerse: 1, letters });
      if (outcome.kind !== 'result') throw new Error(outcome.kind);
      const said = outcome.result.words.filter((w) => w.verse === 1);
      return { tries, wrong: said.filter((w) => w.status !== 'correct').length, start: outcome.result.spans[0]?.from };
    };

    it('Anfang gleich verstanden: kein zweiter Versuch', async () => {
      expect(await recite(0, 0)).toEqual({ tries: 0, wrong: 0, start: expect.any(Number) });
    });

    it('Anfang nur mit Stille davor verstanden: Der zweite Versuch zählt, die Stellen verschieben sich nicht', async () => {
      const { tries, wrong, start } = await recite(40, 0);
      expect(tries).toBeGreaterThan(0);
      expect(wrong).toBe(0);
      expect(start).toBeLessThan(5);
    });

    it('hilft die Stille nicht, bleibt der erste Versuch', async () => {
      const first = await recite(40, 40);
      expect(first.wrong).toBeGreaterThan(0);
      expect((await recite(40, 90)).wrong).toBe(first.wrong);
    });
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

  // Verirrte Buchstaben teilen die Lücke: Früher wurde dann nur das letzte Stück nochmal angehört.
  it.each([
    ['ganz still', []],
    ['mit zwei verirrten Buchstaben', [30, 62]],
  ])('hört eine Stelle nochmal an, an der das Modell ausgesetzt hat (Basmala der Fatiha, %s)', async (_name, stray) => {
    // Je Buchstabe 2 Rahmen, dann 2 Rahmen Leerlauf; beim ersten Mal fehlt die ganze Basmala.
    const outputs: number[] = [];
    let basmalaEnd = 0;
    for (const { verse, display } of getRefWords(1, 1, 3)) {
      for (const v of modelOutputs(display)) outputs.push(v, v, CTC_BLANK, CTC_BLANK);
      outputs.push(0, CTC_BLANK);
      if (verse === 1) basmalaEnd = outputs.length;
    }
    // Jeder Rahmen des Tons trägt seine Nummer, so weiß das nachgestellte Modell, was gefragt ist.
    const samples = new Int16Array(outputs.length * SAMPLES_PER_FRAME);
    for (let t = 0; t < outputs.length; t++) samples.fill(LEVEL + t, t * SAMPLES_PER_FRAME, (t + 1) * SAMPLES_PER_FRAME);
    const asked: number[] = [];
    const recite = (again: boolean) =>
      recognizeRecitation({
        samples,
        surah: 1,
        startVerse: 1,
        letters: afterLead(async (pcm) => {
          const frames = pcm.length / SAMPLES_PER_FRAME;
          asked.push(frames);
          const dropout = frames === outputs.length || !again;
          const logProbs = new Float32Array(frames * CTC_VOCAB_SIZE).fill(Math.log(1e-5));
          for (let k = 0; k < frames; k++) {
            const t = pcm[k * SAMPLES_PER_FRAME] - LEVEL;
            const heard = dropout && t < basmalaEnd ? (stray.includes(t) ? STRAY : CTC_BLANK) : (outputs[t] ?? CTC_BLANK);
            logProbs[k * CTC_VOCAB_SIZE + heard] = 0;
          }
          return { frames, logProbs };
        }),
      });
    const good = await recite(true);
    if (good.kind !== 'result') throw new Error(good.kind);
    expect(new Set(good.result.words.filter((w) => w.verse <= 3).map((w) => w.status))).toEqual(new Set(['correct']));
    expect(asked[1]).toBeGreaterThanOrEqual(basmalaEnd);
    expect(asked[1]).toBeLessThan(basmalaEnd + 5);

    // Setzt es auch allein aus: nicht gehört, aber kein Fehler.
    if (stray.length > 0) return;
    const bad = await recite(false);
    if (bad.kind !== 'result') throw new Error(bad.kind);
    expect(bad.result.words.filter((w) => w.status === 'missing' || w.status === 'wrong')).toEqual([]);
  });
});

/** Live-Rückmeldung mit den echten Test-Aufnahmen: Die Buchstaben-Wahrscheinlichkeiten kommen stückweise an. */
import { getRefWords } from '@/quran';

import { readFrames, RECORDINGS, type Recording } from '../acoustic/__testutils__/recordings';
import { concatFrames, foldPosteriors, type AcousticFrames } from '../acoustic/alignAcoustic';
import { CTC_BLANK, CTC_CHARS, CTC_VOCAB_SIZE } from '../acoustic/vocab';
import { LiveAligner } from '../liveAligner';
import { INITIAL_LIVE_FEEDBACK, updateLiveFeedback } from '../liveFeedback';

/** 2,5 s neuer Ton je Schritt, nach spätestens 14 s wird festgeschrieben (wie LiveTranscriber). */
const STEP = 62;
const MAX_TAIL = 350;

interface Run {
  /** Wörter, für die ein Fehler-Ton kam */
  cues: string[];
  /** Schritt für Schritt: zuletzt richtig gehörtes Wort und alle roten Wörter */
  steps: { lastCorrect: number; red: number[] }[];
}

async function live(recording: Recording): Promise<Run> {
  const aligner = new LiveAligner(recording.surah, recording.from);
  let state = INITIAL_LIVE_FEEDBACK;
  const out: Run = { cues: [], steps: [] };
  const step = async (tail: AcousticFrames | null): Promise<void> => {
    const result = await aligner.align(tail);
    if (result.correctCount === 0) return;
    const update = updateLiveFeedback(state, result, state.at + 2500);
    state = update.state;
    out.cues.push(...update.newMistakes.map((m) => m.key));
    const { words } = update.display;
    out.steps.push({
      lastCorrect: words.findLastIndex((w) => w.status === 'correct'),
      red: words.flatMap((w, i) => (w.status === 'wrong' || w.status === 'missing' ? [i] : [])),
    });
  };
  for (const part of recording.parts) {
    const { frames, logProbs } = readFrames(part.heard);
    const slice = (from: number, to: number) => foldPosteriors(logProbs.subarray(from * CTC_VOCAB_SIZE, to * CTC_VOCAB_SIZE), to - from);
    let start = 0;
    for (let end = STEP; ; end += STEP) {
      const last = end >= frames;
      await step(slice(start, Math.min(end, frames)));
      if (last || end - start >= MAX_TAIL) {
        aligner.commit(slice(start, Math.min(end, frames)), !last);
        start = end;
      }
      if (last) break;
    }
  }
  return out;
}

describe('LiveAligner mit echten Aufnahmen', () => {
  it('richtige Aufnahme: kein Wort wird live falsch rot (7:13 ist ein echter Versprecher)', async () => {
    const { cues, steps } = await live(RECORDINGS.correct);
    expect(cues.filter((key) => key !== '7:13')).toEqual([]);
    expect(steps.length).toBeGreaterThan(50);
    // Am Ende ist trotz Festschreiben alles da: 115 Wörter bis Vers 11.
    expect(steps[steps.length - 1].lastCorrect).toBe(getRefWords(31, 1, 11).length - 1);
  });

  it('Aufnahme mit Fehlern: yuminuna statt yuqimuna (4:1) und der ausgelassene Vers 6 fallen auf', async () => {
    const { cues } = await live(RECORDINGS.mistakes);
    expect(cues).toContain('4:1');
    expect(cues).toContain('6:0');
    expect(cues.every((key) => /^(2:0|4:1|4:2|4:8|6:\d+|7:13|10:9|10:11)$/.test(key))).toBe(true);
  });

  it.each(Object.keys(RECORDINGS) as (keyof typeof RECORDINGS)[])(
    '%s: rot wird nur, was schon mindestens zwei richtige Wörter zurückliegt (danach bleibt es rot)',
    async (name) => {
      const { steps } = await live(RECORDINGS[name]);
      const seen = new Set<number>();
      for (const { lastCorrect, red } of steps) {
        for (const i of red) if (!seen.has(i)) expect(i).toBeLessThan(lastCorrect - 1);
        red.forEach((i) => seen.add(i));
      }
    },
  );
});

describe('LiveAligner: Aufwand und Schnittstellen', () => {
  /** Künstlicher Ton: jeder Buchstabe 2 Rahmen, danach 1 Rahmen Leerlauf. */
  const speak = (words: readonly string[]): AcousticFrames => {
    const outputs: number[] = [];
    for (const word of words) {
      for (const ch of word) {
        const v = CTC_CHARS.indexOf(ch);
        if (v > 0) outputs.push(v, v, CTC_BLANK);
      }
      outputs.push(0, CTC_BLANK);
    }
    const p = new Float32Array(outputs.length * CTC_VOCAB_SIZE).fill(Math.log(1e-5));
    outputs.forEach((v, t) => (p[t * CTC_VOCAB_SIZE + v] = 0));
    return foldPosteriors(p, outputs.length);
  };
  const reference = getRefWords(2, 1, 40);
  const text = reference.map((w) => w.display);

  it('ein langer Vortrag bleibt Wort für Wort richtig, obwohl immer nur das Ende neu gerechnet wird', async () => {
    const aligner = new LiveAligner(2, 1);
    let result = await aligner.align(null);
    for (let i = 0; i < 400; i += 10) {
      aligner.commit(speak(text.slice(i, i + 10)), false);
      result = await aligner.align(null);
    }
    const wrong = result.words.slice(0, 400).filter((w) => w.status !== 'correct');
    expect(wrong).toEqual([]);
    expect(result.words.slice(400).every((w) => w.status === 'pending')).toBe(true);
    expect(result.words.map((w) => w.display)).toEqual(text.slice(0, result.words.length));
  });

  it('ein Wort, das ein Schnitt zerteilt hat, gilt nicht als Fehler, an einer Pause schon', async () => {
    const half = '\u0634\u064f\u0634'; // unverständlicher Rest
    const run = async (cut: boolean) => {
      const aligner = new LiveAligner(2, 2);
      const words = getRefWords(2, 2, 4).map((w) => w.display);
      aligner.commit(speak([...words.slice(0, 5), half + half]), cut);
      return (await aligner.align(speak(words.slice(6)))).words[5].status;
    };
    expect(await run(true)).toBe('unsure');
    expect(await run(false)).toBe('wrong');
  });

  it('beim Wiederholen zählt nur, was im Ton nach dem Fehler kam', async () => {
    const aligner = new LiveAligner(2, 2);
    const words = getRefWords(2, 2, 4).map((w) => w.display);
    const other = '\u0634\u064f\u062e\u064f'.repeat(4); // unverständliches Wort
    // Alles richtig, dann nochmal von vorn und dabei Wort 5 anders gesagt.
    aligner.commit(speak([...words.slice(0, 10), ...words.slice(3, 5), other]), false);
    expect((await aligner.align(null)).words[5].status).not.toBe('wrong');
    expect((await aligner.align(speak(words.slice(6, 10)))).words[5].status).toBe('wrong');
  });

  it('hört eine Lücke nochmal an, bevor es „ausgelassen“ meldet, und zwar nur einmal', async () => {
    const words = getRefWords(2, 2, 4).map((w) => w.display);
    const gap = foldPosteriors(new Float32Array(60 * CTC_VOCAB_SIZE).map((_, i) => (i % CTC_VOCAB_SIZE === CTC_BLANK ? 0 : Math.log(1e-5))), 60);
    const run = async (again: AcousticFrames) => {
      let calls = 0;
      const hear = async () => {
        calls++;
        return again;
      };
      const aligner = new LiveAligner(2, 2, hear);
      aligner.commit(concatFrames([speak(words.slice(0, 5)), gap, speak(words.slice(8))]), false);
      await aligner.align(null);
      const { words: found } = await aligner.align(null);
      return { calls, status: found.slice(5, 8).map((w) => w.status) };
    };
    // Beim zweiten Mal stehen dort doch Buchstaben: überhört, also kein Fehler.
    expect(await run(concatFrames([gap, speak(words.slice(5, 8))]))).toEqual({ calls: 1, status: Array(3).fill('pending') });
    // Weiter nichts (mit und ohne Ton davor gehört): wirklich ausgelassen.
    expect(await run(concatFrames([gap, gap]))).toEqual({ calls: 2, status: Array(3).fill('missing') });
  });

  it('findet wieder hinein, auch wenn der Ton minutenlang zu keiner Stelle passte', async () => {
    const aligner = new LiveAligner(2, 1);
    const other = speak(getRefWords(55, 1, 40).map((w) => w.display));
    aligner.commit(speak(text.slice(0, 20)), false);
    await aligner.align(null);
    for (let i = 0; i < 4; i++) {
      aligner.commit(other, false);
      await aligner.align(null);
    }
    aligner.commit(speak(text.slice(18, 45)), false);
    const { words } = await aligner.align(null);
    expect(words.slice(26, 44).filter((w) => w.status === 'correct').length).toBeGreaterThan(14);
  });

  it('merkt sich vergebliche Anläufe, auch über abgeschlossenen Ton hinweg', async () => {
    const aligner = new LiveAligner(2, 2);
    const words = getRefWords(2, 2, 12).map((w) => w.display);
    aligner.commit(speak(words.slice(0, 9)), false);
    expect((await aligner.align(null)).here).toEqual({ word: 9, wrong: false });
    aligner.commit(speak(words.slice(6, 9)), false);
    expect((await aligner.align(null)).words[9].tries).toBe(1);
    aligner.commit(speak(words.slice(6, 9)), false);
    expect((await aligner.align(null)).words[9].tries).toBe(2);
    for (let i = 9; i < 69; i += 10) {
      aligner.commit(speak(words.slice(i, i + 10)), false);
      const result = await aligner.align(null);
      expect(result.words[9]).toMatchObject({ status: 'correct', tries: 2 });
      expect(result.words.filter((w) => w.tries)).toHaveLength(1);
    }
  });

  it('ein übersprungener langer Vers fällt auf, sobald der nächste läuft', async () => {
    // Al-Baqara 2:20, dann gleich 2:22: 2:21 fehlt. Und 2:281 → 2:283 über den längsten Vers des Korans (128 Wörter).
    for (const [from, next] of [[20, 22], [281, 283]] as const) {
      const aligner = new LiveAligner(2, from);
      const spoken = getRefWords(2, from, from).map((w) => w.display);
      const after = getRefWords(2, next, next).map((w) => w.display);
      aligner.commit(speak(spoken), false);
      await aligner.align(null);
      for (let i = 0; i < 20; i += 4) {
        aligner.commit(speak(after.slice(i, i + 4)), false);
        await aligner.align(null);
      }
      const { words } = await aligner.align(null);
      expect(words.filter((w) => w.verse === next - 1).every((w) => w.status === 'missing')).toBe(true);
      expect(words.filter((w) => w.verse === next).slice(0, 18).every((w) => w.status === 'correct')).toBe(true);
    }
  });
});

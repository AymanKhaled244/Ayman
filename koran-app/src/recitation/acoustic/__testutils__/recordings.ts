/** Test-Aufnahmen (nur Buchstaben-Wahrscheinlichkeiten, kein Ton) aus `__tests__/recordings` lesen. */
import ikhlasYulid from '../__tests__/recordings/ikhlas-yulid.json';
import withMistakes from '../__tests__/recordings/luqman-1-11-fehler-browser.json';
import withoutMistakes from '../__tests__/recordings/luqman-1-11-richtig.json';
import { FRAME_SAMPLES, msToSamples } from '@/speech/pcm';

import { decodeFrames } from '../fixtureCodec';
import { START_LEAD_FRAMES, type Letters } from '../recognize';
import { CTC_BLANK, CTC_VOCAB_SIZE, SAMPLES_PER_FRAME } from '../vocab';

export interface Recording {
  surah: number;
  from: number;
  to: number;
  parts: { samples: number; heard: string }[];
  /** Lücken, die einzeln nochmal angehört wurden, und Ausschnitte des zweiten Blicks: "von-bis" in Samples */
  gaps: Record<string, string>;
  looks: Record<string, string>;
  /** Ketten aus einzelnen Wörtern (soundLook.ts), in der Reihenfolge der Anfragen; `samples` = Länge */
  chains: { samples: number; heard: string }[];
  /** Lautstärke je Rahmen des Modells (255 = lauteste Stelle), je Stück base64: für Pausen und Satzgrenzen */
  levels: string[];
}

/** Luqman 1–11 ohne Absicht falsch · mit absichtlichen Fehlern (über das Mikrofon der Testseite) · Al-Ikhlas mit yulid und yūlid */
export const RECORDINGS = {
  correct: withoutMistakes as Recording,
  mistakes: withMistakes as Recording,
  ikhlas: ikhlasYulid as Recording,
};

export function readFrames(base64: string): { frames: number; logProbs: Float32Array } {
  const logProbs = decodeFrames(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
  return { frames: logProbs.length / CTC_VOCAB_SIZE, logProbs };
}

/** So viele Rahmen Stille lässt `cutSilence` an jedem Rand stehen. */
const KEPT = 5;
const LEVEL = 5000;
/** leiser als eine Lesepause, aber lauter als Stille, die gekürzt wird (2 % der lautesten Stelle) */
const QUIETEST = 0.022;
/** So viele Samples ohne Ton stehen am Anfang jeder Kette, sonst nirgends. */
const CHAIN_LEAD = 3200;

/** Nummer des 20-ms-Rahmens, der bei `at` beginnt (ohne Pausen gezählt); Aufbau siehe `play`. */
export const frameNumber = (samples: Int16Array, at: number): number => samples[at] - samples[at + 2] + 200 * (samples[at + 1] - samples[at + 2]);

/** Ein nachgestelltes Modell, das die Stille vor dem Aufnahme-Anfang (`START_LEAD_FRAMES`) als nichts hört. */
export function afterLead(letters: Letters, onLead?: () => void): Letters {
  const lead = START_LEAD_FRAMES * SAMPLES_PER_FRAME;
  return async (pcm) => {
    if (pcm.length <= lead || pcm.subarray(0, lead).some((v) => v !== 0)) return letters(pcm);
    onLead?.();
    const { frames, logProbs } = await letters(pcm.subarray(lead));
    const out = new Float32Array((START_LEAD_FRAMES + frames) * CTC_VOCAB_SIZE).fill(-20);
    for (let t = 0; t < START_LEAD_FRAMES; t++) out[t * CTC_VOCAB_SIZE + CTC_BLANK] = 0;
    out.set(logProbs, START_LEAD_FRAMES * CTC_VOCAB_SIZE);
    return { frames: START_LEAD_FRAMES + frames, logProbs: out };
  };
}

/**
 * Den Ton gibt es nicht im Repo. Ersatz: gleich lange Stücke mit Pausen dazwischen, in denen jeder
 * 20-ms-Rahmen seine Nummer trägt. Daran erkennt das nachgestellte Modell, welcher Ausschnitt gefragt ist.
 */
export function play(recording: Recording): { samples: Int16Array; letters: Letters } {
  const pause = msToSamples(3000);
  const total = recording.parts.reduce((n, p) => n + pause + p.samples, 0);
  const samples = new Int16Array(total);
  const partAt = new Map<number, string>();
  let at = pause;
  let heardBefore = 0; // Samples ohne Pausen
  for (const [i, part] of recording.parts.entries()) {
    const levels = Array.from(atob(recording.levels[i]), (c) => c.charCodeAt(0));
    partAt.set(heardBefore, part.heard);
    const frames = Math.ceil(part.samples / FRAME_SAMPLES);
    for (let f = KEPT; f < frames - KEPT; f++) {
      const number = heardBefore / FRAME_SAMPLES + f;
      const start = at + f * FRAME_SAMPLES;
      const level = levels[Math.floor((f * FRAME_SAMPLES) / SAMPLES_PER_FRAME)] ?? 255;
      samples.fill(LEVEL * Math.max(QUIETEST, level / 255), start, start + FRAME_SAMPLES);
      samples[start] += number % 200;
      samples[start + 1] += Math.floor(number / 200);
    }
    at += part.samples + pause;
    heardBefore += part.samples;
  }
  let chains = recording.chains.values();
  const letters: Letters = async (pcm) => {
    if (pcm.subarray(0, CHAIN_LEAD).every((x) => x === 0)) {
      const chain = chains.next().value;
      if (chain?.samples !== pcm.length) throw new Error('Kette fehlt: mit record-fixture.mjs neu aufnehmen');
      return readFrames(chain.heard);
    }
    const loud = pcm.findIndex((x) => x > 0);
    const from = frameNumber(pcm, loud) * FRAME_SAMPLES - loud;
    const part = partAt.get(from);
    const same = recording.parts.some((p) => p.samples === pcm.length);
    if (part !== undefined && same) return readFrames(part);
    // Zweiter Blick; an den Rändern der Stücke darf wieder etwas Stille weggefallen sein.
    const near = (a: number, b: number): boolean => Math.abs(a - b) <= 2 * KEPT * FRAME_SAMPLES;
    const find = (stored: Record<string, string>): string | undefined =>
      Object.entries(stored).find(([key]) => {
        const [a, b] = key.split('-').map(Number);
        return near(a, from) && near(b, from + pcm.length);
      })?.[1];
    const heard = find(recording.gaps) ?? find(recording.looks);
    if (heard === undefined) throw new Error(`Ausschnitt ${from}-${from + pcm.length} fehlt: mit record-fixture.mjs neu aufnehmen`);
    return readFrames(heard);
  };
  // Der zweite Versuch (Stille vor dem Anfang) fragt alles noch einmal.
  return { samples, letters: afterLead(letters, () => (chains = recording.chains.values())) };
}

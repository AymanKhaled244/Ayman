/**
 * Zweiter Blick auf verdächtige Wörter. Das Buchstaben-Modell kennt den Koran und „verbessert“ sich in
 * langen Stücken manchmal zum bekannten Text; ein einzelner Ausreißer ist umgekehrt noch kein Fehler.
 * Deshalb wird ein verdächtiges Wort in mehreren kurzen Ausschnitten noch einmal angehört. Erst wenn die
 * Abweichung dort bestehen bleibt, zählt sie.
 *
 * Schwellen gemessen an echten Aufnahmen, siehe tools/model/acoustic-test/README.md.
 */
import type { RefWord, WordResult } from '@/types';

import { countWords } from '../countWords';
import { isMuqattaat, softenMuqattaat } from '../muqattaat';

import { alignAcoustic, alignWithoutSwallowing, concatFrames, type AcousticFrames, type AcousticResult, type FrameSpan } from './alignAcoustic';
import { breathe } from './pace';
import { freeSound } from './readings';
import { checkWord, nearestSpace, ownVowel, withVowel, type WordCheck, type WordIssue } from './wordCheck';
import { lookAtSounds, type HearChain } from './soundLook';
import type { Ears } from './verdict';
import { SAMPLES_PER_FRAME, wordClasses } from './vocab';

/** Ein Stück der Aufnahme: was das Modell gehört hat und wie lang der Ton NACH `cutSilence` war. */
export interface HeardPart {
  audio: AcousticFrames;
  samples: number;
}

/**
 * Hört einen Ausschnitt neu an; `from`/`to` in Samples der aneinandergehängten Stücke (nach `cutSilence`),
 * `word` von `words` = welche der auffälligen Stellen gerade dran ist.
 */
export type Listen = (from: number, to: number, word: number, words: number) => Promise<AcousticFrames>;

export { SAMPLES_PER_FRAME };

/** Für den dritten Blick auf einzelne Laute (soundLook.ts): Ton ohne Stille, wie die Stücke aneinandergehängt. */
export interface SoundOptions {
  pcm: Int16Array;
  hear: HearChain;
  ears?: Ears;
}

/**
 * Ausschnitte: so viele Wörter davor und danach. Mit weniger Umgebung schreibt das Modell Unsinn,
 * und die ersten Laute eines Ausschnitts versteht es immer schlecht.
 */
const WINDOWS: readonly (readonly [number, number])[] = [[3, 3], [4, 2], [5, 5], [2, 4], [2, 2], [3, 6]];
/** Höchstens so viele Rahmen je Wort Umgebung (ein rotes Wort kann viele Sekunden umfassen). */
const MAX_FRAMES_PER_WORD = 45;
/** Ton nach dem letzten Wort, wenn dahinter keine Wortgrenze zu hören ist. */
const TAIL_FRAMES = 20;

/** Höchstens so viele Ausschnitte je Aufnahme, damit das Ergebnis nicht ewig dauert. */
const MAX_LOOKS = 90;

/** Ein Ausschnitt, der fast die ganze Aufnahme umfasst, ist kein zweiter Blick. */
const MAX_WINDOW_SHARE = 0.85;

const MIN_HITS = 3;
const MIN_SHARE = 0.75;
/** So oft muss ein rotes Wort im zweiten Blick sauber klingen, damit es doch richtig ist. */
const MIN_CLEAN = 2;
/** Gibt es zu wenig Umgebung für einen zweiten Blick, muss der erste fast sicher sein. */
const CERTAIN = 0.99;

/** Alif-Lam-Mim dauert mit allen Dehnungen höchstens etwa 6 s. */
const MAX_MUQATTAAT_FRAMES = 150;

/** Längere rote Stellen bleiben, wie sie sind (z. B. ein ganzer Vers ausgelassen). */
const MAX_RED_WORDS = 6;

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, k) => from + k);
const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);

/** u und i verwechselt das Modell bei richtig gelesenen Wörtern fast nie, a und i dagegen oft. */
const isClearPair = (issue: WordIssue, own: string | null): boolean => issue.vowel !== 'a' && own !== 'a';

/** Der erwartete Buchstabe ist so gut wie nicht zu hören, gemessen an dem, was stattdessen kommt. */
const isGone = (issue: WordIssue): boolean => issue.expected <= Math.max(0.05, issue.heard / 10);

/** Reicht der erste Blick für einen Verdacht? */
function isSuspicious(issue: WordIssue, own: string | null, firstWord: boolean): boolean {
  switch (issue.kind) {
    case 'extra':
      // Vor dem allerersten Wort kann alles Mögliche stehen (Räuspern, Rest der Basmala).
      return issue.heard >= 0.4 && !(firstWord && issue.at === 0);
    case 'other':
      return issue.heard >= 0.3 && isGone(issue);
    case 'missing':
      return issue.expected <= 0.01;
    case 'vowel':
      return isClearPair(issue, own) ? issue.heard >= 0.12 && issue.expected <= 0.8 : issue.heard >= 0.4 && issue.expected <= 0.3;
  }
}

/** Hier sind zwei Aussprachen richtig. */
function isFree(issue: WordIssue, word: RefWord): boolean {
  const free = freeSound(word);
  return free?.at === issue.at && (free.kind === 'vowel' ? issue.kind === 'vowel' : issue.kind === 'other' || issue.kind === 'missing');
}

/** Dieselbe Abweichung im neuen Ausschnitt? */
function sameIssue(issue: WordIssue, check: WordCheck): WordIssue | undefined {
  return check.issues.find(
    (x) =>
      x.at === issue.at &&
      (issue.kind === 'vowel'
        ? x.kind === 'vowel' && x.vowel === issue.vowel
        : issue.kind === 'extra'
          ? x.kind === 'extra' && x.letter === issue.letter
          : x.kind === 'other' || x.kind === 'missing'),
  );
}

/** Spricht dieser Ausschnitt für die Abweichung? */
function isHeardAgain(issue: WordIssue, own: string | null, check: WordCheck): boolean {
  const again = sameIssue(issue, check);
  if (!again) return false;
  return issue.kind !== 'vowel' || (isClearPair(issue, own) ? again.heard >= 0.3 : again.heard > again.expected);
}

function isConfirmed(issue: WordIssue, own: string | null, checks: readonly WordCheck[], possible: number): boolean {
  const hits = checks.filter((c) => isHeardAgain(issue, own, c)).map((c) => sameIssue(issue, c) as WordIssue);
  // Das Modell neigt zum bekannten Text: Es muss den falschen Vokal nicht jedes Mal hören.
  if (issue.kind === 'vowel' && isClearPair(issue, own)) return hits.length >= 2 && hits.some((x) => x.heard > x.expected);
  // Einen fehlenden Buchstaben verschluckt das Modell in kurzen Clips selbst: nie ohne zweiten Blick.
  if (possible < MIN_HITS) return issue.kind !== 'missing' && issue.heard >= CERTAIN && issue.expected <= 1 - CERTAIN;
  if (hits.length < MIN_HITS || hits.length < MIN_SHARE * checks.length) return false;
  const heard = mean([issue.heard, ...hits.map((x) => x.heard)]);
  const expected = [issue.expected, ...hits.map((x) => x.expected)];
  switch (issue.kind) {
    case 'extra':
      return heard >= 0.8;
    case 'other':
      return isGone(issue) && hits.every(isGone);
    case 'missing':
      return Math.max(...expected) <= 0.01;
    case 'vowel':
      return heard >= 0.4 && mean(expected) <= 0.3;
  }
}

/** Genaue Prüfung von Wort `i`; `null`, wenn es im Ton nicht lautgetreu gefunden wurde. */
function checkAt(reference: readonly RefWord[], result: AcousticResult, audio: AcousticFrames, i: number): WordCheck | null {
  const span = result.spans[i];
  if (!span || !audio.logProbs || result.words[i].status !== 'correct') return null;
  let before = 0;
  for (let k = i - 1; k >= 0 && before === 0; k--) {
    const s = result.spans[k];
    // Ein falsches Wort davor kann den ersten Buchstaben dieses Wortes geschluckt haben (بِـ).
    if (s) before = result.words[k].status === 'wrong' ? s.from : s.to;
  }
  const after = result.spans.slice(i + 1).find((s) => s !== null && s.from >= span.to)?.from ?? audio.frames;
  return checkWord(audio.logProbs, reference[i].display, span, Math.min(before, span.from), after, reference[i + 1]?.display ?? null);
}

interface Window {
  first: number;
  last: number;
  from: number;
  to: number;
}

/**
 * Wer die Fatiha ohne Basmala beginnt: Das Modell erwartet sie so stark, dass es sie in „al-hamdu lillah“
 * hineinschreibt. Fehlt dort direkt nach einer ausgelassenen Basmala etwas, ist das kein sicherer Fehler.
 */
function softenAfterBasmala(words: readonly WordResult[]): WordResult[] {
  const out = [...words];
  const second = words.findIndex((w) => w.surah === 1 && w.verse === 2);
  const before = words[second - 1]?.status;
  if (before !== 'missing' && before !== 'unsure') return out;
  for (let i = second; i < words.length && words[i].verse === 2 && (words[i].status === 'missing' || words[i].status === 'wrong'); i++) {
    out[i] = { ...words[i], status: 'unsure', heard: undefined };
  }
  return out;
}

/** So viele Buchstaben müssen nach dem letzten erkannten Wort noch kommen, gemessen am nächsten Soll-Wort. */
const MIN_TAIL_SHARE = 0.5;
const MIN_TAIL_LETTERS = 3;
/** Ab so vielen Buchstaben lohnt es sich, das Ende nochmal allein anzuhören. */
const MIN_TAIL_TO_LISTEN = 2;
/** So viele Wörter davor kommen dabei mit; in so vielen Ausschnitten muss das letzte Wort sauber klingen. */
const TAIL_WINDOWS: readonly number[] = [0, 1, 2];
const MIN_CLEAN_TAILS = 2;

/**
 * Bricht die Aufnahme mitten im Vers ab und kommt nach dem letzten erkannten Wort noch etwas, war das wohl das
 * nächste Wort. `null`, wenn dort nichts mehr zu hören ist oder das letzte Wort den Vers schon abschließt.
 */
function unclearEnd(words: readonly WordResult[], result: AcousticResult, audio: AcousticFrames): { word: number; from: number; letters: number } | null {
  const last = words.findLastIndex((w) => w.status !== 'pending');
  const next = words[last + 1];
  if (last < 0 || !next || next.verse !== words[last].verse) return null;
  const from = Math.max(0, ...result.spans.map((s) => s?.to ?? 0));
  const letters = audio.onsets.subarray(from).reduce((a, b) => a + b, 0);
  const share = letters / Math.max(1, wordClasses(next.display).length);
  return letters >= MIN_TAIL_TO_LISTEN && share >= MIN_TAIL_SHARE ? { word: last + 1, from, letters } : null;
}

/** Ausschnitte rund um die Wörter `start` bis `stop`, jeder anders als die ganze Aufnahme. */
function windowsAround(result: AcousticResult, audio: AcousticFrames, logProbs: Float32Array, start: number, stop: number): Window[] {
  const { spans } = result;
  const inside = spans.slice(start, stop + 1).filter((s) => s !== null);
  // Ausgelassene Wörter haben keinen Ort: Dann zählt die Stelle zwischen den Nachbarn.
  const target =
    inside.length > 0
      ? { from: Math.min(...inside.map((s) => s.from)), to: Math.max(...inside.map((s) => s.to)) }
      : { from: spans[start - 1]?.to ?? 0, to: spans[stop + 1]?.from ?? audio.frames };
  if (target.from > target.to) return [];
  const edge = (k: number): FrameSpan | null => (k >= start && k <= stop ? target : (spans[k] ?? null));
  // Nachbarn müssen im Ton direkt anschließen (bei Wiederholungen tun sie das nicht).
  const joined = (k: number): boolean => {
    const a = edge(k);
    const b = edge(k + 1);
    return a !== null && b !== null && a.to <= b.from;
  };
  const seen = new Set<string>();
  const out: Window[] = [];
  for (const [left, right] of WINDOWS) {
    let first = start;
    let last = stop;
    while (start - first < left && joined(first - 1)) first--;
    while (last - stop < right && joined(last)) last++;
    const a = edge(first) ?? target;
    const b = edge(last) ?? target;
    // An der gehörten Wortgrenze schneiden; fehlen Wörter davor (Anfang), zählt der Ton davor als Umgebung.
    const cut = start - first < left ? 0 : (nearestSpace(logProbs, a.from - 1, -1, 0) ?? a.from);
    const from = Math.max(cut, target.from - left * MAX_FRAMES_PER_WORD);
    const end = nearestSpace(logProbs, b.to, 1, audio.frames) ?? Math.min(audio.frames - 1, b.to + TAIL_FRAMES);
    const to = Math.min(end + 1, target.to + (right + 1) * MAX_FRAMES_PER_WORD);
    const key = `${from}-${to}`;
    if (seen.has(key) || to - from > MAX_WINDOW_SHARE * audio.frames) continue;
    seen.add(key);
    out.push({ first, last, from, to });
  }
  return out;
}

/** Abgleich mit genauer Wortprüfung. `parts` = Stücke der Aufnahme in Reihenfolge, ohne `sounds` nur zwei Blicke. */
export async function alignStrict(
  reference: readonly RefWord[],
  parts: readonly HeardPart[],
  listen: Listen,
  sounds?: SoundOptions,
): Promise<AcousticResult> {
  const audio = concatFrames(parts.map((p) => p.audio));
  const result = await alignWithoutSwallowing(reference, audio);
  const { logProbs } = audio;
  if (!logProbs) return result;
  const words: WordResult[] = [...result.words];
  const firstSpoken = result.spans.findIndex((s) => s !== null);
  let budget = MAX_LOOKS;
  let place = 0;
  let places = 0;

  const sampleAt = (frame: number): number => {
    let samples = 0;
    let rest = frame;
    for (const p of parts) {
      if (rest <= p.audio.frames) return samples + Math.min(p.samples, rest * SAMPLES_PER_FRAME);
      rest -= p.audio.frames;
      samples += p.samples;
    }
    return samples;
  };

  const suspicious = (i: number, check: WordCheck): WordIssue[] =>
    // Vokale prüft der dritte Blick genauer.
    check.issues.filter((x) => !(sounds && x.kind === 'vowel') && !isFree(x, reference[i]) && isSuspicious(x, ownVowel(reference[i].display, x.at), i === firstSpoken));

  /**
   * Hört die Wörter `start` bis `stop` in den Ausschnitten neu an: je Ausschnitt eine Prüfung pro Wort.
   * Sind sich die ersten `MIN_HITS` Ausschnitte nach `agrees` einig, reicht das.
   */
  const listenAgain = async (
    start: number,
    stop: number,
    agrees: (check: WordCheck | null, k: number) => boolean,
  ): Promise<{ looks: (WordCheck | null)[][]; possible: number }> => {
    place++;
    const windows = windowsAround(result, audio, logProbs, start, stop);
    const looks: (WordCheck | null)[][] = [];
    for (const w of windows) {
      if (budget-- <= 0) return { looks: [], possible: MIN_HITS };
      const again = await listen(sampleAt(w.from), sampleAt(w.to), place, places);
      const aligned = alignAcoustic(reference.slice(w.first, w.last + 1), again, undefined, true);
      const section = reference.slice(w.first, w.last + 2);
      looks.push(range(start, stop).map((i) => checkAt(section, aligned, again, i - w.first)));
      const votes = looks.map((l) => l.map(agrees));
      if (looks.length === MIN_HITS && votes.every((v) => v.every((x) => x === votes[0][0]))) break;
    }
    return { looks, possible: windows.length };
  };

  // Grüne Wörter: Bleibt eine Abweichung bestehen, sind sie falsch.
  const doubtful: { i: number; check: WordCheck; suspects: WordIssue[] }[] = [];
  for (let i = 0; i < reference.length; i++) {
    if (isMuqattaat(reference[i].display)) continue;
    await breathe();
    const check = checkAt(reference, result, audio, i);
    const suspects = check ? suspicious(i, check) : [];
    if (check && suspects.length > 0) doubtful.push({ i, check, suspects });
  }
  // Rote Stellen: Klingen sie im zweiten Blick sauber, waren sie ein Hörfehler des Modells.
  const isRed = (i: number): boolean => {
    const w = result.words[i];
    return w !== undefined && (w.status === 'wrong' || w.status === 'missing') && !isMuqattaat(w.display);
  };
  const red: number[][] = [];
  for (let start = 0; start < reference.length; start++) {
    if (!isRed(start)) continue;
    let stop = start;
    while (isRed(stop + 1)) stop++;
    if (stop - start < MAX_RED_WORDS) red.push(range(start, stop));
    start = stop;
  }
  places = doubtful.length + red.length;

  for (const { i, check, suspects } of doubtful) {
    const { looks, possible } = await listenAgain(i, i, (c) => c !== null && suspects.some((x) => isHeardAgain(x, ownVowel(reference[i].display, x.at), c)));
    const checks = looks.map((l) => l[0]).filter((c) => c !== null);
    const confirmed = suspects.filter((x) => isConfirmed(x, ownVowel(reference[i].display, x.at), checks, possible));
    const vowel = confirmed.find((x) => x.kind === 'vowel');
    if (confirmed.some((x) => x.kind !== 'vowel')) words[i] = { ...words[i], status: 'wrong', heard: check.text || undefined };
    else if (vowel?.vowel) words[i] = { ...words[i], status: 'vowel', heard: withVowel(reference[i].display, vowel.at, vowel.vowel) };
  }
  for (const group of red) {
    const isClean = (c: WordCheck | null, k: number): boolean => c !== null && suspicious(group[k], c).length === 0;
    const { looks } = await listenAgain(group[0], group[group.length - 1], isClean);
    group.forEach((i, k) => {
      const clean = looks.filter((l) => isClean(l[k], k)).length;
      if (clean >= MIN_CLEAN) words[i] = { ...words[i], status: clean > looks.length / 2 ? 'correct' : 'unsure' };
    });
  }

  // Letztes Wort undeutlich (oft wad-dallin mit langer Dehnung): das Ende nochmal allein und mit wenig Umgebung anhören.
  const spans = [...result.spans];
  const end = unclearEnd(words, result, audio);
  if (end) {
    let clean = 0;
    for (const left of TAIL_WINDOWS) {
      const first = end.word - left;
      const from = left === 0 ? end.from : spans[first]?.from;
      if (from === undefined || from > end.from) break;
      const again = await listen(sampleAt(from), sampleAt(audio.frames), places + 1, places + 1);
      const section = reference.slice(first, end.word + 1);
      const check = checkAt(section, alignAcoustic(section, again, undefined, true), again, left);
      if (check && suspicious(end.word, check).length === 0) clean++;
    }
    if (clean >= MIN_CLEAN_TAILS) {
      words[end.word] = { ...words[end.word], status: 'correct' };
      spans[end.word] = { from: end.from, to: audio.frames };
    } else if (end.letters >= MIN_TAIL_LETTERS) words[end.word] = { ...words[end.word], status: 'unsure' };
  }

  // Falsche Laute in Wörtern, die sonst stimmen.
  if (sounds) {
    const green = spans.map((s, i) => (words[i].status === 'correct' && !isMuqattaat(words[i].display) ? s : null));
    const findings = await lookAtSounds({ ...sounds, reference, spans: green, logProbs, frames: audio.frames, sampleAt });
    for (const [i, finding] of findings) words[i] = { ...words[i], status: finding.sure ? 'wrong' : 'vowel', heard: finding.heard };
  }
  // Die Buchstaben am Suren-Anfang schlucken im Abgleich oft die Basmala davor: nur das Ende davon gehört zu ihnen.
  spans.forEach((span, i) => {
    if (span && isMuqattaat(words[i].display)) spans[i] = { from: Math.max(span.from, span.to - MAX_MUQATTAAT_FRAMES), to: span.to };
  });
  const final = softenAfterBasmala(softenMuqattaat(words));
  return { ...result, spans, words: final, ...countWords(final) };
}

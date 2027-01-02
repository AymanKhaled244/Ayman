/**
 * Live-Rückmeldung beim Rezitieren: entscheidet nach jedem Zwischen-Abgleich,
 * welche Wörter schon sicher falsch/fehlend sind (→ rot + sanfter Ton) und welche
 * Verse fehlerfrei fertig sind (→ leiser Klang).
 *
 * Gegen falschen Alarm (das Schlimmste für Lernende):
 *  - Ein Fehler zählt erst als „bestätigt“, wenn danach schon mindestens
 *    `confirmAfter` (2) Wörter RICHTIG erkannt wurden. Das gerade gesprochene Wort
 *    (und das davor) wird also nie vorschnell markiert – der Abgleich kann es noch
 *    anders zuordnen, sobald mehr Text da ist.
 *  - Zusätzlich muss der Fehler `stableMs` (2,5 s) lang in jedem Zwischenstand stehen,
 *    außer es folgen schon `confirmAfterFast` (4) richtige Wörter und das Wort galt
 *    nicht gerade eben noch als richtig. Das Modell ändert den offenen Teil manchmal ab.
 *    Gemessen wird Zeit, nicht die Zahl der Zwischenstände: Die kommen je nach Gerät mehrmals pro Sekunde.
 *  - Hängen geblieben: Nach dem zweiten vergeblichen Anlauf an derselben Stelle (`tries.ts`) wird das Wort rot, ohne dass es
 *    weitergehen muss, und bleibt rot, auch wenn es danach richtig kommt. Wer nach einem falschen Wort oder nach dem ersten neuen
 *    Ansetzen `quietMs` (3 s) schweigt, weiß nicht weiter: Auch das zählt als Anlauf.
 *  - Fehlt ein ganzer Vers, genügt ein Zwischenstand: Wer schon im nächsten Vers ist, soll es sofort merken.
 *  - Unbestätigte Fehler werden neutral gezeigt (nicht rot).
 *  - Jedes Wort löst höchstens EINMAL einen Ton aus, auch wenn es später wieder
 *    verschwindet und erneut auftaucht.
 *  - Bestätigte Fehler, die ein späterer Zwischenstand als richtig erkennt, werden
 *    wieder normal (grün) gezeigt – ohne neuen Ton.
 *
 * Reines TypeScript, ohne React/native Module.
 */
import type { AlignmentResult, WordResult } from '@/types';

import { STUCK_TRIES } from './tries';

export interface LiveFeedbackOptions {
  /** Richtige Wörter nach einem Fehler, bevor er bestätigt wird. */
  confirmAfter: number;
  /** Ab so vielen richtigen Wörtern danach genügt ein einziger Zwischenstand. */
  confirmAfterFast: number;
  /** So lange muss der Fehler in allen Zwischenständen stehen. */
  stableMs: number;
  /** So lange Stille heißt: kommt nicht weiter. */
  quietMs: number;
  /** Kürzer standhafte zweite Anläufe zählen nicht, der Abgleich schwankt beim Neuansetzen. */
  stuckMs: number;
}

export const DEFAULT_LIVE_FEEDBACK: Readonly<LiveFeedbackOptions> = Object.freeze({
  confirmAfter: 2,
  confirmAfterFast: 4,
  stableMs: 2500,
  quietMs: 3000,
  stuckMs: 500,
});

export interface LiveFeedbackState {
  /** Wörter (`vers:wort`), für die schon ein Ton kam. */
  readonly cued: ReadonlySet<string>;
  /** Seit wann ein Wort ununterbrochen falsch/fehlend ist. `correct`: Es galt schon einmal als richtig. */
  readonly errors: ReadonlyMap<string, { since: number | null; correct: boolean }>;
  /** Seit wann ein Wort zwei vergebliche Anläufe hat */
  readonly stuck: ReadonlyMap<string, number>;
  /** Uhrzeit des letzten Zwischenstands in ms */
  readonly at: number;
  /** Verse, für die schon der „fertig“-Klang kam. */
  readonly completed: ReadonlySet<number>;
  /** Verse mit mindestens einem bestätigten Fehler (bekommen keinen Klang). */
  readonly flawed: ReadonlySet<number>;
}

export const INITIAL_LIVE_FEEDBACK: LiveFeedbackState = {
  cued: new Set(),
  errors: new Map(),
  stuck: new Map(),
  at: 0,
  completed: new Set(),
  flawed: new Set(),
};

export interface LiveMistake {
  key: string;
  verse: number;
  wordIndex: number;
  kind: 'wrong' | 'missing';
  /** Zweimal nicht weitergekommen */
  stuck?: boolean;
}

export interface LiveFeedbackUpdate {
  state: LiveFeedbackState;
  /**
   * Was angezeigt wird: richtige Wörter grün, bestätigte Fehler rot/orange,
   * alles andere neutral ('pending'), auch 'unsure' und 'vowel': das entscheidet erst die Auswertung.
   */
  display: AlignmentResult;
  /** Neu bestätigte Fehler in diesem Schritt (→ ein Ton für alle zusammen). */
  newMistakes: LiveMistake[];
  /** Verse, die in diesem Schritt fehlerfrei fertig wurden. */
  newCompletedVerses: number[];
  /** Wörter, an denen man schon vorbei ist, ohne dass sie sicher richtig oder falsch wären. */
  passed: string[];
  /** Vers des zuletzt richtig erkannten Wortes (zum Mitscrollen), sonst `null`. */
  currentVerse: number | null;
}

export function liveKey(verse: number, wordIndex: number): string {
  return `${verse}:${wordIndex}`;
}

function isError(w: WordResult): w is WordResult & { status: 'wrong' | 'missing' } {
  return w.status === 'wrong' || w.status === 'missing';
}

function neutral({ heard: _heard, ...word }: WordResult): WordResult {
  return { ...word, status: 'pending' };
}

/**
 * Verarbeitet einen neuen Zwischen-Abgleich (Gesamttext bis jetzt). `at` = Uhrzeit in ms, gleichmäßig laufend.
 * `quietMs` = wie lange schon niemand mehr spricht.
 */
export function updateLiveFeedback(
  prev: LiveFeedbackState,
  result: AlignmentResult,
  at: number,
  options: Partial<LiveFeedbackOptions> = {},
  quietMs = 0,
): LiveFeedbackUpdate {
  const opt = { ...DEFAULT_LIVE_FEEDBACK, ...options };
  const words = result.words;
  const n = words.length;

  // Anzahl richtiger Wörter NACH Position i.
  const correctAfter = new Int32Array(n + 1);
  for (let i = n - 1; i >= 0; i--) correctAfter[i] = correctAfter[i + 1] + (words[i].status === 'correct' ? 1 : 0);
  const correctAfterOf = (i: number) => correctAfter[i + 1];

  const here = result.here && quietMs >= opt.quietMs ? result.here : null;
  const stuck = new Map<string, number>();
  const cued = new Set(prev.cued);
  const errors = new Map<string, { since: number | null; correct: boolean }>();
  const completed = new Set(prev.completed);
  const flawed = new Set(prev.flawed);
  const newMistakes: LiveMistake[] = [];
  const passed: string[] = [];
  const displayWords: WordResult[] = new Array<WordResult>(n);
  const said = new Set(words.filter((w) => w.status !== 'missing').map((w) => w.verse));
  let currentVerse: number | null = null;
  let correctCount = 0;
  let recitedCount = 0;

  for (let i = 0; i < n; i++) {
    const w = words[i];
    const key = liveKey(w.verse, w.wordIndex);
    let shown: WordResult;
    const tries = (w.tries ?? 0) + (here?.word === i ? 1 : 0);
    if (tries >= STUCK_TRIES || prev.stuck.has(key)) stuck.set(key, prev.stuck.get(key) ?? at);
    const since = stuck.get(key);
    if (since !== undefined && (here?.word === i || at - since >= opt.stuckMs)) {
      shown = { ...w, status: 'wrong', tries: Math.max(tries, STUCK_TRIES) };
      delete shown.heard;
      if (w.status === 'correct') currentVerse = w.verse;
      if (!flawed.has(w.verse) || !cued.has(key)) {
        flawed.add(w.verse);
        cued.add(key);
        newMistakes.push({ key, verse: w.verse, wordIndex: w.wordIndex, kind: 'wrong', stuck: true });
      }
    } else if (here?.word === i && here.wrong) {
      // Falsch gesagt, und dann nichts mehr: Darauf wartet man sonst vergeblich.
      shown = { ...w, status: 'wrong' };
      if (!cued.has(key)) {
        cued.add(key);
        flawed.add(w.verse);
        newMistakes.push({ key, verse: w.verse, wordIndex: w.wordIndex, kind: 'wrong' });
      }
    } else if (w.status === 'correct') {
      shown = w;
      errors.set(key, { since: null, correct: true });
      currentVerse = w.verse;
    } else if (isError(w)) {
      const before = prev.errors.get(key);
      const since = before?.since ?? at;
      const correct = before?.correct ?? false;
      errors.set(key, { since, correct });
      const stable = at - since >= opt.stableMs;
      const after = correctAfterOf(i);
      const confirmed =
        cued.has(key) ||
        (after >= opt.confirmAfter && (stable || !said.has(w.verse) || (!correct && after >= opt.confirmAfterFast)));
      if (confirmed) {
        shown = w;
        if (!cued.has(key)) {
          cued.add(key);
          flawed.add(w.verse);
          newMistakes.push({ key, verse: w.verse, wordIndex: w.wordIndex, kind: w.status });
        }
      } else {
        shown = neutral(w);
      }
    } else {
      shown = neutral(w);
      if (correctAfterOf(i) >= opt.confirmAfterFast) passed.push(key);
    }
    displayWords[i] = shown;
    if (shown.status === 'correct') correctCount++;
    if (shown.status !== 'pending') recitedCount++;
  }

  // Fertige Verse: alle Wörter richtig, und danach wurde schon weiter rezitiert.
  const newCompletedVerses: number[] = [];
  let start = 0;
  while (start < n) {
    const verse = words[start].verse;
    let end = start;
    let allCorrect = true;
    while (end < n && words[end].verse === verse) {
      if (words[end].status !== 'correct') allCorrect = false;
      end++;
    }
    if (allCorrect && correctAfterOf(end - 1) >= 1 && !completed.has(verse) && !flawed.has(verse)) {
      completed.add(verse);
      newCompletedVerses.push(verse);
    }
    start = end;
  }

  return {
    state: { cued, errors, stuck, at, completed, flawed },
    display: { words: displayWords, extraWords: result.extraWords, recitedCount, correctCount },
    newMistakes,
    newCompletedVerses,
    passed,
    currentVerse,
  };
}

/**
 * Nach dem Stopp: Fehler im Endergebnis, für die live noch kein Ton kam
 * (z. B. am Ende der Rezitation, oder ohne Live-Modus).
 */
export function uncuedMistakes(state: LiveFeedbackState, result: AlignmentResult): LiveMistake[] {
  const out: LiveMistake[] = [];
  for (const w of result.words) {
    if (!isError(w)) continue;
    const key = liveKey(w.verse, w.wordIndex);
    if (!state.cued.has(key)) out.push({ key, verse: w.verse, wordIndex: w.wordIndex, kind: w.status });
  }
  return out;
}

/** Nach dem Stopp: fehlerfreie Verse im Endergebnis, die noch keinen Klang hatten. */
export function uncompletedCleanVerses(state: LiveFeedbackState, result: AlignmentResult): number[] {
  const byVerse = new Map<number, boolean>();
  for (const w of result.words) {
    if (w.status === 'pending') continue;
    byVerse.set(w.verse, (byVerse.get(w.verse) ?? true) && w.status === 'correct');
  }
  // Ein Vers zählt nur, wenn er ganz rezitiert wurde (kein Wort mehr offen).
  for (const w of result.words) if (w.status === 'pending') byVerse.delete(w.verse);
  const out: number[] = [];
  for (const [verse, ok] of byVerse) if (ok && !state.completed.has(verse)) out.push(verse);
  return out.sort((a, b) => a - b);
}

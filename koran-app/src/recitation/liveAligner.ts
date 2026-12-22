/**
 * Abgleich während der Aufnahme: vergleicht den bisher gehörten Ton nach jedem Schritt mit dem Soll-Text
 * (ohne zweiten Blick, das macht erst die Auswertung nach dem Stopp).
 *
 * Der Aufwand wächst mit Ton × Text. Damit er bei langen Aufnahmen gleich bleibt, wird nicht jedes Mal von
 * vorn gerechnet: Wörter, nach denen schon mehr Wörter kamen, als man zum Neuansetzen zurückgeht, stehen
 * fest. Der nächste Schritt beginnt direkt dahinter.
 */
import { getRefWords } from '@/quran';
import type { AlignmentResult, RefWord, WordResult } from '@/types';

import { alignAcousticPaced, concatFrames, MAX_REPEAT_WORDS, type AcousticFrames, type AcousticResult } from './acoustic/alignAcoustic';
import { CLASS_COUNT, CTC_VOCAB_SIZE, wordClasses } from './acoustic/vocab';
import { countWords } from './countWords';
import { DEFAULT_LIVE_FEEDBACK } from './liveFeedback';
import { softenMuqattaat } from './muqattaat';

/**
 * Obergrenze für Rahmen × Buchstaben je Schritt. Wird nur erreicht, wenn der Ton lange zu nichts passt
 * (falsche Sure) und deshalb kein Wort feststeht.
 */
const MAX_WORK = 1_500_000;

/** So viele Wörter kann ein Schnitt höchstens unkenntlich machen. */
const MAX_CUT_WORDS = 2;
/** Spielraum um den Schnitt: 0,4 s in Rahmen zu 40 ms. */
const CUT_REACH = 10;

/** Der Ton ab Rahmen `from`. */
function framesFrom(audio: AcousticFrames, from: number): AcousticFrames {
  return {
    scores: audio.scores.subarray(from * CLASS_COUNT),
    onsets: audio.onsets.subarray(from),
    logProbs: audio.logProbs?.subarray(from * CTC_VOCAB_SIZE),
    frames: audio.frames - from,
  };
}

export class LiveAligner {
  private readonly reference: readonly RefWord[];
  private readonly letterCounts: readonly number[];
  /** Wörter, die sich nicht mehr ändern; `reference[settled.length]` ist das erste offene. */
  private settled: WordResult[] = [];
  /** Festgeschriebener Ton ab dem ersten offenen Wort. */
  private committed: AcousticFrames = concatFrames([]);
  /** Rahmen in `committed`, an denen mitten im Redefluss geschnitten wurde. */
  private cuts: number[] = [];

  constructor(surah: number, startVerse: number) {
    this.reference = getRefWords(surah, startVerse, Infinity);
    this.letterCounts = this.reference.map((w) => wordClasses(w.display).length);
  }

  /** Ton anhängen, der sich nicht mehr ändert. `cut` = danach geht es ohne Pause weiter. */
  commit(audio: AcousticFrames, cut: boolean): void {
    this.committed = concatFrames([this.committed, audio]);
    if (cut) this.cuts.push(this.committed.frames);
  }

  /** Ergebnis für alles bisher Gehörte; `tail` = noch offener Ton am Ende, zählt nur für diesen Schritt. */
  async align(tail: AcousticFrames | null): Promise<AlignmentResult> {
    const audio = tail ? concatFrames([this.committed, tail]) : this.committed;
    const first = this.settled.length;
    const { end, letters } = this.window(first, audio);
    if (audio.frames * letters > MAX_WORK) throw new Error('Ton passt zu keiner Stelle ab dem Startvers');
    const result = await alignAcousticPaced(this.reference.slice(first, end), audio);
    const fresh = this.forgiveCuts(result, softenMuqattaat(result.words));
    const words = [...this.settled, ...this.holdEarly(result, fresh)];
    this.settle(result, words);
    return { words, extraWords: [], ...countWords(words) };
  }

  /** So viel Text könnte im Ton stecken (wie `pickVerseWindowByLetters`, aber ab einem beliebigen Wort). */
  private window(first: number, audio: AcousticFrames): { end: number; letters: number } {
    let heard = 0;
    for (const onset of audio.onsets) heard += onset;
    let end = first;
    let letters = 0;
    while (end < this.reference.length && letters < heard * 1.5 + 100) letters += this.letterCounts[end++];
    return { end, letters };
  }

  /**
   * An einer Schnittstelle hört das Modell nur halbe Wörter: Ein, zwei rote Wörter dort sind kein Fehler. Auch das
   * Wort davor oder danach kann aus so einem Rest geraten sein, deshalb zählt der Schnitt bis zu dessen anderem Ende.
   */
  private forgiveCuts({ spans }: AcousticResult, words: WordResult[]): WordResult[] {
    const isRed = (i: number): boolean => words[i]?.status === 'wrong' || words[i]?.status === 'missing';
    for (let start = 0; start < words.length; start++) {
      if (!isRed(start)) continue;
      let stop = start;
      while (isRed(stop + 1)) stop++;
      const from = spans.slice(0, start).findLast((s) => s !== null)?.from ?? 0;
      const to = spans.slice(stop + 1).find((s) => s !== null && s.to > from)?.to ?? Infinity;
      if (stop - start < MAX_CUT_WORDS && this.cuts.some((c) => c >= from - CUT_REACH && c <= to + CUT_REACH)) {
        for (let i = start; i <= stop; i++) words[i] = { ...words[i], status: 'unsure' };
      }
      start = stop;
    }
    return words;
  }

  /**
   * Rot wird ein Wort live erst, wenn im TON danach schon richtige Wörter kamen. `liveFeedback` zählt sie im Text;
   * wer eine Stelle wiederholt, hat die Wörter dahinter aber schon aus dem ersten Durchgang grün.
   */
  private holdEarly({ spans }: AcousticResult, words: WordResult[]): WordResult[] {
    return words.map((w, i) => {
      if (w.status !== 'wrong' && w.status !== 'missing') return w;
      const end = (spans[i] ?? spans.slice(0, i).findLast((s) => s !== null))?.to ?? 0;
      const after = words.filter((x, k) => x.status === 'correct' && (spans[k]?.from ?? -1) >= end).length;
      return after >= DEFAULT_LIVE_FEEDBACK.confirmAfter ? w : { ...w, status: 'pending' };
    });
  }

  private settle(result: AcousticResult, words: readonly WordResult[]): void {
    const { spans } = result;
    let after = 0; // Wörter, die danach schon dran waren
    let nextFrom = this.committed.frames; // Anfang des frühesten Wortes danach
    for (let i = spans.length - 1; i >= 0; i--) {
      const span = spans[i];
      if (span && after >= MAX_REPEAT_WORDS && result.words[i].status === 'correct' && span.to <= nextFrom) {
        this.settled = words.slice(0, this.settled.length + i + 1);
        this.committed = framesFrom(this.committed, span.to);
        this.cuts = this.cuts.map((c) => c - span.to).filter((c) => c >= -CUT_REACH);
        return;
      }
      if (span) nextFrom = Math.min(nextFrom, span.from);
      if (result.words[i].status !== 'pending') after++;
    }
  }
}

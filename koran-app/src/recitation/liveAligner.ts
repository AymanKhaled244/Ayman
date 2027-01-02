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

import { alignAcousticPaced, concatFrames, MAX_REPEAT_WORDS, silenceAround, type AcousticFrames, type AcousticResult } from './acoustic/alignAcoustic';
import { SAMPLES_PER_FRAME } from './acoustic/recheck';
import { GAP_LEAD_FRAMES, MIN_GAP_LETTERS } from './acoustic/repair';
import { CLASS_COUNT, CTC_VOCAB_SIZE, wordClasses } from './acoustic/vocab';
import { countWords } from './countWords';
import { DEFAULT_LIVE_FEEDBACK } from './liveFeedback';
import { softenMuqattaat } from './muqattaat';
import { countTries } from './tries';

/**
 * Obergrenze für Rahmen × Buchstaben je Schritt. Wird erreicht, wenn lange kein Wort feststeht: Jemand hängt an einer Stelle und setzt
 * immer wieder neu an, oder er sagt etwas ganz anderes. Dann wird der ältere Ton vorzeitig abgeschlossen (`letGo`).
 */
const MAX_WORK = 1_000_000;
/** So viele gesagte Wörter danach genügen dafür. */
const LET_GO_AFTER = 4;
/** Passt gar nichts, bleiben die letzten 12 s: Vielleicht findet er mit ihnen wieder hinein. */
const LOST_KEEP_FRAMES = 300;
/**
 * So viele Buchstaben nach dem letzten richtigen Wort passen zu nichts: Vielleicht wurde ein langer Vers übersprungen, dann wird weiter
 * hinten gesucht. Immer so weit zu suchen wäre auf dem Handy zu langsam.
 */
const ADRIFT_LETTERS = 12;
const SKIP_LETTERS = 900;

/** So viele Wörter kann ein Schnitt höchstens unkenntlich machen. */
const MAX_CUT_WORDS = 2;
/** Spielraum um den Schnitt: 0,4 s in Rahmen zu 40 ms. */
const CUT_REACH = 10;

/** Folgt das nächste Wort so schnell (0,4 s), kann dazwischen kein überhörtes stecken: Es wurde sicher ausgelassen. */
const SURE_GAP_FRAMES = 10;
/** Längere Lücken (10 s) hört es live nicht nochmal an, das dauert auf dem Handy zu lange. */
const MAX_GAP_FRAMES = 250;

/** Was das Modell gehört hat, und der Ton dazu (ohne Stille, `SAMPLES_PER_FRAME` je Rahmen) zum Nachhören. */
export interface LiveFrames extends AcousticFrames {
  pcm?: Int16Array;
}

/** Aneinandergehängt; der Ton wird auf ganze Rahmen gebracht, damit beides zusammenpasst. */
function concatLive(parts: readonly LiveFrames[]): LiveFrames {
  const audio = concatFrames(parts);
  const pcm = new Int16Array(audio.frames * SAMPLES_PER_FRAME);
  let at = 0;
  for (const p of parts) {
    if (p.pcm) pcm.set(p.pcm.subarray(0, p.frames * SAMPLES_PER_FRAME), at);
    at += p.frames * SAMPLES_PER_FRAME;
  }
  return { ...audio, pcm };
}

/** Der Ton ab Rahmen `from`. */
function framesFrom(audio: LiveFrames, from: number): LiveFrames {
  return {
    pcm: audio.pcm?.subarray(from * SAMPLES_PER_FRAME),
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
  private committed: LiveFrames = concatLive([]);
  /** Rahmen in `committed`, an denen mitten im Redefluss geschnitten wurde. */
  private cuts: number[] = [];
  /** Fehlende Wörter, deren Stelle schon nochmal angehört wurde: `true` = dort war doch etwas zu hören. */
  private readonly checked = new Map<number, boolean>();
  /** Vergebliche Anläufe und schon einmal richtige Wörter aus dem Ton, der nicht mehr da ist (Index in `reference`) */
  private readonly failed = new Map<number, number>();
  private readonly slips = new Set<number>();
  private readonly done = new Set<number>();
  /** Das zuletzt Gesagte passte zu nichts */
  private adrift = false;
  /** Letzter Abgleich, solange `committed` seitdem vorne nicht gekürzt wurde */
  private last: { result: AcousticResult; words: WordResult[] } | null = null;

  /** `hear` hört ein Stück Ton nochmal an. Ohne `hear` gilt ein fehlendes Wort sofort als ausgelassen. */
  constructor(
    surah: number,
    startVerse: number,
    private readonly hear?: (samples: Int16Array) => Promise<AcousticFrames>,
  ) {
    this.reference = getRefWords(surah, startVerse, Infinity);
    this.letterCounts = this.reference.map((w) => wordClasses(w.display).length);
  }

  /** Ton anhängen, der sich nicht mehr ändert. `cut` = danach geht es ohne Pause weiter. */
  commit(audio: LiveFrames, cut: boolean): void {
    this.committed = concatLive([this.committed, audio]);
    if (cut) this.cuts.push(this.committed.frames);
  }

  /** Ergebnis für alles bisher Gehörte; `tail` = noch offener Ton am Ende, zählt nur für diesen Schritt. */
  async align(tail: LiveFrames | null): Promise<AlignmentResult> {
    const whole = (): LiveFrames => (tail ? concatLive([this.committed, tail]) : this.committed);
    let audio = whole();
    if (audio.frames * this.window(this.settled.length, audio).letters > MAX_WORK) {
      this.letGo();
      audio = whole();
    }
    const first = this.settled.length;
    const { end } = this.window(first, audio);
    const result = await alignAcousticPaced(this.reference.slice(first, end), audio);
    const fresh = this.forgiveCuts(result, softenMuqattaat(result.words));
    const open = await this.confirmMissing(result, this.holdEarly(result, fresh), audio);
    const { failed, slips, here } = this.tries(result);
    for (const [i, n] of failed) if (open[i]) open[i] = { ...open[i], tries: n };
    for (const i of slips) if (open[i]?.status === 'correct') open[i] = { ...open[i], slip: true };
    const words = [...this.settled, ...open];
    this.last = { result, words };
    const until = result.spans.reduce((to, s, i) => (s && result.words[i].status === 'correct' ? Math.max(to, s.to) : to), 0);
    this.adrift = audio.onsets.subarray(until).reduce((a, b) => a + b, 0) >= ADRIFT_LETTERS;
    this.settle(result, words, MAX_REPEAT_WORDS);
    return { words, extraWords: [], ...countWords(words), here: here && { ...here, word: here.word + first } };
  }

  /** So viel Text könnte im Ton stecken (wie `pickVerseWindowByLetters`, aber ab einem beliebigen Wort). */
  private window(first: number, audio: AcousticFrames): { end: number; letters: number } {
    let heard = 0;
    for (const onset of audio.onsets) heard += onset;
    let end = first;
    let letters = 0;
    while (end < this.reference.length && letters < heard * 1.5 + 100) letters += this.letterCounts[end++];
    if (!this.adrift) return { end, letters };
    // Dazu der angefangene Vers bis zum Ende und zwei weitere.
    const most = letters + SKIP_LETTERS;
    for (let more = 0; end < this.reference.length && letters < most; ) {
      if (end > 0 && this.reference[end].verse !== this.reference[end - 1].verse && ++more > 2) break;
      letters += this.letterCounts[end++];
    }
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

  /**
   * Manchmal überhört das Modell ein paar Wörter. Bevor „ausgelassen“ gemeldet wird, hört es die Stelle deshalb
   * nochmal für sich an. Steht dort doch etwas, bleiben die Wörter offen; das klärt die Auswertung nach dem Stopp.
   */
  private async confirmMissing({ spans }: AcousticResult, words: WordResult[], audio: LiveFrames): Promise<WordResult[]> {
    if (!this.hear || !audio.pcm) return words;
    const offset = this.settled.length;
    for (let first = 0; first < words.length; first++) {
      if (words[first].status !== 'missing') continue;
      let last = first;
      while (words[last + 1]?.status === 'missing') last++;
      const keys = Array.from({ length: last - first + 1 }, (_, k) => offset + first + k);
      if (keys.some((k) => !this.checked.has(k))) {
        const overheard = await this.overheard(spans[first - 1]?.to ?? 0, spans[last + 1]?.from ?? audio.frames, audio, audio.pcm);
        for (const k of keys) this.checked.set(k, overheard);
      }
      for (let i = first; i <= last; i++) if (this.checked.get(offset + i)) words[i] = { ...words[i], status: 'pending' };
      first = last;
    }
    return words;
  }

  /** Ist zwischen diesen Rahmen beim zweiten Hören deutlich mehr zu hören als beim ersten? */
  private async overheard(before: number, after: number, audio: AcousticFrames, pcm: Int16Array): Promise<boolean> {
    const { from } = silenceAround(audio.onsets, Math.min(before, after));
    const { to } = silenceAround(audio.onsets, Math.max(before, after));
    if (!this.hear || to - from < SURE_GAP_FRAMES || to - from > MAX_GAP_FRAMES) return false;
    const count = (onsets: Uint8Array): number => onsets.reduce((a, b) => a + b, 0);
    const enough = count(audio.onsets.subarray(from, to)) + MIN_GAP_LETTERS;
    // Mit etwas Ton davor versteht das Modell meist mehr, manchmal überhört es die Stelle aber genau deshalb.
    for (const start of [Math.max(0, from - GAP_LEAD_FRAMES), from]) {
      const again = await this.hear(pcm.slice(start * SAMPLES_PER_FRAME, to * SAMPLES_PER_FRAME));
      if (count(again.onsets.subarray(from - start)) >= enough) return true;
    }
    return false;
  }

  /** Vergebliche Anläufe je offenem Wort, samt denen aus schon abgeschlossenem Ton. Index wie in `result.words`. */
  private tries({ path }: AcousticResult): { failed: Map<number, number>; slips: Set<number>; here: { word: number; wrong: boolean } | null } {
    const first = this.settled.length;
    const open = this.reference.slice(first);
    const { failed, slips, here } = countTries(path, open, [...this.done].map((i) => i - first));
    for (const [i, n] of this.failed) if (i >= first) failed.set(i - first, (failed.get(i - first) ?? 0) + n);
    return { failed, slips: new Set([...slips.keys(), ...[...this.slips].map((i) => i - first).filter((i) => i >= 0)]), here };
  }

  /** Schließt alles bis zum letzten Wort ab, nach dem schon `needed` weitere dran waren. */
  private settle(result: AcousticResult, words: readonly WordResult[], needed: number): boolean {
    const { spans } = result;
    let after = 0; // Wörter, die danach schon dran waren
    let nextFrom = this.committed.frames; // Anfang des frühesten Wortes danach
    for (let i = spans.length - 1; i >= 0; i--) {
      const span = spans[i];
      if (span && after >= needed && result.words[i].status === 'correct' && span.to <= nextFrom) {
        this.closeUntil(span.to, result);
        this.settled = words.slice(0, this.settled.length + i + 1);
        return true;
      }
      if (span) nextFrom = Math.min(nextFrom, span.from);
      if (result.words[i].status !== 'pending') after++;
    }
    return false;
  }

  /** Kürzt den Ton vorne und merkt sich, was er über die Anläufe verrät. Vor dem Ändern von `settled` aufrufen. */
  private closeUntil(frame: number, result: AcousticResult | null): void {
    const first = this.settled.length;
    if (result) {
      const before = result.path.filter((s) => s.span !== null && s.span.to <= frame);
      const { failed, slips, done } = countTries(before, this.reference.slice(first), [...this.done].map((i) => i - first));
      for (const [i, n] of failed) this.failed.set(first + i, (this.failed.get(first + i) ?? 0) + n);
      for (const i of slips.keys()) this.slips.add(first + i);
      for (const i of done) this.done.add(first + i);
    }
    this.committed = framesFrom(this.committed, frame);
    this.cuts = this.cuts.map((c) => c - frame).filter((c) => c >= -CUT_REACH);
    this.last = null;
  }

  /** Zu viel offener Ton: mit weniger Gewissheit abschließen als sonst, damit es weitergeht. */
  private letGo(): void {
    if (this.last && this.settle(this.last.result, this.last.words, LET_GO_AFTER)) return;
    if (this.committed.frames > LOST_KEEP_FRAMES) this.closeUntil(this.committed.frames - LOST_KEEP_FRAMES, this.last?.result ?? null);
  }
}

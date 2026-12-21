/**
 * Removes typical Whisper artefacts from a raw transcript before alignment.
 *
 *  - bracketed / parenthesized segments: "[موسيقى]", "(تصفيق)", "[BLANK_AUDIO]",
 *    "<|endoftext|>", "{…}"
 *  - Latin text, digits, punctuation and symbols (♪, *, …)
 *  - known Arabic hallucination phrases of Whisper ("شكرا للمشاهدة",
 *    "اشتركوا في القناة", "ترجمة نانسي قنقر", "موسيقى", …)
 *  - loops: a phrase repeated ≥ LOOP_MIN_REPEATS times in a row is kept once
 *    (a cut-off partial repetition right after the loop is dropped too)
 *  - non-Quranic formulas around a recitation: "أعوذ بالله من الشيطان الرجيم"
 *    at the very start, "صدق الله العظيم" at the very end
 *
 * Returns the remaining words (original spelling, diacritics kept) separated
 * by single spaces, or "" if nothing Arabic remains.
 *
 * Phrase matching is done on normalized words (see normalize.ts), so it is
 * insensitive to tashkeel, hamza forms, ة/ه, ى/ي and punctuation.
 */
import { tokenizeDetailed, tokenize, type Token } from './normalize';

/**
 * Phrases removed wherever they occur. None of them occurs in the Quran.
 * Order does not matter (longest match wins).
 */
export const HALLUCINATION_PHRASES: readonly string[] = [
  'شكرا للمشاهدة',
  'شكرا لكم على المشاهدة',
  'شكرا على المشاهدة',
  'شكرا لمشاهدتكم',
  'شكرا لكم على المتابعة',
  'شكرا على المتابعة',
  'شكرا للاستماع',
  'شكرا لكم على الاستماع',
  'شكرا لكم',
  'شكرا جزيلا',
  'اشتركوا في القناة',
  'اشترك في القناة',
  'اشتركوا في قناتنا',
  'لا تنسوا الاشتراك في القناة',
  'لا تنسى الاشتراك في القناة',
  'لا تنسوا الاشتراك',
  'ترجمة نانسي قنقر',
  'نانسي قنقر',
  'موسيقى',
  'تصفيق',
];

/**
 * Phrases removed only when they make up the end of the transcript
 * (Whisper's typical "thanks" on trailing silence). "شكرا" alone is not
 * removed elsewhere because "شُكْرًا" occurs in the Quran (34:13).
 */
export const TRAILING_HALLUCINATIONS: readonly string[] = ['شكرا'];

/** Formulas commonly spoken before a recitation; removed only at the start. */
export const LEADING_FORMULAS: readonly string[] = ['أعوذ بالله من الشيطان الرجيم'];

/** Formulas commonly spoken after a recitation; removed only at the end. */
export const TRAILING_FORMULAS: readonly string[] = ['صدق الله العظيم'];

/** A phrase repeated at least this many times consecutively is a loop. */
export const LOOP_MIN_REPEATS = 3;

/** Longest phrase (in words) considered for loop detection. */
export const LOOP_MAX_PHRASE_WORDS = 60;

const BRACKETED = /\[[^\]]*\]|\([^)]*\)|\{[^}]*\}|<[^>]*>|【[^】]*】/g;
const LATIN = /[A-Za-z\u00C0-\u024F]+/g;

const normalizedPhrases = (list: readonly string[]): string[][] =>
  list.map((p) => tokenize(p)).filter((p) => p.length > 0).sort((a, b) => b.length - a.length);

const PHRASES = normalizedPhrases(HALLUCINATION_PHRASES);
const TRAILING_ONLY = normalizedPhrases([...TRAILING_FORMULAS, ...TRAILING_HALLUCINATIONS]);
const LEADING_ONLY = normalizedPhrases(LEADING_FORMULAS);

function matchesAt(tokens: Token[], start: number, phrase: string[]): boolean {
  if (start < 0 || start + phrase.length > tokens.length) return false;
  for (let k = 0; k < phrase.length; k++) {
    if (tokens[start + k].norm !== phrase[k]) return false;
  }
  return true;
}

function removePhrases(tokens: Token[]): Token[] {
  const out: Token[] = [];
  let i = 0;
  outer: while (i < tokens.length) {
    for (const phrase of PHRASES) {
      if (matchesAt(tokens, i, phrase)) {
        i += phrase.length;
        continue outer;
      }
    }
    out.push(tokens[i]);
    i++;
  }
  return out;
}

function sameRun(tokens: Token[], a: number, b: number, len: number): boolean {
  for (let k = 0; k < len; k++) {
    if (tokens[a + k].norm !== tokens[b + k].norm) return false;
  }
  return true;
}

/**
 * Collapses consecutive repetitions (≥ LOOP_MIN_REPEATS) of a phrase to a
 * single occurrence. At each position the loop covering the most words wins.
 */
function collapseLoops(tokens: Token[]): Token[] {
  const n = tokens.length;
  const out: Token[] = [];
  let i = 0;
  while (i < n) {
    let bestLen = 0;
    let bestCovered = 0;
    const maxLen = Math.min(LOOP_MAX_PHRASE_WORDS, Math.floor((n - i) / LOOP_MIN_REPEATS));
    for (let len = 1; len <= maxLen; len++) {
      let reps = 1;
      while (i + (reps + 1) * len <= n && sameRun(tokens, i, i + reps * len, len)) reps++;
      if (reps < LOOP_MIN_REPEATS) continue;
      // A cut-off partial repetition right after the loop belongs to it.
      let covered = reps * len;
      let partial = 0;
      while (partial < len - 1 && i + covered + partial < n && tokens[i + covered + partial].norm === tokens[i + partial].norm) {
        partial++;
      }
      covered += partial;
      if (covered > bestCovered) {
        bestCovered = covered;
        bestLen = len;
      }
    }
    if (bestLen > 0) {
      for (let k = 0; k < bestLen; k++) out.push(tokens[i + k]);
      i += bestCovered;
    } else {
      out.push(tokens[i]);
      i++;
    }
  }
  return out;
}

function stripEdges(tokens: Token[]): Token[] {
  let start = 0;
  let end = tokens.length;
  let changed = true;
  while (changed && start < end) {
    changed = false;
    for (const phrase of LEADING_ONLY) {
      if (start + phrase.length <= end && matchesAt(tokens, start, phrase)) {
        start += phrase.length;
        changed = true;
      }
    }
    for (const phrase of TRAILING_ONLY) {
      if (end - phrase.length >= start && matchesAt(tokens, end - phrase.length, phrase)) {
        end -= phrase.length;
        changed = true;
      }
    }
  }
  return tokens.slice(start, end);
}

/** Cleans a raw Whisper transcript (see module comment). */
export function cleanTranscript(raw: string): string {
  if (!raw) return '';
  const text = raw.replace(BRACKETED, ' ').replace(LATIN, ' ');
  let tokens = tokenizeDetailed(text);
  tokens = removePhrases(tokens);
  tokens = collapseLoops(tokens);
  // Removing a loop can expose a phrase or an edge formula (and vice versa).
  tokens = removePhrases(tokens);
  tokens = stripEdges(tokens);
  return tokens.map((t) => t.raw).join(' ');
}

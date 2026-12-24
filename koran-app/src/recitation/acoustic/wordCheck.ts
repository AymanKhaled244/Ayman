/**
 * Genaue Prüfung eines Wortes, das `alignAcoustic` schon gefunden hat: Stimmt jeder Konsonant,
 * steht davor oder danach ein Buchstabe zu viel (بِـ, ـهُمْ), ist ein Kurzvokal im Wort anders?
 * Hier wird nur gesammelt und gemessen; ob daraus ein Fehler wird, entscheidet `recheck.ts`.
 *
 * Kein Fehler, weil gleich gesprochen oder nur anders geschrieben: Alif-Formen, Hamza-Träger, ة/ه, ى/ي,
 * stille Buchstaben, Angleichung von ن (Idgham, Iqlab), alles nach dem letzten Buchstaben (Waqf).
 */
import type { FrameSpan } from './alignAcoustic';
import { CLASS_OF_OUTPUT, CTC_BLANK, CTC_CHARS, CTC_VOCAB_SIZE, FREE_CLASS, wordClasses } from './vocab';

export type ShortVowel = 'a' | 'i' | 'u';

export interface ExpectedLetter {
  cls: number;
  vowel: ShortVowel | null;
  /** still, Dehnung oder angeglichen: darf in der Mitschrift fehlen oder anders heißen */
  soft: boolean;
  tanwin: boolean;
}

export interface WordIssue {
  /** other = anderer Buchstabe, extra = Buchstabe zu viel, missing = Buchstabe fehlt, vowel = anderer Kurzvokal */
  kind: 'other' | 'extra' | 'missing' | 'vowel';
  /** Buchstabe im Soll-Wort, an dem es abweicht (bei 'extra': davor) */
  at: number;
  /** Wie sicher das Modell das Gehörte ist (0..1); bei 'missing' immer 1 */
  heard: number;
  /** Wie wahrscheinlich dort trotzdem das Erwartete ist (0..1) */
  expected: number;
  /** gehörter Kurzvokal (nur 'vowel') */
  vowel?: ShortVowel;
  /** gehörter Buchstabe (nur 'other' und 'extra') */
  letter?: number;
}

export interface WordCheck {
  issues: WordIssue[];
  /** Was das Modell an der Stelle mitgeschrieben hat */
  text: string;
}

export const VOWEL_MARK: Record<ShortVowel, string> = { a: '\u064e', i: '\u0650', u: '\u064f' };
const VOWELS = ['a', 'i', 'u'] as const;
const VOWEL_OUTPUT: Record<ShortVowel, number> = {
  a: CTC_CHARS.indexOf(VOWEL_MARK.a),
  i: CTC_CHARS.indexOf(VOWEL_MARK.i),
  u: CTC_CHARS.indexOf(VOWEL_MARK.u),
};
/** Ausgabe des Modells für die Wortgrenze. */
export const SPACE = 0;

const classOf = (letter: string): number => wordClasses(letter)[0];
const ALIF = classOf('\u0627');
const WAW = classOf('\u0648');
const YA = classOf('\u064a');
const LAM = classOf('\u0644');
const NUN = classOf('\u0646');
const MIM = classOf('\u0645');
const BA = classOf('\u0628');
const HAMZA = classOf('\u0621');
const HAMZAS: ReadonlySet<number> = new Set([HAMZA, classOf('\u0624'), classOf('\u0626'), ALIF]);
/** ن am Wortende gleicht sich an diese Anfangsbuchstaben an (يرملون). */
const NUN_ASSIMILATES: ReadonlySet<number> = new Set([YA, classOf('\u0631'), MIM, LAM, WAW, NUN]);

const SHADDA = '\u0651';
/** Vokal, Tanwin, Schadda oder Sukun: der Buchstabe wird gesprochen. */
const SPOKEN_MARK = /[\u064b-\u0652]/;
const TANWIN = /[\u064b-\u064d]/;
const SILENT = /[\u06df\u06e0]/;
const DAGGER_ALIF = '\u0670';

/** Zerlegt ein Uthmani-Wort in Buchstaben mit Vokal. Der Text selbst wird nie verändert. */
export function parseWord(word: string): ExpectedLetter[] {
  const raw: { cls: number; marks: string }[] = [];
  for (const ch of word) {
    const cls = classOf(ch);
    if (cls !== undefined) raw.push({ cls, marks: '' });
    else if (raw.length > 0) raw[raw.length - 1].marks += ch;
  }
  return raw.map(({ cls, marks }, i) => {
    const bare = !SPOKEN_MARK.test(marks);
    const next = raw[i + 1];
    return {
      cls,
      vowel: VOWELS.find((v) => marks.includes(VOWEL_MARK[v])) ?? null,
      tanwin: TANWIN.test(marks),
      soft:
        HAMZAS.has(cls) ||
        SILENT.test(marks) ||
        ((cls === WAW || cls === YA) && (bare || marks.includes(DAGGER_ALIF))) ||
        (bare && next !== undefined && next.marks.includes(SHADDA)),
    };
  });
}

interface Token {
  output: number;
  cls: number;
  p: number;
  from: number;
  to: number;
}

/** Freie Mitschrift: je Rahmen das wahrscheinlichste Zeichen, Wiederholungen zusammengefasst. */
export function transcribe(logProbs: Float32Array, from: number, to: number): Token[] {
  const tokens: Token[] = [];
  let previous = CTC_BLANK;
  for (let t = from; t < to; t++) {
    const row = t * CTC_VOCAB_SIZE;
    let best = 0;
    for (let v = 1; v < CTC_VOCAB_SIZE; v++) if (logProbs[row + v] > logProbs[row + best]) best = v;
    if (best !== CTC_BLANK) {
      const p = Math.exp(logProbs[row + best]);
      const last = tokens[tokens.length - 1];
      if (best === previous) {
        last.p = Math.max(last.p, p);
        last.to = t + 1;
      } else tokens.push({ output: best, cls: CLASS_OF_OUTPUT[best], p, from: t, to: t + 1 });
    }
    previous = best;
  }
  return tokens;
}

/** Höchste Wahrscheinlichkeit einer Lautklasse in [from, to). */
function peakOfClass(logProbs: Float32Array, from: number, to: number, cls: number): number {
  let peak = 0;
  for (let t = from; t < to; t++) {
    let sum = 0;
    for (let v = 0; v < CTC_VOCAB_SIZE; v++) if (CLASS_OF_OUTPUT[v] === cls) sum += Math.exp(logProbs[t * CTC_VOCAB_SIZE + v]);
    peak = Math.max(peak, sum);
  }
  return peak;
}

function peakOfOutput(logProbs: Float32Array, from: number, to: number, output: number): number {
  let peak = 0;
  for (let t = from; t < to; t++) peak = Math.max(peak, Math.exp(logProbs[t * CTC_VOCAB_SIZE + output]));
  return peak;
}

/** So weit (je 40 ms) wird vor und nach dem Wort nach angehängten Buchstaben gesucht. */
const REACH = 25;
const SOFT_COST = 0.2;

interface Pairing {
  /** je Soll-Buchstabe der gehörte, -1 = keiner */
  pair: number[];
  extra: { heard: number; at: number }[];
}

/** Buchstabe für Buchstabe zuordnen (Editierabstand; weiche Buchstaben dürfen fast kostenlos fehlen). */
function pairLetters(expected: readonly ExpectedLetter[], heard: readonly Token[]): Pairing {
  const n = expected.length;
  const m = heard.length;
  const skip = (i: number): number => (expected[i].soft ? SOFT_COST : 1);
  const add = (j: number): number => (heard[j].cls === ALIF ? SOFT_COST : 1);
  const swap = (i: number, j: number): number => {
    if (expected[i].cls === heard[j].cls) return 0;
    return HAMZAS.has(expected[i].cls) && HAMZAS.has(heard[j].cls) ? SOFT_COST / 2 : 1.2;
  };
  const cost = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity));
  const from = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  cost[0][0] = 0;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const options = [
        i > 0 && j > 0 ? cost[i - 1][j - 1] + swap(i - 1, j - 1) : Infinity,
        i > 0 ? cost[i - 1][j] + skip(i - 1) : Infinity,
        j > 0 ? cost[i][j - 1] + add(j - 1) : Infinity,
      ];
      options.forEach((value, k) => {
        if (value < cost[i][j]) {
          cost[i][j] = value;
          from[i][j] = k + 1;
        }
      });
    }
  }
  const pair = new Array<number>(n).fill(-1);
  const extra: Pairing['extra'] = [];
  for (let i = n, j = m; i > 0 || j > 0; ) {
    const step = from[i][j];
    if (step === 1) pair[--i] = --j;
    else if (step === 2) i--;
    else extra.push({ heard: --j, at: i });
  }
  return { pair, extra };
}

/**
 * Alle Abweichungen eines Wortes. `before` = Ende des vorigen, `after` = Anfang des nächsten Wortes:
 * Dazwischen zählt nur, was ohne Leerzeichen am Wort hängt.
 */
export function checkWord(
  logProbs: Float32Array,
  word: string,
  span: FrameSpan,
  before: number,
  after: number,
  nextWord: string | null,
): WordCheck {
  const expected = parseWord(word);
  const n = expected.length;
  const from = Math.max(before, span.from - REACH);
  const to = Math.min(after, span.to + REACH);
  const near = transcribe(logProbs, from, to);
  const inFront = near.filter((t) => t.from < span.from);
  const inside = near.filter((t) => t.from >= span.from && t.from < span.to);
  const behind = near.filter((t) => t.from >= span.to);
  // Ohne erkanntes Leerzeichen ist unklar, wozu die Buchstaben gehören: dann nicht mitzählen.
  // Anfang und Ende des Tons sind auch Wortgrenzen.
  const atEnd = to * CTC_VOCAB_SIZE >= logProbs.length;
  const gapBefore = inFront.findLastIndex((t) => t.output === SPACE);
  const gapAfter = behind.findIndex((t) => t.output === SPACE);
  const tokens = [
    ...(gapBefore >= 0 || from === 0 ? inFront.slice(gapBefore + 1) : []),
    ...inside,
    ...(gapAfter >= 0 ? behind.slice(0, gapAfter) : atEnd ? behind : []),
  ];
  const text = tokens.map((t) => CTC_CHARS[t.output]).join('').trim();
  const heard = tokens.filter((t) => t.cls !== FREE_CLASS);
  const { pair, extra } = pairLetters(expected, heard);
  const issues: WordIssue[] = [];

  /** Ton zwischen den gehörten Nachbarn des Soll-Buchstabens. */
  const place = (i: number): [number, number] => {
    let left = i - 1;
    while (left >= 0 && pair[left] < 0) left--;
    let right = i + 1;
    while (right < n && pair[right] < 0) right++;
    return [
      left >= 0 ? heard[pair[left]].to : Math.min(span.from, tokens[0]?.from ?? span.from),
      right < n ? heard[pair[right]].from : Math.max(span.to, tokens[tokens.length - 1]?.to ?? span.to),
    ];
  };
  const nextClass = nextWord === null ? FREE_CLASS : (wordClasses(nextWord)[0] ?? FREE_CLASS);

  expected.forEach((letter, i) => {
    const got = pair[i] < 0 ? null : heard[pair[i]];
    if (letter.soft || got?.cls === letter.cls || got?.cls === ALIF) return;
    if (letter.cls === NUN) {
      if (i === n - 1 && NUN_ASSIMILATES.has(nextClass)) return;
      if (got?.cls === MIM && (i === n - 1 ? nextClass : expected[i + 1].cls) === BA) return;
    }
    issues.push({
      kind: got ? 'other' : 'missing',
      at: i,
      heard: got ? got.p : 1,
      expected: peakOfClass(logProbs, ...place(i), letter.cls),
      letter: got?.cls,
    });
  });

  for (const { heard: j, at } of extra) {
    const { cls, p } = heard[j];
    if (cls === ALIF || cls === HAMZA) continue;
    if ((cls === WAW || cls === YA) && at > 0) continue; // langer Vokal, Sache der Dehnung
    if (expected[at - 1]?.cls === cls || expected[at]?.cls === cls) continue; // doppelt gehört
    if (at === n && (cls === NUN || cls === MIM) && (expected[n - 1]?.tanwin || expected[n - 2]?.tanwin)) continue;
    issues.push({ kind: 'extra', at, heard: p, expected: 0, letter: cls });
  }

  // Kurzvokale nur zwischen zwei gehörten Buchstaben; der Endvokal entfällt beim Anhalten (Waqf).
  for (let i = 0; i < n - 1; i++) {
    const own = expected[i].vowel;
    if (own === null || pair[i] < 0) continue;
    let right = i + 1;
    while (right < n && pair[right] < 0) right++;
    if (right === n) continue;
    const a = heard[pair[i]].from;
    const b = heard[pair[right]].to;
    const peaks = VOWELS.filter((v) => v !== own).map((v) => ({ v, p: peakOfOutput(logProbs, a, b, VOWEL_OUTPUT[v]) }));
    const other = peaks[0].p >= peaks[1].p ? peaks[0] : peaks[1];
    issues.push({ kind: 'vowel', at: i, heard: other.p, expected: peakOfOutput(logProbs, a, b, VOWEL_OUTPUT[own]), vowel: other.v });
  }
  return { issues, text };
}

/** Das Soll-Wort mit dem gehörten Kurzvokal, nur zum Anzeigen von „Gehört: …“. */
export function withVowel(word: string, at: number, vowel: ShortVowel): string {
  let letter = -1;
  let out = '';
  for (const ch of word) {
    if (classOf(ch) !== undefined) letter++;
    out += letter === at && VOWELS.some((v) => VOWEL_MARK[v] === ch) ? VOWEL_MARK[vowel] : ch;
  }
  return out;
}

/** Der Kurzvokal, den Buchstabe `at` im Soll-Wort trägt. */
export function ownVowel(word: string, at: number): ShortVowel | null {
  return parseWord(word)[at]?.vowel ?? null;
}

/** Nächste gehörte Wortgrenze ab Rahmen `at` in Richtung `step` (höchstens `REACH` weit), sonst `null`. */
export function nearestSpace(logProbs: Float32Array, at: number, step: 1 | -1, limit: number): number | null {
  for (let t = at, n = 0; n < REACH && (step > 0 ? t < limit : t >= limit); t += step, n++) {
    const row = t * CTC_VOCAB_SIZE;
    let best = 0;
    for (let v = 1; v < CTC_VOCAB_SIZE; v++) if (logProbs[row + v] > logProbs[row + best]) best = v;
    if (best === SPACE) return t;
  }
  return null;
}

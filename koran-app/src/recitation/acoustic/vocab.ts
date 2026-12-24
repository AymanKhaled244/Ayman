/**
 * Zeichen des Buchstaben-Modells (mrmuminov/quran-fastconformer-ctc-ar, vocab.json) und ihre
 * Zusammenfassung zu Lautklassen. Verglichen werden nur Buchstaben: Vokalzeichen, Leerzeichen
 * und „nichts“ (CTC-Leerlauf) bilden gemeinsam die Klasse 0, denn Vokale prüft die App nicht.
 */
const cp = (...codes: number[]): string => String.fromCodePoint(...codes);

/** Reihenfolge = Ausgabe-Index des Modells; danach folgt noch der Leerlauf (Index 62). */
export const CTC_CHARS: readonly string[] = [
  0x20, 0x621, 0x623, 0x624, 0x625, 0x626, 0x627, 0x628, 0x629, 0x62a, 0x62b, 0x62c, 0x62d, 0x62e, 0x62f, 0x630,
  0x631, 0x632, 0x633, 0x634, 0x635, 0x636, 0x637, 0x638, 0x639, 0x63a, 0x640, 0x641, 0x642, 0x643, 0x644, 0x645,
  0x646, 0x647, 0x648, 0x649, 0x64a, 0x64b, 0x64c, 0x64d, 0x64e, 0x64f, 0x650, 0x651, 0x652, 0x653, 0x654, 0x670,
  0x671, 0x6dc, 0x6df, 0x6e0, 0x6e2, 0x6e3, 0x6e5, 0x6e6, 0x6e7, 0x6e8, 0x6ea, 0x6eb, 0x6ec, 0x6ed,
].map((c) => cp(c));
export const CTC_BLANK = CTC_CHARS.length;
export const CTC_VOCAB_SIZE = CTC_CHARS.length + 1;

/** Buchstaben, die gleich klingen oder nur verschieden geschrieben werden, teilen sich eine Klasse. */
const GROUPS: readonly number[][] = [
  [0x627, 0x623, 0x625, 0x671, 0x622], // Alif-Formen
  [0x621], [0x624], [0x626], [0x628],
  [0x629, 0x647], // ة ه
  [0x62a], [0x62b], [0x62c], [0x62d], [0x62e], [0x62f], [0x630], [0x631], [0x632], [0x633], [0x634], [0x635],
  [0x636], [0x637], [0x638], [0x639], [0x63a], [0x641], [0x642], [0x643], [0x644], [0x645], [0x646], [0x648],
  [0x649, 0x64a], // ى ي
];
/** Eigene Klasse „ص oder س“ für die wenigen Wörter, in denen beides richtig ist; kein Zeichen des Modells gehört zu ihr. */
export const SAD_OR_SIN_CLASS = GROUPS.length + 1;
export const CLASS_COUNT = GROUPS.length + 2;
/** Klasse 0: Leerlauf, Vokalzeichen, Leerzeichen. */
export const FREE_CLASS = 0;

const classByCode = new Map<number, number>();
GROUPS.forEach((group, i) => group.forEach((code) => classByCode.set(code, i + 1)));

/** Ausgabe-Index des Modells → Klasse. */
export const CLASS_OF_OUTPUT: readonly number[] = [
  ...CTC_CHARS.map((c) => classByCode.get(c.codePointAt(0) ?? 0) ?? FREE_CLASS),
  FREE_CLASS,
];

/** Buchstaben-Klassen eines Uthmani-Wortes (Vokal- und Pausenzeichen fallen weg). */
export function wordClasses(word: string): number[] {
  const out: number[] = [];
  for (const ch of word) {
    const c = classByCode.get(ch.codePointAt(0) ?? 0);
    if (c !== undefined) out.push(c);
  }
  return out;
}

/** Ein Rahmen des Modells = 40 ms = 640 Samples. */
export const SAMPLES_PER_FRAME = 640;

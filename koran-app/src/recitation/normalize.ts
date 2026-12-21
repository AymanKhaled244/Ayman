/**
 * Arabic text normalization and word similarity for comparing a Quran
 * reference (Tanzil Uthmani script, full tashkeel and Quranic marks) with a
 * Whisper transcript (usually standard imla'i spelling, few or no diacritics).
 *
 * Pure TypeScript: no React, no native modules. The same rules are meant to be
 * mirrored in the Python evaluation tooling (tools/model), so keep them simple
 * and table-driven.
 *
 * Normalization rules (applied per character, so the result does not depend
 * on Unicode normalization form or on the order of combining marks – Tanzil is
 * not NFC: e.g. آ is stored as ا + U+0653, shadda precedes the vowel):
 *  - removed (no word break): tashkeel U+064B–U+065F (incl. maddah U+0653,
 *    hamza above/below U+0654/U+0655, subscript alef), dagger alif U+0670,
 *    Quranic annotation marks U+06D6–U+06ED (pause marks, small high/low
 *    letters, end-of-ayah, ۞, ۩), Arabic Extended-A marks U+08D3–U+08FF,
 *    tatweel U+0640, standalone hamza U+0621, and invisible format characters
 *    (ZWNJ, ZWJ, LRM, RLM, ALM, BOM).
 *  - mapped: ٱ أ إ آ (and rare alif variants) → ا, ى → ي, ة → ه, ؤ → و,
 *    ئ → ي, Persian/Urdu ی ک ھ ۀ → ي ك ه ه, ligature ﷲ → الله.
 *  - every other character that is not an Arabic letter (whitespace,
 *    punctuation, digits, Latin, symbols) is a word separator.
 *
 * Why the standalone hamza is dropped: hamza carriers are already unified
 * (أ→ا, ؤ→و, ئ→ي), so all hamza information is discarded consistently.
 * This makes Uthmani "ءَامَنُوا۟" (→ امنوا) equal imla'i "آمنوا" (→ امنوا) and
 * "شَىْءٍ" equal "شيء"/"شي".
 *
 * Why the dagger alif is removed rather than mapped to ا: the most frequent
 * Quranic words written with a dagger alif are spelled without alif in imla'i
 * too (الرحمن, هذا, ذلك, لكن, إله, أولئك, على/موسى with ىٰ). The remaining
 * cases (الكتاب, العالمين, إبراهيم …) differ only by a long-vowel letter, which
 * `wordSimilarity` tolerates (see below).
 */

/** A token of a raw text together with its normalized form. */
export interface Token {
  /** The original characters (diacritics kept, separators/punctuation removed). */
  raw: string;
  /** Normalized form, never empty, contains no spaces. */
  norm: string;
}

const DROP = '';
const SEP = ' ';

const ALIF = '\u0627';
const YEH = '\u064A';
const HEH = '\u0647';
const WAW = '\u0648';
const KAF = '\u0643';

/** Lookup table for U+0600–U+08FF; characters outside are separators. */
const TABLE_START = 0x0600;
const TABLE_END = 0x08ff;
const TABLE: string[] = buildTable();

function buildTable(): string[] {
  const t: string[] = [];
  for (let code = TABLE_START; code <= TABLE_END; code++) {
    t.push(classifyArabicBlock(code));
  }
  return t;
}

function classifyArabicBlock(code: number): string {
  // Removed without breaking the word.
  if (code >= 0x064b && code <= 0x065f) return DROP; // tashkeel, maddah, hamza marks
  if (code === 0x0670) return DROP; // dagger (superscript) alif
  if (code >= 0x06d6 && code <= 0x06ed) return DROP; // Quranic annotation marks
  if (code >= 0x08d3 && code <= 0x08ff) return DROP; // Arabic Extended-A marks
  if (code === 0x0640) return DROP; // tatweel
  if (code === 0x0621) return DROP; // standalone hamza
  if (code === 0x061c) return DROP; // Arabic letter mark

  switch (code) {
    case 0x0622: // آ
    case 0x0623: // أ
    case 0x0625: // إ
    case 0x0671: // ٱ alif wasla
    case 0x0672:
    case 0x0673:
    case 0x0675:
      return ALIF;
    case 0x0649: // ى alif maqsura
    case 0x0626: // ئ
    case 0x0678:
    case 0x06cc: // Persian yeh
    case 0x06cd:
    case 0x06d0:
    case 0x06d2:
      return YEH;
    case 0x0629: // ة ta marbuta
    case 0x06be: // heh doachashmee
    case 0x06c0:
    case 0x06c1:
    case 0x06c3:
    case 0x06d5:
      return HEH;
    case 0x0624: // ؤ
    case 0x0676:
    case 0x0677:
      return WAW;
    case 0x06a9: // Persian keheh
    case 0x06aa:
      return KAF;
    default:
      break;
  }

  // Basic Arabic letters (tatweel and hamza handled above).
  if (code >= 0x0621 && code <= 0x064a) return String.fromCharCode(code);
  // Extended letters (Persian, Urdu, Quranic letter variants …) – kept as-is.
  if (
    (code >= 0x066e && code <= 0x066f) ||
    (code >= 0x0671 && code <= 0x06d3) ||
    (code >= 0x06ee && code <= 0x06ef) ||
    (code >= 0x06fa && code <= 0x06fc) ||
    code === 0x06ff ||
    (code >= 0x0750 && code <= 0x077f) ||
    (code >= 0x08a0 && code <= 0x08c9)
  ) {
    return String.fromCharCode(code);
  }
  // Punctuation (، ؛ ؟ ۔ ٪ …), Arabic-Indic digits, other signs.
  return SEP;
}

function classify(code: number): string {
  if (code >= TABLE_START && code <= TABLE_END) return TABLE[code - TABLE_START];
  switch (code) {
    case 0x200c: // ZWNJ
    case 0x200d: // ZWJ
    case 0x200e: // LRM
    case 0x200f: // RLM
    case 0xfeff: // BOM
      return DROP;
    default:
      return SEP;
  }
}

const ALLAH_LIGATURE = 0xfdf2; // ﷲ
const ALLAH = '\u0627\u0644\u0644\u0647';

/**
 * Splits text into tokens, keeping for each token the raw characters and the
 * normalized form. Tokens whose normalized form is empty (e.g. a lone pause
 * mark "ۛ", "۞" or a lone "ء") are dropped.
 */
export function tokenizeDetailed(text: string): Token[] {
  const out: Token[] = [];
  let raw = '';
  let norm = '';
  for (let k = 0; k < text.length; k++) {
    const code = text.charCodeAt(k);
    const mapped = code === ALLAH_LIGATURE ? ALLAH : classify(code);
    if (mapped === SEP) {
      if (norm.length > 0) out.push({ raw, norm });
      raw = '';
      norm = '';
      continue;
    }
    raw += text[k];
    norm += mapped;
  }
  if (norm.length > 0) out.push({ raw, norm });
  return out;
}

/** Normalized words of `text` (see module comment for the rules). */
export function tokenize(text: string): string[] {
  return tokenizeDetailed(text).map((t) => t.norm);
}

/** Normalized text: words separated by single spaces, no leading/trailing space. */
export function normalizeArabic(text: string): string {
  return tokenize(text).join(' ');
}

/**
 * Normalizes text that represents ONE written word (e.g. a `RefWord.display`
 * like "رَيْبَ ۛ" or "۞ إِنَّ" with an attached mark): all normalized pieces are
 * concatenated without a space.
 */
export function normalizeWord(text: string): string {
  return tokenize(text).join('');
}

// ---------------------------------------------------------------------------
// Similarity
// ---------------------------------------------------------------------------

/**
 * Weight applied to the skeleton similarity. Below 1 so that an exact skeleton
 * match (0.9) still counts, but a skeleton that differs in one consonant out
 * of five (0.8 × 0.9 = 0.72) does not, e.g. الرحيم vs الرحمن.
 */
export const SKELETON_WEIGHT = 0.9;

/**
 * Minimum skeleton length (in letters, for both words) for the skeleton score
 * to be used. Very short skeletons carry too little information: قل vs قال,
 * كن vs كان would otherwise be equal.
 */
export const SKELETON_MIN_LENGTH = 3;

let rowBuffer = new Int32Array(64);

/** Classic Levenshtein edit distance over UTF-16 code units (Arabic is BMP). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  // Keep the DP row over the shorter string.
  if (a.length < b.length) {
    const tmp = a;
    a = b;
    b = tmp;
  }
  const la = a.length;
  const lb = b.length;
  if (lb === 0) return la;
  if (rowBuffer.length < lb + 1) rowBuffer = new Int32Array(2 * lb + 2);
  const row = rowBuffer;
  for (let j = 0; j <= lb; j++) row[j] = j;
  for (let i = 1; i <= la; i++) {
    const ca = a.charCodeAt(i - 1);
    let diag = row[0];
    row[0] = i;
    for (let j = 1; j <= lb; j++) {
      const up = row[j];
      let v = diag + (ca === b.charCodeAt(j - 1) ? 0 : 1);
      if (up + 1 < v) v = up + 1;
      const left = row[j - 1] + 1;
      if (left < v) v = left;
      row[j] = v;
      diag = up;
    }
  }
  return row[lb];
}

const ALIF_CODE = 0x0627;
const WAW_CODE = 0x0648;
const YEH_CODE = 0x064a;

/**
 * Consonantal skeleton of a NORMALIZED word: the long-vowel letters ا و ي are
 * removed. Uthmani and imla'i spellings of the same word differ almost only in
 * these letters (الكتب/الكتاب, الصلوه/الصلاه, ابرهم/ابراهيم, سموت/سماوات), so
 * their skeletons are identical.
 */
export function skeleton(normalizedWord: string): string {
  let out = '';
  for (let k = 0; k < normalizedWord.length; k++) {
    const c = normalizedWord.charCodeAt(k);
    if (c !== ALIF_CODE && c !== WAW_CODE && c !== YEH_CODE) out += normalizedWord[k];
  }
  return out;
}

/** 1 − levenshtein / max length; 1 for identical strings, 0 if one is empty. */
export function levenshteinSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length === 0 || b.length === 0) return 0;
  const maxLen = a.length > b.length ? a.length : b.length;
  return 1 - levenshtein(a, b) / maxLen;
}

/**
 * Similarity of two NORMALIZED words with precomputed skeletons. Hot path of
 * the aligner; see `wordSimilarity` for the definition.
 */
export function similarityWithSkeletons(a: string, skelA: string, b: string, skelB: string): number {
  if (a === b) return 1;
  if (a.length === 0 || b.length === 0) return 0;
  const direct = levenshteinSimilarity(a, b);
  if (skelA.length < SKELETON_MIN_LENGTH || skelB.length < SKELETON_MIN_LENGTH) return direct;
  const skel = SKELETON_WEIGHT * levenshteinSimilarity(skelA, skelB);
  return skel > direct ? skel : direct;
}

/** Similarity of two already NORMALIZED words (0..1). */
export function similarityNormalized(a: string, b: string): number {
  if (a === b) return 1;
  return similarityWithSkeletons(a, skeleton(a), b, skeleton(b));
}

/**
 * Similarity of two words in 0..1, robust to Uthmani vs imla'i orthography.
 * Inputs may be raw (with tashkeel); they are normalized first.
 *
 * score = max(
 *   levenshteinSimilarity(a, b),
 *   SKELETON_WEIGHT × levenshteinSimilarity(skeleton(a), skeleton(b))
 * )
 *
 * Why the max of two scores: the direct score is precise for words that are
 * spelled alike, but punishes the Uthmani habit of omitting or replacing long
 * vowels (ابرهم vs ابراهيم = 0.71). The skeleton score ignores ا/و/ي and so sees
 * those words as identical, but it would also merge genuinely different words
 * that differ only in a vowel letter; hence it is down-weighted
 * (SKELETON_WEIGHT) and only used when both skeletons have at least
 * SKELETON_MIN_LENGTH letters. Taking the max means each score can only help.
 */
export function wordSimilarity(a: string, b: string): number {
  return similarityNormalized(normalizeWord(a), normalizeWord(b));
}

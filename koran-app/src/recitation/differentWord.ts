/**
 * Ähnlich klingende, aber ANDERE Wörter erkennen (يعلم statt نعلم, السماء statt السمع).
 *
 * Der Abgleich in align.ts ist absichtlich nachsichtig (Ähnlichkeit ≥ 0,75), weil die
 * Spracherkennung Standard-Schreibweise liefert, der Mushaf aber Uthmani-Schreibweise.
 * Dadurch rutschten echte Fehler durch, obwohl das Modell sie richtig gehört hat
 * (Messung: tools/model/error-test). Regel hier: Ein nachsichtig als „richtig“ gewertetes
 * Wort wird doch „falsch“, wenn
 *   1. der Unterschied NICHT nur Schreibweise ist (siehe `isSpellingVariant`) UND
 *   2. das Gehörte selbst ein Wort des Korans ist.
 * Bedingung 2 schützt vor falschem Alarm: Verschreiber der Erkennung ergeben meist kein
 * echtes Wort (نفتعين statt نستعين) und bleiben „richtig“.
 */
import { normalizeWord } from './normalize';

const ALIF = '\u0627';
const WAW = '\u0648';
const YEH = '\u064A';
const VOWELS = [ALIF, WAW, YEH];
const LAM = '\u0644';
const NOON = '\u0646';
const TEH = '\u062A';
const HEH = '\u0647';
const SAD = '\u0635';
const SEEN = '\u0633';

/** Buchstabe, der eine Hamza trägt (أ إ آ ؤ ئ); der Mushaf wählt oft einen anderen Träger. */
const HAMZA_CARRIER = /[\u0622-\u0626]/;
const HAMZA_MARK = /[\u0621\u0654\u0655]/;
const ALIF_MAQSURA = '\u0649';
const TEH_MARBUTA = '\u0629';
/** Kleines Sin über/unter Sad: „s“ wird gesprochen (يَبْصُۜطُ). */
const SMALL_SEEN = /[\u06DC\u06E3]/;

/** Hochgestellte Zusatzbuchstaben des Mushafs: ٰ → ا, ۥ → و, ۦ ۧ → ي, ۨ → ن. Standard schreibt sie nicht immer. */
const SMALL_LETTERS: Readonly<Record<string, string>> = {
  '\u0670': ALIF,
  '\u06E5': WAW,
  '\u06E6': YEH,
  '\u06E7': YEH,
  '\u06E8': NOON,
};
/** Zeichen für „Buchstabe wird nicht gesprochen“ (۟). */
const SILENT_MARK = '\u06DF';
/** Angehängtes „yā“ (يَٰقَوْمِ); in Standard-Schreibweise ein eigenes Wort „يا“. */
const VOCATIVE_YA = /^\u064A\u064E?\u0670/;

interface Letter {
  c: string;
  /** Hochgestellter Zusatzbuchstabe – darf fehlen. */
  small: boolean;
  /** Stummer Buchstabe – darf fehlen. */
  silent: boolean;
  /** Trägt eine Hamza → Träger ا/و/ي ist austauschbar oder fehlt ganz. */
  hamza: boolean;
  /** Im Original ى. */
  maqsura: boolean;
  /** Im Original ة. */
  marbuta: boolean;
}

function lettersOf(word: string): Letter[] {
  const out: Letter[] = [];
  for (let k = 0; k < word.length; k++) {
    const small = SMALL_LETTERS[word[k]];
    if (small !== undefined) out.push({ c: small, small: true, silent: false, hamza: false, maqsura: false, marbuta: false });
    else {
      for (const c of normalizeWord(word[k])) {
        out.push({
          c,
          small: false,
          silent: word[k + 1] === SILENT_MARK,
          hamza: HAMZA_CARRIER.test(word[k]) || (k > 0 && word[k + 1] === '\u0654'),
          maqsura: word[k] === ALIF_MAQSURA,
          marbuta: word[k] === TEH_MARBUTA,
        });
      }
    }
  }
  return out;
}

/**
 * true, wenn sich `heard` von `reference` nur durch Schreibweise unterscheidet
 * (langes a geschrieben/ungeschrieben, الصلوة/الصلاة, اليل/الليل, رحمت/رحمة, Hamza-Träger …).
 *
 * `loose` = im Zweifel „nur Schreibweise“: jedes lange a, Vokalträger neben einer Hamza und
 * ein zusätzliches „wa-“ am Anfang sind egal. Aus (Standard) gilt nur, was der Mushaf selbst
 * anzeigt – sonst wären قل und قال gleich.
 */
export function isSpellingVariant(reference: string, heard: string, loose = false): boolean {
  if (VOCATIVE_YA.test(reference) && isSpellingVariant(reference.replace(VOCATIVE_YA, ''), heard, loose)) return true;
  const a = lettersOf(reference);
  const b = lettersOf(heard);
  // Hamza ohne Träger im Mushaf (يَسْـَٔلُ, رَءَا) → Standard-Schreibweise hat dort oft ا/و/ي.
  const bareHamza = HAMZA_MARK.test(reference);
  const seen = SMALL_SEEN.test(reference);

  /** Darf der Buchstabe `s[i]` fehlen (Mushaf) bzw. zusätzlich dastehen (Gehörtes)? */
  const optional = (s: Letter[], i: number): boolean => {
    const { c, small, silent, hamza, maqsura } = s[i];
    if (small || silent || (hamza && i > 0 && bareHamza)) return true;
    if (c === ALIF) return loose || (s === b && i === 1 && bareHamza); // وَسْـَٔلْ / واسأل
    if (c === WAW || c === YEH) {
      return s[i - 1]?.c === c || (bareHamza && (maqsura || (loose && i > 0))) || (loose && s === b && i === 0 && c === WAW);
    }
    return c === LAM && s === b && s[i - 1]?.c === c; // ٱلَّيْلِ / الليل
  };
  const same = (i: number, j: number): boolean => {
    const x = a[i].c;
    const y = b[j].c;
    if (x === y) return true;
    const atEnd = i === a.length - 1 && j === b.length - 1;
    // Hamza-Träger im Wortinneren wechselt je nach Schreibweise; am Anfang nicht (أجيب / يجيب).
    if (i > 0 && (a[i].hamza || b[j].hamza) && VOWELS.includes(x) && VOWELS.includes(y)) return true;
    if (loose && i > 0 && bareHamza && VOWELS.includes(x) && VOWELS.includes(y)) return true;
    if ((x === WAW || x === YEH) && y === ALIF) return a[i + 1]?.small === true || (loose && i > 0 && !atEnd);
    if (x === ALIF && y === YEH) return atEnd && b[j].maqsura; // طَغَا / طغى, aber nicht إنا / إني
    if (x === TEH && y === HEH) return atEnd && b[j].marbuta && a[i - 1]?.small !== true; // رحمت / رحمة, aber nicht جنات / جنة
    return x === SAD && y === SEEN && seen;
  };

  // Erreichbarkeit: reach[j] = Anfang von a (Länge i) passt zu Anfang von b (Länge j).
  let reach: boolean[] = [true];
  for (let j = 1; j <= b.length; j++) reach[j] = reach[j - 1] && optional(b, j - 1);
  for (let i = 1; i <= a.length; i++) {
    const next: boolean[] = [reach[0] && optional(a, i - 1)];
    for (let j = 1; j <= b.length; j++) {
      next[j] =
        (reach[j - 1] && same(i - 1, j - 1)) ||
        (reach[j] && optional(a, i - 1)) ||
        (next[j - 1] && optional(b, j - 1));
    }
    reach = next;
  }
  return reach[b.length];
}

/** Schlüssel ohne langes a, damit Uthmani- und Standard-Schreibweise zusammenfallen. */
export function lexiconKey(word: string): string {
  return normalizeWord(word).split(ALIF).join('');
}

/** Wurde ein anderes, echtes Koran-Wort gesagt? (`lexicon`: alle `lexiconKey`s des Korans, erst bei Bedarf) */
export function isDifferentQuranWord(reference: string, heard: string, lexicon: () => ReadonlySet<string>): boolean {
  if (isSpellingVariant(reference, heard, true)) return false;
  const key = lexiconKey(heard);
  return key.length >= 2 && lexicon().has(key);
}

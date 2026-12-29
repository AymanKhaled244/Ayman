/**
 * Welche anderen Laute wären in einem Wort naheliegend, und wie gut passen sie zum Ton? Gebaut für das, was Tester
 * beim falschen Lesen ausprobiert haben: anderer Endvokal (al-haqqu statt al-haqqa), anderer Vokal im Wort
 * (ihad statt ahad), ähnlicher Buchstabe (kul statt qul). Entschieden wird in `soundLook.ts`.
 */
import type { FrameSpan } from './alignAcoustic';
import type { FreeSound } from './readings';
import { alignOutputs, modelOutputs, sequenceScore } from './soundScore';
import { SPACE } from './wordCheck';

/** ending = Endvokal oder Tanwin, vowel = Kurzvokal im Wort, letter = anderer Buchstabe */
export type SoundKind = 'ending' | 'vowel' | 'letter';

export interface SoundChange {
  kind: SoundKind;
  /** das Soll-Wort mit dem anderen Laut (Schreibweise des Koran-Texts), zum Vergleichen und Anzeigen */
  word: string;
  /** welcher Buchstabe (0 = erster) und welcher Laut dort: Vokalzeichen, Buchstabe, '' = verschluckt, `null` = Tanwin statt Vokal oder umgekehrt */
  letter: number;
  sound: string | null;
}

const FATHA = '\u064e';
const DAMMA = '\u064f';
const KASRA = '\u0650';
const VOWELS = [FATHA, DAMMA, KASRA];
const TANWINS = ['\u064b', '\u064c', '\u064d'];
/** Tanwin → Kurzvokal */
const shortOf = (sign: string): string => VOWELS[TANWINS.indexOf(sign)] ?? sign;
const SHADDA = '\u0651';
const SUKUN = '\u0652';
const ALIF = '\u0627';
const ALIF_MAQSURA = '\u0649';
export const ALIF_WASL = '\u0671';
const ALIF_HAMZA = '\u0623';
const ALIF_HAMZA_BELOW = '\u0625';
const DAGGER_ALIF = '\u0670';
const WAW = '\u0648';
const YA = '\u064a';
const TATWEEL = '\u0640';
const LETTER = /[\u0621-\u063a\u0641-\u064a\u0671]/;
/** Pausenzeichen: nicht gesprochen, das Modell schreibt sie nicht. */
const PAUSE_SIGN = /[\u06d6-\u06db]/g;
/** kleines Waw/Ya nach -hu/-hi: gehört zum Vokal davor */
const SMALL_VOWEL = /[\u06e5\u06e6]/g;
const LONG_SIGN = /[\u06e5-\u06e7]/;
/** Vor diesen Anfangsbuchstaben bleibt das -n des Tanwin hörbar; sonst geht es ganz oder halb im nächsten auf. */
const KEEPS_NUN = /^[\u0621-\u0626\u0647\u0639\u062d\u063a\u062e]/;
/** In diesen Anfangsbuchstaben geht es ganz auf (r l m n w y): Ein Kurzvokal davor klingt genauso. */
const TAKES_NUN = /^[\u0631\u0644\u0645\u0646\u0648\u064a]/;

/**
 * Buchstaben, die Lernende verwechseln: gleiche oder benachbarte Artikulationsstelle, dazu س/ف aus einer Rückmeldung.
 * ا/ء, و, ي und ن fehlen: Sie sind oft nur Dehnung oder gehen im nächsten Buchstaben auf.
 */
const CONFUSABLE: readonly string[][] = [
  ['\u0633', '\u0635', '\u062b', '\u0632'], // س ص ث ز
  ['\u0633', '\u0634'], // س ش
  ['\u0633', '\u0641'], // س ف
  ['\u062b', '\u0641'], // ث ف
  ['\u062f', '\u0636', '\u062a', '\u0637'], // د ض ت ط
  ['\u0630', '\u0632', '\u0638', '\u062f'], // ذ ز ظ د
  ['\u0636', '\u0638'], // ض ظ
  ['\u0642', '\u0643', '\u063a'], // ق ك غ
  ['\u0647', '\u062d', '\u062e'], // ه ح خ
  ['\u062e', '\u063a'], // خ غ
  ['\u0639', '\u062d', '\u0621'], // ع ح ء
];

const OTHERS = new Map<string, string[]>();
for (const group of CONFUSABLE) {
  for (const a of group) OTHERS.set(a, [...new Set([...(OTHERS.get(a) ?? []), ...group.filter((b) => b !== a)])]);
}

interface Part {
  letter: string;
  marks: string;
}

function split(word: string): Part[] {
  const parts: Part[] = [];
  for (const ch of word) {
    // Auf dem Verbindungsstrich sitzen Hamza (shayʾan) und kleines Ya (ibrahim).
    if (LETTER.test(ch) || ch === TATWEEL) parts.push({ letter: ch, marks: '' });
    else if (parts.length > 0) parts[parts.length - 1].marks += ch;
  }
  return parts;
}

const join = (parts: readonly Part[]): string => parts.map((p) => p.letter + p.marks).join('');

/** Hamza trägt ihren Vokal in der Schreibung: ihad beginnt mit إ, ahad mit أ. */
function hamzaFor(letter: string, vowel: string): string {
  if (letter === ALIF_HAMZA && (vowel === KASRA || vowel === TANWINS[2])) return ALIF_HAMZA_BELOW;
  if (letter === ALIF_HAMZA_BELOW && vowel !== KASRA && vowel !== TANWINS[2]) return ALIF_HAMZA;
  return letter;
}

/** Beginnt hier eine Dehnung? Dann ist der Vokal davor an ihr zu erkennen und wird nicht einzeln geprüft. */
function isLong(vowel: string, own: Part, next: Part | undefined): boolean {
  if (own.marks.includes(DAGGER_ALIF)) return true;
  if (!next || [...VOWELS, ...TANWINS, SHADDA, SUKUN].some((m) => next.marks.includes(m))) return false;
  if (next.letter === ALIF || next.letter === ALIF_MAQSURA) return true;
  if (next.letter === TATWEEL) return LONG_SIGN.test(next.marks);
  return (next.letter === WAW && vowel === DAMMA) || (next.letter === YA && vowel === KASRA);
}

export interface SoundContext {
  /** Nach dem Wort wird angehalten (Waqf): Der Endvokal fällt weg, Tanwin auch. */
  stopped: boolean;
  /** nächstes Soll-Wort */
  next: string | null;
  /** Laut, der hier zwei richtige Aussprachen hat */
  free?: FreeSound | null;
}

/** Endungen, die an dieser Stelle anders klingen als die eigene. */
function otherEndings(display: string, tanwin: boolean, next: string | null): readonly string[] {
  // Mit Artikel gibt es kein Tanwin; vor Hamzat al-Wasl klingt „-i l-“ fast wie „-in“.
  if (display.startsWith(ALIF_WASL) || next?.startsWith(ALIF_WASL)) return VOWELS;
  if (tanwin && next !== null && !KEEPS_NUN.test(next)) return TANWINS;
  if (!tanwin && next !== null && TAKES_NUN.test(next)) return VOWELS;
  return [...VOWELS, ...TANWINS];
}

/** Alle naheliegenden Abweichungen eines Soll-Wortes. */
export function soundChanges(display: string, { stopped, next, free }: SoundContext): SoundChange[] {
  const parts = split(display.replace(PAUSE_SIGN, ''));
  const out: SoundChange[] = [];
  const letterAt = (i: number): number => parts.slice(0, i).filter((p) => p.letter !== TATWEEL).length;
  const add = (kind: SoundKind, i: number, own: Part, sound: string | null, dropAfter = false): void => {
    out.push({ kind, letter: letterAt(i), sound, word: join([...parts.slice(0, i), own, ...parts.slice(dropAfter ? i + 2 : i + 1)]) });
  };
  parts.forEach((part, i) => {
    const { letter, marks } = part;
    const following = parts[i + 1];
    const mark = [...marks].find((m) => VOWELS.includes(m) || TANWINS.includes(m));
    if (mark !== undefined) {
      const tanwin = TANWINS.includes(mark);
      // Nach -an steht oft ein stummes Alif (hudan, kitaban).
      const silentAlif = tanwin && following !== undefined && i === parts.length - 2;
      const last = i === parts.length - 1 || silentAlif;
      const replaced = (other: string): Part => ({ letter: hamzaFor(letter, other), marks: marks.replace(mark, other).replace(SMALL_VOWEL, '') });
      if (last) {
        // Tanwin vor Hamzat al-Wasl bekommt einen Hilfsvokal (ahaduni llah): nicht prüfen.
        if (!stopped && !(tanwin && next?.startsWith(ALIF_WASL))) {
          for (const other of otherEndings(display, tanwin, next)) if (other !== mark) add('ending', i, replaced(other), TANWINS.includes(other) === tanwin ? shortOf(other) : null, silentAlif);
        }
      } else if (!isLong(mark, part, following) && !(free?.kind === 'vowel' && free.at === i)) {
        for (const other of VOWELS) if (other !== mark) add('vowel', i, replaced(other), other);
        // Verschluckter Vokal (kufwan statt kufuwan); beim ersten Buchstaben und nach Schadda nicht sprechbar.
        // In „-iya“ am Ende verschmelzen i und y (yadiya): Das i ist kaum einzeln zu hören.
        const iya = mark === KASRA && i === parts.length - 2 && (following.letter === ALIF_MAQSURA || following.letter === YA);
        if (i > 0 && !marks.includes(SHADDA) && !iya) add('vowel', i, replaced(SUKUN), '');
      }
    }
    // Ohne Zeichen geht der Buchstabe im nächsten auf, auch über die Wortgrenze (qat tabayyana) oder ist stumm.
    if (marks === '' || (free?.kind === 'letter' && free.at === i)) return;
    // Nach ع rutscht ه von selbst Richtung ح (yasmaʿha).
    const slurred = letter === '\u0647' && parts[i - 1]?.letter === '\u0639';
    for (const other of slurred ? [] : (OTHERS.get(letter) ?? [])) add('letter', i, { letter: other, marks }, other);
  });
  return out;
}

/** So viele Zeichen links und rechts der Abweichung zählen mit; weiter weg ändert sich nichts mehr. */
const SURROUNDING = 5;

/**
 * Um wie viel besser passt die Abweichung zum Ton als das Soll-Wort (log, über 0 = besser)?
 * `words[at]` ist das Wort, die anderen sind seine Nachbarn im Bereich `span`.
 * `null`, wenn der Bereich zu kurz ist.
 */
export function scoreChanges(
  logProbs: Float32Array,
  span: FrameSpan,
  words: readonly string[],
  at: number,
  changes: readonly SoundChange[],
  /** kleinste Wahrscheinlichkeit je Rahmen, siehe `sequenceScore` */
  least?: number,
): number[] | null {
  const outputs: number[] = [];
  let start = 0;
  let end = 0;
  words.forEach((word, i) => {
    if (i > 0) outputs.push(SPACE);
    if (i === at) start = outputs.length;
    outputs.push(...modelOutputs(word));
    if (i === at) end = outputs.length;
  });
  const places = alignOutputs(logProbs, outputs, span.from, span.to);
  if (!places) return null;
  const own = outputs.slice(start, end);
  const base = new Map<string, number>();
  return changes.map((change) => {
    const said = modelOutputs(change.word);
    let head = 0;
    while (head < own.length && head < said.length && own[head] === said[head]) head++;
    let tail = 0;
    while (tail < own.length - head && tail < said.length - head && own[own.length - 1 - tail] === said[said.length - 1 - tail]) tail++;
    const first = Math.max(0, start + head - SURROUNDING);
    const last = Math.min(outputs.length, end - tail + SURROUNDING);
    const from = first === 0 ? span.from : places[first].from;
    const to = last === outputs.length ? span.to : places[last - 1].to;
    const key = `${first}-${last}`;
    let expected = base.get(key);
    if (expected === undefined) {
      expected = sequenceScore(logProbs, outputs.slice(first, last), from, to, least);
      base.set(key, expected);
    }
    const other = [...outputs.slice(first, start + head), ...said.slice(head, said.length - tail), ...outputs.slice(end - tail, last)];
    return sequenceScore(logProbs, other, from, to, least) - expected;
  });
}

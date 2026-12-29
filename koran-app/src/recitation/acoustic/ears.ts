/**
 * Drei Aussprache-Modelle hören mit: Muaalem, Tajweed-v2 und Tilawa. Sie schreiben Laute statt Koran-Text und
 * „verbessern“ deshalb viel seltener, was falsch gesagt wurde. Hier wird für jeden Laut eines Wortes gerechnet, ob
 * irgendein anderer Laut (oder keiner) besser zum Ton passt als der richtige (log, über 0 = besser). Was daraus wird,
 * entscheidet `verdict.ts`. Gleiche Rechnung wie tools/model/ears/any-sound.py.
 */
import type { WordSounds } from '@/quran/phonemes';

import { placeSounds, sequenceLog, type Heard } from './ctc';
import { breathe } from './pace';

export type EarName = 'muaalem' | 'tajweed' | 'tilawa';
export const EAR_NAMES: readonly EarName[] = ['muaalem', 'tajweed', 'tilawa'];

/**
 * letter = anderer Buchstabe, gone = Buchstabe fehlt, vowel = anderer Kurzvokal, lost = Kurzvokal verschluckt,
 * long = Kurzvokal zu lang (ʿilmā statt ʿilma), short = langer Vokal zu kurz (qālu statt qālū),
 * other = anderer langer Vokal (jīʾa oder jēʾa statt jāʾa)
 */
export type SlipKind = 'letter' | 'gone' | 'vowel' | 'lost' | 'long' | 'short' | 'other';

/** Möglicher Fehler an einem Laut. */
export interface SoundSlip {
  /** Stelle in den Wörtern, die geprüft werden */
  word: number;
  /** Buchstabe im Uthmani-Wort */
  letter: number;
  kind: SlipKind;
  /** der richtige Laut */
  from: string;
  /** der Laut, der stattdessen am besten passt; '' bei gone und lost */
  to: string;
}

const VOWELS = ['\u064e', '\u064f', '\u0650'];
/** Dehnungszeichen der Lautschrift: a, u, i */
const LONG = ['\u0627', '\u06e5', '\u06e6'];
const CONSONANTS = [...'ءبتثجحخدذرزسشصضطظعغفقكلمنهوي'];
/** Nachklang (Qalqala) und kurze Pause: keine eigenen Laute */
const NO_SOUND = /[\u0687\u06dc]/;
/** So schreiben Muaalem und Tajweed-v2 ein zu e geneigtes a (majrēhā). */
const IMALA_VOWEL = '\u06ea';
const IMALA_LONG = '\u0640';
const NUN = '\u0646';
/** Ichfa: für den Vergleich wie n */
const HIDDEN_NUN = '\u06ba';

/** Ein Laut, wie lange er in der Lautschrift dauert, und wohin er gehört. */
interface Unit {
  sound: string;
  count: number;
  word: number;
  letter: number;
}

/** Gleiche Laute in Folge sind einer (Dehnung, Schadda), höchstens 6. */
function unitsOf(words: readonly WordSounds[]): Unit[] {
  const units: Unit[] = [];
  words.forEach(({ sounds, letters }, word) => {
    [...sounds].forEach((sound, i) => {
      if (NO_SOUND.test(sound)) return;
      const last = units[units.length - 1];
      if (last?.sound === sound && last.count < 6) last.count++;
      else units.push({ sound, count: 1, word, letter: letters[i] });
    });
  });
  return units;
}

/** Ein Zeichen in der Schreibweise eines Modells; `long` = steht für Kurzvokal und Dehnung zusammen. */
interface Sign {
  classes: number[];
  unit: number;
  long?: boolean;
}

interface Script {
  /** Klassen, die zu einer anderen zählen (z. B. dunkles l zu l); Klasse 0 = Leerlauf */
  fold: readonly (readonly [from: number, to: number])[];
  spell(units: readonly Unit[]): Sign[];
  consonants: readonly number[];
  vowels: readonly number[];
  /** Klassen für einen gedehnten Vokal statt des kurzen */
  stretched(vowel: string): number[];
  /** andere lange Vokale: was sie schreiben und der Vokal für die Anzeige */
  otherLong(vowel: string): { said: number[]; vowel: string }[];
  /** Laut einer Klasse, für die Anzeige */
  soundOf(cls: number): string;
}

/** Muaalem und Tajweed-v2 schreiben dieselbe Lautschrift, nur in anderer Reihenfolge. */
function phonetic(symbols: string, first: number): Script {
  const list = [...symbols];
  const cls = (sound: string): number => list.indexOf(sound === HIDDEN_NUN ? NUN : sound) + first;
  const stretched = (vowel: string): number[] => {
    const long = cls(LONG[VOWELS.indexOf(vowel)]);
    return [cls(vowel), long, long];
  };
  return {
    fold: [
      [list.indexOf('\u0687') + first, 0],
      [list.indexOf(HIDDEN_NUN) + first, cls(NUN)],
    ],
    spell: (units) =>
      units.map(({ sound, count }, unit) => ({
        classes: new Array<number>(LONG.includes(sound) ? (count < 4 ? 2 : count) : Math.min(count, 2)).fill(cls(sound)),
        unit,
      })),
    consonants: CONSONANTS.map(cls),
    vowels: VOWELS.map(cls),
    stretched,
    otherLong: (vowel) => [
      ...VOWELS.filter((v) => v !== vowel).map((v) => ({ said: stretched(v), vowel: v })),
      // Imala: a, das zu e wird
      ...(vowel === VOWELS[0] ? [{ said: [cls(IMALA_VOWEL), cls(IMALA_LONG), cls(IMALA_LONG)], vowel: VOWELS[2] }] : []),
    ],
    soundOf: (c) => list[c - first],
  };
}

/** Zeichen von Muaalem (vocab.json); 0 = Leerlauf, 1 = Ende. */
const MUAALEM_SYMBOLS = '\u0621\u0628\u062a\u062b\u062c\u062d\u062e\u062f\u0630\u0631\u0632\u0633\u0634\u0635\u0636\u0637\u0638\u0639\u063a\u0641\u0642\u0643\u0644\u0645\u0646\u0647\u0648\u064a\u0627\u06e6\u06e5\u064e\u064f\u0650\u06ea\u0640\u0672\u0687\u06ba\u06fe\u06dc\u0619';
/** Zeichen von Tajweed-v2 (config.json, "phonemes"); 0 = Leerlauf. */
const TAJWEED_SYMBOLS = '\u0621\u0628\u062a\u062b\u062c\u062d\u062e\u062f\u0630\u0631\u0632\u0633\u0634\u0635\u0636\u0637\u0638\u0639\u063a\u0641\u0642\u0643\u0644\u0645\u0646\u0647\u0648\u064a\u0627\u06e6\u06e5\u064e\u064f\u0650\u06ea\u0640\u0672\u0687\u06ba\u06fe\u06dc\u0619';
/** Zeichen von Tilawa v6 (stream_manifest.json); '_' = Leerlauf. */
const TILAWA_SYMBOLS = '_ءهعحغخقكجشيضلɫرʀنمتدطسزصثذظفبوŋɱaiuāīū§QTBJD';

function tilawa(): Script {
  const list = [...TILAWA_SYMBOLS];
  const cls = (c: string): number => list.indexOf(c);
  const plain = new Map<string, string>([
    ...CONSONANTS.map((c) => [c, c] as const),
    ['\u064e', 'a'], ['\u064f', 'u'], ['\u0650', 'i'], [HIDDEN_NUN, NUN], ['\u06fe', '\u0645'], ['\u0619', 'u'], ['\u06ea', 'i'], ['\u0672', 'a'],
  ]);
  const long = new Map([['\u0627', 'ā'], ['\u06e5', 'ū'], ['\u06e6', 'ī']]);
  return {
    fold: ['ɫل', 'ʀر', 'ŋن', 'ɱم', 'Qق', 'Tط', 'Bب', 'Jج', 'Dد'].map(([a, b]) => [cls(a), cls(b)] as const),
    // Langer Vokal = ein Zeichen, Schadda wird nicht geschrieben.
    spell: (units) => {
      const out: Sign[] = [];
      units.forEach((u, unit) => {
        const last = out[out.length - 1];
        const stretch = long.get(u.sound);
        if (stretch !== undefined) {
          if (last && VOWELS.includes(units[last.unit].sound)) out[out.length - 1] = { classes: [cls(stretch)], unit: last.unit, long: true };
          return;
        }
        const c = plain.get(u.sound);
        if (c !== undefined && last?.classes[0] !== cls(c)) out.push({ classes: [cls(c)], unit });
      });
      return out;
    },
    consonants: CONSONANTS.map(cls),
    vowels: ['a', 'u', 'i'].map(cls),
    stretched: (vowel) => [cls('āūī'[VOWELS.indexOf(vowel)])],
    otherLong: (vowel) => VOWELS.filter((v) => v !== vowel).map((v) => ({ said: [cls('āūī'[VOWELS.indexOf(v)])], vowel: v })),
    soundOf: (c) => (list[c] === 'a' ? VOWELS[0] : list[c] === 'u' ? VOWELS[1] : list[c] === 'i' ? VOWELS[2] : list[c]),
  };
}

const SCRIPTS: Record<EarName, Script> = {
  muaalem: phonetic(MUAALEM_SYMBOLS, 2),
  tajweed: phonetic(TAJWEED_SYMBOLS, 1),
  tilawa: tilawa(),
};

const add = (a: number, b: number): number => Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b)));

/** Gleichwertige Klassen zusammengelegt, dazu eine leere Spalte für „irgendein anderer Laut“. */
function prepared({ frames, classes, logProbs }: Heard, script: Script): Heard {
  const wide = classes + 1;
  const out = new Float32Array(frames * wide);
  for (let t = 0; t < frames; t++) {
    const row = out.subarray(t * wide, (t + 1) * wide);
    row.set(logProbs.subarray(t * classes, (t + 1) * classes));
    for (const [a, b] of script.fold) row[b] = add(row[a], row[b]);
  }
  return { frames, classes: wide, logProbs: out };
}

/** So viele Laut-Zeichen links und rechts zählen mit. */
const AROUND = 3;

/** Bewertet alle möglichen Fehler in `words`, die im Ton [from, to) (Rahmen dieses Modells) hintereinander gesagt wurden. */
export async function scoreSlips(ear: EarName, heardRaw: Heard, words: readonly WordSounds[], from = 0, to = heardRaw.frames): Promise<{ slip: SoundSlip; score: number }[]> {
  const script = SCRIPTS[ear];
  const heard = prepared(heardRaw, script);
  const any = heard.classes - 1;
  const units = unitsOf(words);
  const signs = script.spell(units);
  const all: number[] = [];
  const starts = signs.map(({ classes }) => all.push(...classes) - classes.length);
  starts.push(all.length);
  const places = placeSounds(heard, from, to, all, 0);
  if (!places) return [];
  await breathe();
  const out: { slip: SoundSlip; score: number }[] = [];
  signs.forEach(({ classes, unit, long }, k) => {
    const { sound, word, letter } = units[unit];
    const first = Math.max(0, starts[k] - AROUND);
    const last = Math.min(all.length, starts[k + 1] + AROUND);
    const a = Math.max(from, places[first].from - 1);
    const b = Math.min(to, last < all.length ? places[last].from : places[all.length - 1].to + 3);
    if (b <= a) return;
    const expected = sequenceLog(heard, a, b, all.slice(first, last), 0);
    const instead = (said: readonly number[], end = starts[k + 1]): number =>
      sequenceLog(heard, a, b, [...all.slice(first, starts[k]), ...said, ...all.slice(end, last)], 0) - expected;
    const report = (kind: SlipKind, score: number, other = ''): void => void out.push({ slip: { word, letter, kind, from: sound, to: other }, score });
    /** irgendein anderer Laut aus `group`; welcher, sagt die lauteste Klasse am Ort des Lautes */
    const other = (kind: SlipKind, group: readonly number[]): void => {
      const others = group.filter((c) => c !== classes[0]);
      const near = { from: places[starts[k]].from, to: Math.max(places[starts[k + 1] - 1].to, places[starts[k]].from + 1) };
      let best = others[0];
      let loudest = -Infinity;
      for (let t = a; t < b; t++) {
        const row = t * heard.classes;
        let most = -Infinity;
        for (const c of others) {
          const p = heard.logProbs[row + c];
          if (p > most) most = p;
          if (t >= near.from - 1 && t <= near.to && p > loudest) {
            loudest = p;
            best = c;
          }
        }
        heard.logProbs[row + any] = most;
      }
      report(kind, instead(classes.map(() => any)), script.soundOf(best));
    };
    if (VOWELS.includes(sound)) {
      const next = signs[k + 1];
      /** ein anderer langer Vokal; `end` = nach der Dehnung */
      const otherLong = (end: number): void => {
        // Eine Dehnung (bis zu 6 Zeichen) braucht ein eigenes Fenster bis hinter ihr Ende.
        const until = Math.min(all.length, end + AROUND);
        const stop = Math.min(to, until < all.length ? places[until].from : places[all.length - 1].to + 3);
        if (stop <= a) return;
        const fits = (said: readonly number[]): number => sequenceLog(heard, a, stop, [...all.slice(first, starts[k]), ...said, ...all.slice(end, until)], 0);
        const best = script.otherLong(sound).map(({ said, vowel }) => ({ score: fits(said), vowel })).reduce((x, y) => (y.score > x.score ? y : x));
        report('other', best.score - fits(all.slice(starts[k], end)), best.vowel);
      };
      if (long) {
        report('short', instead([script.vowels[VOWELS.indexOf(sound)]]), sound);
        otherLong(starts[k + 1]);
      } else if (next && LONG.includes(units[next.unit].sound)) {
        if (starts[k + 2] <= last) report('short', instead(classes, starts[k + 2]), sound);
        otherLong(starts[k + 2]);
      } else {
        other('vowel', script.vowels);
        report('lost', instead([]));
        report('long', instead(script.stretched(sound)), LONG[VOWELS.indexOf(sound)]);
      }
    } else if (CONSONANTS.includes(sound) || sound === HIDDEN_NUN) {
      other('letter', script.consonants);
      report('gone', instead([]));
    }
  });
  return out;
}

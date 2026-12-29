/**
 * Zwei kleine Aussprache-Modelle hören mit: Tilawa und Tajweed-v2. Sie schreiben Laute statt Koran-Text und
 * „verbessern“ deshalb viel seltener, was falsch gesagt wurde. Hier wird je Wort und möglichem Fehler gerechnet, um
 * wie viel besser der falsche Laut zum Ton passt als der richtige (log, über 0 = besser). Was daraus wird,
 * entscheidet `verdict.ts` zusammen mit dem Buchstaben-Modell.
 */
import type { WordSounds } from '@/quran/phonemes';

import { placeSounds, sequenceLog, type Heard } from './ctc';
import { breathe } from './pace';

export type EarName = 'tilawa' | 'tajweed';

/** Möglicher Fehler: `from` → `to` sind Laute, '' = verschluckt. */
export interface SoundSlip {
  /** Stelle in den Wörtern, die geprüft werden */
  word: number;
  /** Buchstabe im Uthmani-Wort */
  letter: number;
  /** 'short' = langer Vokal zu kurz (qālu statt qālū), 'long' = kurzer zu lang (ʿilmā statt ʿilma) */
  kind: 'vowel' | 'letter' | 'lost' | 'short' | 'long';
  from: string;
  to: string;
}

const VOWELS = ['\u064e', '\u064f', '\u0650'];
/** Dehnungszeichen der Lautschrift: a, u, i */
const LONG = ['\u0627', '\u06e5', '\u06e6'];
/** Buchstaben, die Lernende verwechseln. */
const CONFUSABLE = ['سصثز', 'سش', 'دضتط', 'ذزظد', 'ضظ', 'قكغ', 'هحخ', 'خغ', 'عحء', 'بف'];
const OTHERS = new Map<string, Set<string>>();
for (const group of CONFUSABLE) {
  for (const a of group) for (const b of group) if (a !== b) OTHERS.set(a, (OTHERS.get(a) ?? new Set()).add(b));
}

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
      const last = units[units.length - 1];
      if (last?.sound === sound && last.count < 6) last.count++;
      else units.push({ sound, count: 1, word, letter: letters[i] });
    });
  });
  return units;
}

function slipsAt(units: readonly Unit[], i: number): Pick<SoundSlip, 'kind' | 'to'>[] {
  const { sound } = units[i];
  const next = units[i + 1]?.sound;
  if (VOWELS.includes(sound)) {
    // Vokal vor einer Dehnung: nur, ob sie da ist. Wie lange sie dauert, prüft die App nicht.
    if (next !== undefined && LONG.includes(next)) return [{ kind: 'short', to: sound }];
    const out: Pick<SoundSlip, 'kind' | 'to'>[] = VOWELS.filter((v) => v !== sound).map((to) => ({ kind: 'vowel', to }));
    if (i > 0 && next !== undefined) out.push({ kind: 'lost', to: '' });
    if (next !== undefined) out.push({ kind: 'long', to: LONG[VOWELS.indexOf(sound)] });
    return out;
  }
  return [...(OTHERS.get(sound) ?? [])].map((to) => ({ kind: 'letter', to }));
}

/** Schreibweise eines Modells: Einheiten → Klassen. `null` = dieser Laut hat dort kein eigenes Zeichen. */
interface Script {
  blank: number;
  /** Klassen, die zu einer anderen zählen (z. B. dunkles l zu l) */
  fold: readonly (readonly [from: number, to: number])[];
  spell(units: readonly Unit[]): { classes: (string | null)[]; unit: number }[];
  /** falscher Laut an Stelle von `unit` */
  respell(unit: Unit, to: string): string[];
  /** Schreibt das Modell einen langen Vokal als eigenes Zeichen nach dem kurzen? Sonst als ein Zeichen. */
  longApart: boolean;
  symbols: ReadonlyMap<string, number>;
}

/** Zeichen von Tajweed-v2 (config.json, "phonemes"); Klasse 0 = Leerlauf. */
const TAJWEED_SYMBOLS = '\u0621\u0628\u062a\u062b\u062c\u062d\u062e\u062f\u0630\u0631\u0632\u0633\u0634\u0635\u0636\u0637\u0638\u0639\u063a\u0641\u0642\u0643\u0644\u0645\u0646\u0647\u0648\u064a\u0627\u06e6\u06e5\u064e\u064f\u0650\u06ea\u0640\u0672\u0687\u06ba\u06fe\u06dc\u0619';
/** Zeichen von Tilawa v6 (stream_manifest.json); '_' = Leerlauf. */
const TILAWA_SYMBOLS = '_ءهعحغخقكجشيضلɫرʀنمتدطسزصثذظفبوŋɱaiuāīū§QTBJD';
const TILAWA_FOLD = [['ɫ', 'ل'], ['ʀ', 'ر'], ['ŋ', 'ن'], ['ɱ', 'م'], ['Q', 'ق'], ['T', 'ط'], ['B', 'ب'], ['J', 'ج'], ['D', 'د']] as const;
const TILAWA_SOUND = new Map<string, string>([
  ...[...'ءهعحغخقكجشيضلرنمتدطسزصثذظفبو'].map((c) => [c, c] as const),
  ['\u064e', 'a'], ['\u064f', 'u'], ['\u0650', 'i'], ['\u06ba', 'ن'], ['\u06fe', 'م'], ['\u0619', 'u'], ['\u06ea', 'i'], ['\u0672', 'a'],
]);
const TILAWA_LONG = new Map([['\u0627', 'ā'], ['\u06e5', 'ū'], ['\u06e6', 'ī']]);

const numbered = (symbols: string, first: number): Map<string, number> => new Map([...symbols].map((c, i) => [c, i + first]));

const SCRIPTS: Record<EarName, Script> = {
  tajweed: {
    blank: 0,
    fold: [],
    symbols: numbered(TAJWEED_SYMBOLS, 1),
    spell: (units) => units.map((u, unit) => ({ classes: new Array<string>(u.count).fill(u.sound), unit })),
    respell: (unit, to) => (to === '' ? [] : LONG.includes(to) ? [unit.sound, to, to] : new Array<string>(unit.count).fill(to)),
    longApart: true,
  },
  tilawa: {
    blank: 0,
    fold: TILAWA_FOLD.map(([a, b]) => [TILAWA_SYMBOLS.indexOf(a), TILAWA_SYMBOLS.indexOf(b)] as const),
    symbols: numbered(TILAWA_SYMBOLS, 0),
    // Langer Vokal = ein Zeichen, Schadda wird nicht geschrieben.
    spell: (units) => {
      const out: { classes: (string | null)[]; unit: number }[] = [];
      units.forEach((u, unit) => {
        const last = out[out.length - 1];
        const long = TILAWA_LONG.get(u.sound);
        if (long !== undefined && last && VOWELS.includes(units[last.unit].sound)) last.classes = [long];
        else {
          const c = TILAWA_SOUND.get(u.sound);
          if (c !== undefined && last?.classes[0] !== c) out.push({ classes: [c], unit });
        }
      });
      return out;
    },
    respell: (_unit, to) => (to === '' ? [] : [TILAWA_LONG.get(to) ?? TILAWA_SOUND.get(to) ?? to]),
    longApart: false,
  },
};

const add = (a: number, b: number): number => Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b)));

function folded(heard: Heard, script: Script): Heard {
  if (script.fold.length === 0) return heard;
  const logProbs = heard.logProbs.slice();
  for (let row = 0; row < logProbs.length; row += heard.classes) {
    for (const [a, b] of script.fold) logProbs[row + b] = add(logProbs[row + a], logProbs[row + b]);
  }
  return { ...heard, logProbs };
}

/** So viele Zeichen links und rechts zählen mit. */
const AROUND = 4;

/** Bewertet alle möglichen Fehler in `words`, die im Ton [from, to) (Rahmen dieses Modells) hintereinander gesagt wurden. */
export async function scoreSlips(ear: EarName, heardRaw: Heard, words: readonly WordSounds[], from = 0, to = heardRaw.frames): Promise<{ slip: SoundSlip; score: number }[]> {
  const script = SCRIPTS[ear];
  const heard = folded(heardRaw, script);
  const units = unitsOf(words);
  const spelled = script.spell(units);
  const classOf = (c: string | null): number => script.symbols.get(c ?? '') ?? script.blank;
  const all: number[] = [];
  const starts = spelled.map((s) => {
    const at = all.length;
    all.push(...s.classes.map(classOf));
    return at;
  });
  starts.push(all.length);
  const places = placeSounds(heard, from, to, all, script.blank);
  if (!places) return [];
  await breathe();
  const out: { slip: SoundSlip; score: number }[] = [];
  spelled.forEach(({ unit }, k) => {
    const own = units[unit];
    for (const { kind, to: other } of slipsAt(units, unit)) {
      // Die Dehnung ist hier ein eigenes Zeichen: Fehlt sie, fällt auch dieses weg.
      const end = starts[kind === 'short' && script.longApart ? k + 2 : k + 1];
      const first = Math.max(0, starts[k] - AROUND);
      const last = Math.min(all.length, end + AROUND);
      const a = first > 0 ? Math.max(from, places[first].from - 1) : Math.max(from, places[0].from - 2);
      const b = Math.min(to, last < all.length ? places[last].from : places[all.length - 1].to + 3);
      if (b <= a) continue;
      const expected = sequenceLog(heard, a, b, all.slice(first, last), script.blank);
      const said = [...all.slice(first, starts[k]), ...script.respell(own, other).map(classOf), ...all.slice(end, last)];
      out.push({ slip: { word: own.word, letter: own.letter, kind, from: own.sound, to: other }, score: sequenceLog(heard, a, b, said, script.blank) - expected });
    }
  });
  return out;
}

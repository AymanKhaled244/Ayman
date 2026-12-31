/**
 * Typische Fehler von Lernenden: Hier darf die App mutiger sein als sonst, weil der Fehler oft vorkommt.
 * Muster und Grenzen stammen aus echten Aufnahmen (Al-Ikhlas von 384 Leuten, von Fachleuten Laut für Laut beschriftet; 4.776
 * Aufnahmen von Lernenden) und aus Fachliteratur zu Al-Fatiha. Messung: tools/model/ears/README.md.
 * Immer nur ein Hinweis („Aussprache prüfen“), nie „falsch“.
 */
import type { RefWord } from '@/types';

import { judge, limitFor, TYPICAL_WEIGHTS, type Judged } from './verdict';

/** Buchstabe → wozu er bei Lernenden wird. Nur diese Richtung: Den umgekehrten Fall (h wie ḥ in ihdinā) hören die Modelle auch bei richtigen Lesern. */
const CONFUSED: Readonly<Record<string, string>> = {
  ص: 'س',
  ض: 'دتظطذ',
  ط: 'ت',
  ظ: 'زذضد',
  ث: 'ستف',
  ذ: 'زدت',
  ح: 'هخ',
  ع: 'ءاح',
  غ: 'خق',
  ق: 'كغخ',
  خ: 'حغ',
};

const FATHA = '\u064e';
const HAMZA = '\u0621';

type Place = Pick<RefWord, 'surah' | 'verse' | 'wordIndex'>;

/** Einzelne Stellen, die oft anders gelesen werden (Buchstabe im Uthmani-Wort, 0 = erster). */
const PLACES: readonly (Place & { letter: number; kind: Judged['slip']['kind']; to: string })[] = [
  // kufuwan: häufigster Wortfehler in Al-Ikhlas ist kufwan, seltener kufu'an oder kufuan. In anderen Lesarten richtig, bei Hafs nicht.
  { surah: 112, verse: 4, wordIndex: 3, letter: 1, kind: 'lost', to: '' },
  { surah: 112, verse: 4, wordIndex: 3, letter: 2, kind: 'gone', to: '' },
  { surah: 112, verse: 4, wordIndex: 3, letter: 2, kind: 'letter', to: HAMZA },
];

const at = (word: Place, place: Place): boolean => word.surah === place.surah && word.verse === place.verse && word.wordIndex === place.wordIndex;

/** So viel niedriger liegt die Grenze bei typischen Fehlern, außer am Wortende vor einer Pause. */
const BOLDER = 2;
/** Muaalem muss den Fehler klar hören, Tilawa darf nicht sehr klar dagegen sein (es neigt fast immer zum richtigen Wort). */
const MUAALEM_CLEAR = 2;
const TILAWA_AGAINST = -12;

/** yalad statt yalid (112:3): Muaalem liegt hier auch bei diesem Fehler oft unter 0, bei richtigen Lesern aber fast immer unter −6. */
const YALID: Place = { surah: 112, verse: 3, wordIndex: 1 };
const saysYalad = ({ slip, opinions }: Judged): boolean =>
  slip.kind === 'vowel' && slip.letter === 1 && slip.to === FATHA && (opinions.muaalem ?? -Infinity) > -5 && (opinions.tajweed ?? -Infinity) > 0;

/** Über 0 = ein typischer Fehler, deutlich genug zu hören für einen Hinweis. */
export function typicalSlip(word: Place, judged: Judged): number {
  const { slip, opinions, atEnd } = judged;
  if (at(word, YALID) && saysYalad(judged)) return 1;
  const known =
    (slip.kind === 'letter' && slip.to !== '' && (CONFUSED[slip.from] ?? '').includes(slip.to)) ||
    PLACES.some((p) => at(word, p) && p.letter === slip.letter && p.kind === slip.kind && p.to === slip.to);
  if (!known || (opinions.muaalem ?? -Infinity) <= MUAALEM_CLEAR || (opinions.tilawa ?? -Infinity) <= TILAWA_AGAINST) return -Infinity;
  return judge(judged, TYPICAL_WEIGHTS) - limitFor(judged) + (atEnd ? 0 : BOLDER);
}

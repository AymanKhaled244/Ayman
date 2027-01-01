/**
 * Woher Rezitationen und Wortzeiten kommen. Jede Quelle ist ein Baustein mit derselben Form; Player, Zwischenspeicher und
 * Hervorhebung kennen nur `RecitationSource`. Wechsel der Quelle: Reihenfolge in `SOURCE_ORDER` ändern, mehr nicht.
 *
 * - mp3quran (https://docs.mp3quran.net, API v4, ohne Schlüssel): Wortzeiten für alle 114 Suren
 * - quranCom (quran.com / QuranicAudio): siehe docs/audio-sources.md
 */
import type { Reciter } from './reciters';
import { parseMp3quranTiming, parseQuranComTiming, type ChapterTiming } from './segments';
import { MP3QURAN_WORDS, QURAN_COM_WORDS, type WordMap } from './wordMap';

export type SourceId = 'mp3quran' | 'quranCom';

/** Hat ein Rezitator mehrere Quellen, gilt die erste aus dieser Liste. Für quran.com zuerst: die beiden tauschen. */
export const SOURCE_ORDER: readonly SourceId[] = ['mp3quran', 'quranCom'];

/** Wo ein Rezitator bei den Quellen zu finden ist. */
export interface SourceRefs {
  mp3quran?: {
    /** dauerhafter Code der Rezitation, z. B. "mahmoud-husary/r1" */
    code: string;
    /** Suren, deren Wortzeiten nicht genau zur Tondatei passen: nur der Vers wird markiert */
    versesOnly?: readonly number[];
  };
  quranCom?: {
    /** Nummer der Rezitation bei quran.com (Wortzeiten) */
    id: number;
    /** Tondatei auf download.quranicaudio.com; {n} = 1, {nnn} = 001 */
    path: string;
  };
}

/** Wie lange Zeitdaten gespeichert bleiben. */
export interface CacheRules {
  /** So lange ohne Nachfragen benutzen */
  freshMs: number;
  /** Danach sofort benutzen und im Hintergrund nachfragen, ob sich etwas geändert hat (0 = nie) */
  staleMs: number;
  /** Ohne Internet höchstens so lange benutzen; älter wird gelöscht */
  keepMs: number;
}

export interface RecitationSource {
  id: SourceId;
  /** Eindeutig je Quelle und Rezitation, für den Zwischenspeicher */
  key: string;
  audioUrl(surah: number): string;
  timingUrl(surah: number): string;
  /** Wirft einen Fehler, wenn die Antwort unbrauchbar ist. */
  parseTiming(json: unknown, surah: number): ChapterTiming;
  /** Von diesen Servern darf eine von der API genannte Tondatei kommen. */
  audioHosts: readonly string[];
  /** Verse, in denen die Quelle Wörter anders zählt als unser Text */
  words: WordMap;
  versesOnly(surah: number): boolean;
  cache: CacheRules;
}

const DAY = 24 * 60 * 60 * 1000;
const pad3 = (n: number): string => String(n).padStart(3, '0');

function checked(surah: number): number {
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) throw new RangeError(`Sure ${surah} gibt es nicht (erlaubt: 1–114).`);
  return surah;
}

function mp3quran({ code, versesOnly = [] }: NonNullable<SourceRefs['mp3quran']>): RecitationSource {
  const key = `mp3quran:${code}`;
  return {
    id: 'mp3quran',
    key,
    audioUrl: (surah) => `https://cdn.mp3quran.net/audio/${code}/${pad3(checked(surah))}.mp3`,
    timingUrl: (surah) => `https://api.mp3quran.net/v4/recitations/${code}/surahs/${checked(surah)}/word-timings`,
    parseTiming: (json, surah) => parseMp3quranTiming(json, surah, key),
    audioHosts: ['cdn.mp3quran.net'],
    words: MP3QURAN_WORDS,
    versesOnly: (surah) => versesOnly.includes(surah),
    // Vorgabe der API: 1 Tag frisch, bis 7 Tage im Hintergrund erneuern. Ohne Internet darf es älter sein.
    cache: { freshMs: DAY, staleMs: 7 * DAY, keepMs: 30 * DAY },
  };
}

function quranCom({ id, path }: NonNullable<SourceRefs['quranCom']>): RecitationSource {
  const key = `quranCom:${id}`;
  return {
    id: 'quranCom',
    key,
    audioUrl: (surah) => `https://download.quranicaudio.com/${path.replace('{nnn}', pad3(checked(surah))).replace('{n}', String(surah))}`,
    // Endpunkt ohne Schlüssel, seit 2026-12-01 „deprecated“. Fällt er weg, läuft der Ton weiter, nur ohne Mitlesen.
    timingUrl: (surah) => `https://api.qurancdn.com/api/qdc/audio/reciters/${id}/audio_files?chapter=${checked(surah)}&segments=true`,
    parseTiming: (json, surah) => parseQuranComTiming(json, surah, key),
    audioHosts: ['download.quranicaudio.com'],
    words: QURAN_COM_WORDS,
    versesOnly: () => false,
    // Bedingungen der Quran Foundation: Inhalte höchstens 1 Woche speichern.
    cache: { freshMs: 7 * DAY, staleMs: 0, keepMs: 7 * DAY },
  };
}

/** Die Quelle, aus der dieser Rezitator gespielt wird. */
export function sourceFor(reciter: Pick<Reciter, 'id' | 'refs'>, order: readonly SourceId[] = SOURCE_ORDER): RecitationSource {
  const { refs } = reciter;
  for (const id of order) {
    if (id === 'mp3quran' && refs.mp3quran) return mp3quran(refs.mp3quran);
    if (id === 'quranCom' && refs.quranCom) return quranCom(refs.quranCom);
  }
  throw new Error(`Rezitator ${reciter.id} hat keine Quelle.`);
}

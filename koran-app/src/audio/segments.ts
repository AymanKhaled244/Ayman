/**
 * Zeitmarken einer Rezitation: einlesen, prüfen und schnell nachschlagen, welches Wort
 * gerade erklingt. Rein, ohne React/Native – mit Jest testbar.
 *
 * mp3quran (v4):
 *   { data: { surah, words: [[ayah, position, startMs, endMs, occurrence], …], estimated: [Index, …] } }
 * quran.com:
 *   qdc: { audio_files: [{ audio_url, duration, verse_timings: [{ verse_key, timestamp_from,
 *          timestamp_to, segments: [[position, startMs, endMs], …] }] }] }
 *   v4:  { audio_file: { audio_url, timestamps: [ …gleiches Format… ] } }
 * Segmente enthalten teils Müll ([1], [2] ohne Zeiten) und Wiederholungen (der Scheich
 * wiederholt Wörter → Positionen springen zurück). Beides wird hier abgefangen.
 */
import { QURAN_COM_WORDS, sourceToOurRange, sourceWordCount, type WordMap, type WordRange } from './wordMap';

export interface WordSegment {
  /** Quell-Position im Vers, 1-basiert */
  position: number;
  startMs: number;
  endMs: number;
}

export interface VerseTiming {
  verse: number;
  fromMs: number;
  toMs: number;
  /** Nach Startzeit sortiert, nur gültige Segmente */
  segments: WordSegment[];
}

export interface ChapterTiming {
  surah: number;
  /** `RecitationSource.key` */
  recitation: string;
  /** Audio-Datei, zu der die Zeitmarken gehören */
  audioUrl: string | null;
  /** Nach Vers sortiert */
  verses: VerseTiming[];
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseSegments(raw: unknown): WordSegment[] {
  if (!Array.isArray(raw)) return [];
  const out: WordSegment[] = [];
  for (const s of raw) {
    if (!Array.isArray(s) || s.length < 3) continue;
    const position = num(s[0]);
    const startMs = num(s[1]);
    const endMs = num(s[2]);
    if (position === null || startMs === null || endMs === null) continue;
    if (!Number.isInteger(position) || position < 1 || startMs < 0 || endMs <= startMs) continue;
    out.push({ position, startMs, endMs });
  }
  // stabil nach Startzeit
  return out.map((s, i) => ({ s, i })).sort((a, b) => a.s.startMs - b.s.startMs || a.i - b.i).map((x) => x.s);
}

/**
 * Liest die Antwort von quran.com. Wirft einen Fehler, wenn die Daten unbrauchbar sind
 * (falsche Sure, keine Verse).
 */
export function parseQuranComTiming(json: unknown, surah: number, recitation: string): ChapterTiming {
  const root = (json ?? {}) as Record<string, unknown>;
  let file: Record<string, unknown> | undefined;
  if (Array.isArray(root.audio_files)) file = root.audio_files[0] as Record<string, unknown> | undefined;
  else if (root.audio_file && typeof root.audio_file === 'object') file = root.audio_file as Record<string, unknown>;
  if (!file) throw new Error('Zeitmarken: keine Audiodatei in der Antwort');
  const chapterId = num(file.chapter_id);
  if (chapterId !== null && chapterId !== surah) throw new Error(`Zeitmarken: falsche Sure (${chapterId} statt ${surah})`);
  const rawVerses = (Array.isArray(file.verse_timings) ? file.verse_timings : file.timestamps) as unknown;
  if (!Array.isArray(rawVerses)) throw new Error('Zeitmarken: keine Verse in der Antwort');

  const verses: VerseTiming[] = [];
  for (const v of rawVerses as Record<string, unknown>[]) {
    if (!v || typeof v !== 'object') continue;
    const m = /^(\d+):(\d+)$/.exec(String(v.verse_key ?? ''));
    if (!m || Number(m[1]) !== surah) continue;
    const fromMs = num(v.timestamp_from);
    const toMs = num(v.timestamp_to);
    if (fromMs === null || toMs === null || toMs < fromMs) continue;
    verses.push({ verse: Number(m[2]), fromMs, toMs, segments: parseSegments(v.segments) });
  }
  if (verses.length === 0) throw new Error('Zeitmarken: keine gültigen Verse');
  verses.sort((a, b) => a.verse - b.verse);
  const audioUrl = typeof file.audio_url === 'string' ? file.audio_url : null;
  return { surah, recitation, audioUrl, verses };
}

/**
 * Liest die Wortzeiten von mp3quran. Wiederholte Wörter kommen mehrfach vor und bleiben. Nur geschätzte Zeiten fallen weg:
 * lieber kein Wort markieren als ein falsches.
 */
export function parseMp3quranTiming(json: unknown, surah: number, recitation: string): ChapterTiming {
  const data = (json as { data?: { surah?: unknown; words?: unknown; estimated?: unknown } } | null)?.data;
  if (!data || !Array.isArray(data.words)) throw new Error('Wortzeiten: keine Wörter in der Antwort');
  if (data.surah !== surah) throw new Error(`Wortzeiten: falsche Sure (${String(data.surah)} statt ${surah})`);
  const guessed = new Set(Array.isArray(data.estimated) ? data.estimated : []);
  const byVerse = new Map<number, unknown[]>();
  data.words.forEach((entry, i) => {
    if (!Array.isArray(entry) || guessed.has(i)) return;
    const [verse, position, startMs, endMs] = entry as unknown[];
    if (num(verse) === null || !Number.isInteger(verse) || (verse as number) < 1) return;
    const list = byVerse.get(verse as number) ?? [];
    byVerse.set(verse as number, list);
    list.push([position, startMs, endMs]);
  });
  const verses: VerseTiming[] = [];
  for (const [verse, raw] of byVerse) {
    const segments = parseSegments(raw);
    if (segments.length === 0) continue;
    verses.push({ verse, fromMs: segments[0].startMs, toMs: segments.reduce((end, s) => Math.max(end, s.endMs), 0), segments });
  }
  if (verses.length === 0) throw new Error('Wortzeiten: keine gültigen Verse');
  verses.sort((a, b) => a.verse - b.verse);
  // Zwischen zwei Versen gehen Laute ineinander über: Der Vers endet, wo der nächste beginnt.
  verses.forEach((v, i) => {
    const next = verses[i + 1];
    if (next && next.fromMs > v.fromMs && next.fromMs < v.toMs) v.toMs = next.fromMs;
  });
  return { surah, recitation, audioUrl: null, verses };
}

// ---------------------------------------------------------------------------
// Zeitleiste: alle Wort-Segmente der Sure flach nach Startzeit
// ---------------------------------------------------------------------------

export interface TimelineEntry {
  startMs: number;
  endMs: number;
  verse: number;
  /** Quell-Position, 1-basiert */
  position: number;
}

export interface Timeline {
  surah: number;
  entries: TimelineEntry[];
  verses: VerseTiming[];
  /** Verse, in denen Wort-Hervorhebung unsicher ist → nur Vers hervorheben. */
  verseOnly: ReadonlySet<number>;
  words: WordMap;
}

export interface TimelineOptions {
  /** Wortzählung der Quelle */
  words?: WordMap;
  /** In dieser Sure nie einzelne Wörter markieren */
  versesOnly?: boolean;
}

/**
 * Baut die Zeitleiste. `wordCounts(verse)` = Anzahl unserer Wörter im Vers
 * (aus `getRefWords`). Ein Vers wird „nur Vers“, wenn eine Segment-Position größer ist als die
 * Wortzahl der Quelle laut Ausnahmeliste, oder wenn er gar keine Segmente hat.
 */
export function buildTimeline(
  timing: ChapterTiming,
  wordCounts: (verse: number) => number,
  { words = QURAN_COM_WORDS, versesOnly = false }: TimelineOptions = {},
): Timeline {
  const entries: TimelineEntry[] = [];
  const verseOnly = new Set<number>();
  for (const v of timing.verses) {
    const ours = wordCounts(v.verse);
    const expected = sourceWordCount(timing.surah, v.verse, ours, words);
    if (versesOnly || v.segments.length === 0 || ours <= 0 || v.segments.some((s) => s.position > expected)) {
      verseOnly.add(v.verse);
    }
    for (const s of v.segments) entries.push({ startMs: s.startMs, endMs: s.endMs, verse: v.verse, position: s.position });
  }
  entries.sort((a, b) => a.startMs - b.startMs);
  return { surah: timing.surah, entries, verses: timing.verses, verseOnly, words };
}

/** Index des letzten Elements mit `start(el) <= t`, sonst -1 (binäre Suche). */
function lastStartingAtOrBefore<T>(list: readonly T[], t: number, start: (el: T) => number): number {
  let lo = 0;
  let hi = list.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (start(list[mid]) <= t) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

/** Wie lange ein Wort nach seinem Ende noch hervorgehoben bleibt (Atempause), in ms. */
export const WORD_HOLD_MS = 350;

/**
 * Welches Wort-Segment klingt bei `positionMs`? Binäre Suche, O(log n).
 * Zwischen zwei Wörtern bleibt das vorige bis `WORD_HOLD_MS` nach seinem Ende stehen.
 */
export function currentWordAt(
  entries: readonly TimelineEntry[],
  positionMs: number,
  holdMs: number = WORD_HOLD_MS,
): TimelineEntry | null {
  if (!Number.isFinite(positionMs)) return null;
  const i = lastStartingAtOrBefore(entries, positionMs, (e) => e.startMs);
  if (i < 0) return null;
  const e = entries[i];
  if (positionMs < e.endMs + holdMs) return e;
  // Selten überlappen Segmente (langes Wort, darin ein kurzes): ein paar Einträge zurückschauen.
  for (let k = i - 1; k >= 0 && k >= i - OVERLAP_LOOKBACK; k--) {
    if (positionMs < entries[k].endMs) return entries[k];
  }
  return null;
}

/** Wie weit `currentWordAt` bei überlappenden Segmenten zurückschaut. */
const OVERLAP_LOOKBACK = 32;

/** Welcher Vers läuft bei `positionMs`? (Zwischen Versen: der zuletzt begonnene.) */
export function currentVerseAt(verses: readonly VerseTiming[], positionMs: number): number | null {
  if (!Number.isFinite(positionMs)) return null;
  const i = lastStartingAtOrBefore(verses, positionMs, (v) => v.fromMs);
  if (i < 0) return verses.length > 0 && positionMs >= 0 ? verses[0].verse : null;
  return verses[i].verse;
}

export interface Highlight {
  verse: number;
  /** Hervorgehobene Wörter (unsere wordIndex-Werte), `null` = nur den Vers */
  words: WordRange | null;
}

/**
 * Was soll bei `positionMs` hervorgehoben werden? Verbindet Vers- und Wort-Suche und rechnet
 * die Quell-Position auf unsere Wörter um. Nie ein Wort, wenn die Zuordnung unsicher ist.
 */
export function highlightAt(timeline: Timeline, positionMs: number, wordCounts: (verse: number) => number): Highlight | null {
  let verse = currentVerseAt(timeline.verses, positionMs);
  if (verse === null) return null;
  const entry = currentWordAt(timeline.entries, positionMs);
  // Das erste Wort eines Verses beginnt manchmal ein paar ms vor dem Vers selbst.
  if (entry && entry.verse > verse && positionMs >= entry.startMs) verse = entry.verse;
  if (!entry || entry.verse !== verse || timeline.verseOnly.has(verse)) return { verse, words: null };
  const words = sourceToOurRange(timeline.surah, verse, entry.position, wordCounts(verse), timeline.words);
  return { verse, words };
}

export function sameHighlight(a: Highlight | null, b: Highlight | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.verse !== b.verse) return false;
  if (a.words === b.words) return true;
  if (!a.words || !b.words) return false;
  return a.words[0] === b.words[0] && a.words[1] === b.words[1];
}

/** Startzeit eines Verses (zum Springen), `null` wenn unbekannt. */
export function verseStartMs(timing: Pick<ChapterTiming, 'verses'>, verse: number): number | null {
  return timing.verses.find((v) => v.verse === verse)?.fromMs ?? null;
}

/** Zeitfenster eines Verses [von, bis) – für „Vers wiederholen“. */
export function verseWindow(timing: Pick<ChapterTiming, 'verses'>, verse: number): { fromMs: number; toMs: number } | null {
  const v = timing.verses.find((x) => x.verse === verse);
  return v ? { fromMs: v.fromMs, toMs: v.toMs } : null;
}

/**
 * Abschnitt eines einzelnen Wortes in der Rezitation (erstes Vorkommen), z. B. als Ersatz,
 * wenn es keine Einzel-Aufnahme gibt.
 */
export function wordSegmentFor(timing: Pick<ChapterTiming, 'verses'>, verse: number, position: number): WordSegment | null {
  const v = timing.verses.find((x) => x.verse === verse);
  return v?.segments.find((s) => s.position === position) ?? null;
}

/** Kompakte Form zum Speichern (spart ~60 % gegenüber dem Roh-JSON). */
export interface StoredTiming {
  v: 2;
  s: number;
  /** `RecitationSource.key` */
  q: string;
  u: string | null;
  /** [vers, von, bis, [pos, start, ende, pos, start, ende, …]] */
  d: [number, number, number, number[]][];
}

export function compactTiming(t: ChapterTiming): StoredTiming {
  return {
    v: 2,
    s: t.surah,
    q: t.recitation,
    u: t.audioUrl,
    d: t.verses.map((v) => [v.verse, v.fromMs, v.toMs, v.segments.flatMap((s) => [s.position, s.startMs, s.endMs])]),
  };
}

export function expandTiming(raw: unknown): ChapterTiming | null {
  const o = raw as StoredTiming | null;
  if (!o || o.v !== 2 || typeof o.s !== 'number' || typeof o.q !== 'string' || !Array.isArray(o.d)) return null;
  const verses: VerseTiming[] = [];
  for (const row of o.d) {
    if (!Array.isArray(row) || row.length !== 4 || !Array.isArray(row[3])) return null;
    const [verse, fromMs, toMs, flat] = row;
    const segments: WordSegment[] = [];
    for (let i = 0; i + 2 < flat.length; i += 3) segments.push({ position: flat[i], startMs: flat[i + 1], endMs: flat[i + 2] });
    verses.push({ verse, fromMs, toMs, segments });
  }
  return { surah: o.s, recitation: o.q, audioUrl: typeof o.u === 'string' ? o.u : null, verses };
}

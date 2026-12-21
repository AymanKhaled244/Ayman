/** AsyncStorage-Schlüssel für den Lernfortschritt. */
export const PROGRESS_KEY = 'progress.v1';

/** Gelernte Verse je Sure: { "2": [1, 2, 255] } – Verse aufsteigend, ohne Duplikate. */
export type LearnedMap = Record<string, number[]>;

export interface Position {
  surah: number;
  verse: number;
}

export interface ProgressData {
  learned: LearnedMap;
  lastPosition: Position | null;
}

export const EMPTY_PROGRESS: ProgressData = { learned: {}, lastPosition: null };

function isPositiveInt(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n > 0;
}

function isValidSurah(n: unknown): n is number {
  return isPositiveInt(n) && n <= 114;
}

export function isLearnedIn(map: LearnedMap, surah: number, verse: number): boolean {
  const list = map[String(surah)];
  return !!list && list.includes(verse);
}

export function addLearned(map: LearnedMap, surah: number, verse: number): LearnedMap {
  if (!isValidSurah(surah) || !isPositiveInt(verse)) return map;
  const key = String(surah);
  const list = map[key] ?? [];
  if (list.includes(verse)) return map;
  const next = [...list, verse].sort((a, b) => a - b);
  return { ...map, [key]: next };
}

export function removeLearned(map: LearnedMap, surah: number, verse: number): LearnedMap {
  const key = String(surah);
  const list = map[key];
  if (!list || !list.includes(verse)) return map;
  const next = list.filter((v) => v !== verse);
  const copy = { ...map };
  if (next.length === 0) delete copy[key];
  else copy[key] = next;
  return copy;
}

export function countLearned(map: LearnedMap, surah: number): number {
  return map[String(surah)]?.length ?? 0;
}

/** Liest gespeicherten Fortschritt robust ein; kaputte Einträge werden verworfen. */
export function parseProgress(raw: string | null | undefined): ProgressData {
  if (!raw) return { learned: {}, lastPosition: null };
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object') return { learned: {}, lastPosition: null };
    const obj = data as Record<string, unknown>;
    const learned: LearnedMap = {};
    if (obj.learned && typeof obj.learned === 'object') {
      for (const [key, value] of Object.entries(obj.learned as Record<string, unknown>)) {
        const surah = Number(key);
        if (!isValidSurah(surah) || !Array.isArray(value)) continue;
        const verses = Array.from(new Set(value.filter(isPositiveInt))).sort((a, b) => a - b);
        if (verses.length > 0) learned[String(surah)] = verses;
      }
    }
    let lastPosition: Position | null = null;
    const lp = obj.lastPosition as Record<string, unknown> | null | undefined;
    if (lp && typeof lp === 'object' && isValidSurah(lp.surah) && isPositiveInt(lp.verse)) {
      lastPosition = { surah: lp.surah, verse: lp.verse };
    }
    return { learned, lastPosition };
  } catch {
    return { learned: {}, lastPosition: null };
  }
}

export function serializeProgress(data: ProgressData): string {
  return JSON.stringify({ learned: data.learned, lastPosition: data.lastPosition });
}

/** Liste der gespeicherten Aufnahmen: reine Funktionen, ohne Gerät testbar. */
import type { Mistake, ResultSummaryData } from '@/state/recitationSession';
import type { TimeSpan } from '@/types';

/** Eine markierte Stelle und wo sie in der Aufnahme zu hören ist. Das Wort selbst steht im Koran-Text. */
export interface SavedMistake extends TimeSpan {
  kind: Mistake['kind'] | 'unsure';
  verse: number;
  wordIndex: number;
  heard?: string;
}

export interface Recording {
  id: string;
  /** Zeitpunkt der Aufnahme, ms seit 1970. */
  createdAt: number;
  surah: number;
  fromVerse: number;
  toVerse: number;
  seconds: number;
  correct: number;
  recited: number;
  /** Dateiname im Aufnahmen-Ordner (nie der volle Pfad, der ändert sich auf iOS). */
  file: string;
  /** Markierte Stellen in der Reihenfolge des Textes; fehlt bei älteren Aufnahmen. */
  mistakes?: SavedMistake[];
}

export const RECORDINGS_KEY = 'recordings.v1';

export function addRecording(list: readonly Recording[], entry: Recording): Recording[] {
  return [entry, ...list].sort((a, b) => b.createdAt - a.createdAt);
}

export function removeRecording(list: readonly Recording[], id: string): Recording[] {
  return list.filter((r) => r.id !== id);
}

/** Alle markierten Stellen, die in der Aufnahme zu hören sind. */
export function savedMistakes({ mistakes, unsure }: ResultSummaryData): SavedMistake[] {
  return [...mistakes, ...unsure.map((w) => ({ ...w, kind: 'unsure' as const, heard: undefined }))]
    .flatMap(({ kind, verse, wordIndex, heard, clip }) => (clip ? [{ kind, verse, wordIndex, ...(heard ? { heard } : null), ...clip }] : []))
    .sort((a, b) => a.verse - b.verse || a.wordIndex - b.wordIndex);
}

const KINDS: readonly unknown[] = ['wrong', 'vowel', 'missing', 'verse', 'unsure'] satisfies SavedMistake['kind'][];
const MISTAKE_NUMBERS = ['verse', 'wordIndex', 'startMs', 'endMs'] as const;

function isSavedMistake(value: unknown): value is SavedMistake {
  if (!value || typeof value !== 'object') return false;
  const m = value as Record<string, unknown>;
  return KINDS.includes(m.kind) && MISTAKE_NUMBERS.every((k) => Number.isFinite(m[k])) && (m.heard === undefined || typeof m.heard === 'string');
}

const NUMBERS = ['createdAt', 'surah', 'fromVerse', 'toVerse', 'seconds', 'correct', 'recited'] as const;

function isRecording(value: unknown): value is Recording {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.file !== 'string') return false;
  if (!NUMBERS.every((k) => Number.isFinite(r[k]))) return false;
  return (r.surah as number) >= 1 && (r.surah as number) <= 114;
}

/** Eine kaputte Fehlerliste kostet nicht die ganze Aufnahme. */
function withValidMistakes({ mistakes, ...entry }: Recording): Recording {
  return Array.isArray(mistakes) ? { ...entry, mistakes: mistakes.filter(isSavedMistake) } : entry;
}

/** Liest die gespeicherte Liste; kaputte Einträge fallen weg. */
export function parseRecordings(raw: string | null | undefined): Recording[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    return Array.isArray(data) ? data.filter(isRecording).map(withValidMistakes) : [];
  } catch {
    return [];
  }
}

export function formatRecording(r: Recording, surahName: string): { title: string; detail: string } {
  const verses = r.fromVerse === r.toVerse ? `Vers ${r.fromVerse}` : `Vers ${r.fromVerse}–${r.toVerse}`;
  const s = Math.round(r.seconds);
  return {
    title: `${surahName} · ${verses}`,
    detail: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} · ${r.correct} von ${r.recited} richtig`,
  };
}

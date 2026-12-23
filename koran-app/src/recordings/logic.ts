/** Liste der gespeicherten Aufnahmen: reine Funktionen, ohne Gerät testbar. */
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
}

export const RECORDINGS_KEY = 'recordings.v1';

export function addRecording(list: readonly Recording[], entry: Recording): Recording[] {
  return [entry, ...list].sort((a, b) => b.createdAt - a.createdAt);
}

export function removeRecording(list: readonly Recording[], id: string): Recording[] {
  return list.filter((r) => r.id !== id);
}

const NUMBERS = ['createdAt', 'surah', 'fromVerse', 'toVerse', 'seconds', 'correct', 'recited'] as const;

function isRecording(value: unknown): value is Recording {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.file !== 'string') return false;
  if (!NUMBERS.every((k) => Number.isFinite(r[k]))) return false;
  return (r.surah as number) >= 1 && (r.surah as number) <= 114;
}

/** Liest die gespeicherte Liste; kaputte Einträge fallen weg. */
export function parseRecordings(raw: string | null | undefined): Recording[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    return Array.isArray(data) ? data.filter(isRecording) : [];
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

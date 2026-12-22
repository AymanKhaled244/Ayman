/**
 * Adressen für Audio und Zeitmarken – an einer Stelle, damit ein Wechsel der Quelle
 * (z. B. auf einen eigenen Proxy für die neue Quran-Foundation-API) nur hier passiert.
 * Siehe docs/audio-sources.md.
 */
import type { Reciter } from './reciters';
import { wordAudioNumber } from './wordMap';

/** Wort-für-Wort-Audio (quran.com). */
export const WORD_AUDIO_BASE = 'https://audio.qurancdn.com/wbw';
/** Ganze Suren je Rezitator (QuranicAudio). */
export const CHAPTER_AUDIO_BASE = 'https://download.quranicaudio.com';
/**
 * Zeitmarken (Vers + Wort) je Rezitator und Sure. Legacy-Endpunkt von quran.com ohne
 * Schlüssel – seit 2026-12-01 als „deprecated“ markiert, aber erreichbar. Fällt er weg,
 * läuft die Rezitation weiter, nur ohne Mitlesen.
 */
export const TIMING_API_BASE = 'https://api.qurancdn.com/api/qdc';

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

function assertSurah(surah: number): void {
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) {
    throw new RangeError(`Sure ${surah} gibt es nicht (erlaubt: 1–114).`);
  }
}

/** Ganze Sure, z. B. https://download.quranicaudio.com/qdc/mishari_al_afasy/murattal/1.mp3 */
export function chapterAudioUrl(reciter: Reciter, surah: number): string {
  assertSurah(surah);
  return `${CHAPTER_AUDIO_BASE}/${reciter.audioPath}/${surah}.mp3`;
}

/** Zeitmarken-JSON einer Sure für einen Rezitator. */
export function timingUrl(reciter: Reciter, surah: number): string {
  assertSurah(surah);
  return `${TIMING_API_BASE}/audio/reciters/${reciter.qdcId}/audio_files?chapter=${surah}&segments=true`;
}

/** Wort-Audio aus Datei-Nummer, z. B. 1, 1, 1 → …/wbw/001_001_001.mp3 */
export function wordAudioUrlFromNumber(surah: number, verse: number, fileNumber: number): string {
  assertSurah(surah);
  return `${WORD_AUDIO_BASE}/${pad3(surah)}_${pad3(verse)}_${pad3(fileNumber)}.mp3`;
}

/**
 * Wort-Audio für unser Wort (RefWord). `null`, wenn es keine Einzel-Aufnahme gibt
 * (dann z. B. den Abschnitt aus der Rezitation spielen oder einen Hinweis zeigen).
 */
export function wordAudioUrl(surah: number, verse: number, wordIndex: number): string | null {
  const n = wordAudioNumber(surah, verse, wordIndex);
  return n === null ? null : wordAudioUrlFromNumber(surah, verse, n);
}

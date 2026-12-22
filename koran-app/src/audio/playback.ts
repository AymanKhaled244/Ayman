/**
 * Reine Hilfsfunktionen für die Wiedergabe (ohne expo-audio), damit die Hooks dünn bleiben.
 */
import { getRefWords } from '@/quran';

import type { Reciter } from './reciters';
import type { ChapterTiming } from './segments';
import { chapterAudioUrl } from './urls';

/** Hosts, von denen ganze Suren gestreamt werden dürfen (siehe docs/audio-sources.md). */
const AUDIO_HOSTS = ['download.quranicaudio.com'];

/**
 * Welche Audiodatei spielen? Die Zeitmarken gehören zu einer bestimmten Datei; liefert die API
 * eine andere (aber vertrauenswürdige) Adresse als unsere, nehmen wir ihre – sonst unsere.
 */
export function pickAudioUrl(reciter: Reciter, surah: number, timing: ChapterTiming | null): string {
  const ours = chapterAudioUrl(reciter, surah);
  const theirs = timing?.audioUrl;
  if (!theirs || theirs === ours) return ours;
  const m = /^https:\/\/([^/]+)\//.exec(theirs);
  return m && AUDIO_HOSTS.includes(m[1]) ? theirs : ours;
}

/** Anzahl unserer Wörter je Vers einer Sure: Index 0 = Vers 1. */
export function verseWordCounts(surah: number): number[] {
  const counts: number[] = [];
  for (const w of getRefWords(surah, 1, Infinity)) counts[w.verse - 1] = (counts[w.verse - 1] ?? 0) + 1;
  return counts;
}

/** Abstand vor dem Versende, ab dem „Vers wiederholen“ zurückspringt (Status kommt alle ~100 ms). */
export const REPEAT_LEAD_MS = 120;

/**
 * „Vers wiederholen“: Wohin springen? `null` = weiterlaufen lassen.
 * Springt zurück, sobald das Versende (fast) erreicht oder überschritten ist.
 */
export function repeatSeekTarget(window: { fromMs: number; toMs: number } | null, positionMs: number): number | null {
  if (!window || !Number.isFinite(positionMs)) return null;
  if (positionMs >= window.toMs - REPEAT_LEAD_MS) return window.fromMs;
  return null;
}

/** Erlaubte Geschwindigkeiten (ruhig: langsamer zum Mitsprechen). */
export const PLAYBACK_RATES = [0.75, 1, 1.25] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

export function nextRate(rate: number): PlaybackRate {
  const i = PLAYBACK_RATES.indexOf(rate as PlaybackRate);
  return PLAYBACK_RATES[(i + 1) % PLAYBACK_RATES.length];
}

/** 0.75 → "0,75×" */
export function formatRate(rate: number): string {
  return `${String(rate).replace('.', ',')}×`;
}

/** Liegt Wort `wordIndex` im hervorgehobenen Bereich? (Für VerseText.) */
export function isWordInRange(range: readonly [number, number] | null | undefined, wordIndex: number): boolean {
  return !!range && wordIndex >= range[0] && wordIndex <= range[1];
}

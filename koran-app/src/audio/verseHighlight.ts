/**
 * Reine Helfer für Hervorhebung und Antippen in der Versliste (ohne expo-audio, testbar).
 *
 * Wichtig für lange Suren: Jede Zeile bekommt nur dann neue Werte, wenn sie selbst betroffen ist.
 * Alle anderen Zeilen bekommen `null` – und der `memo`-Vergleich spart ihnen das Neuzeichnen.
 */
import type { Highlight } from './segments';

export type WordRangeTuple = readonly [number, number];

/** Gleicher Wort-Bereich? (Für `memo`-Vergleiche – neue Tupel mit gleichen Werten zählen als gleich.) */
export function sameRange(a: WordRangeTuple | null | undefined, b: WordRangeTuple | null | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return !a && !b;
  return a[0] === b[0] && a[1] === b[1];
}

/** Gerade rezitierte Wörter dieses Verses (Mitlesen), sonst `null`. */
export function activeWordsFor(highlight: Highlight | null | undefined, verse: number): WordRangeTuple | null {
  if (!highlight || highlight.verse !== verse || !highlight.words) return null;
  return highlight.words;
}

/** Schlüssel des klingenden Wortes, wie `useWordAudio().playingKey` ihn liefert. */
export function wordAudioKey(verse: number, wordIndex: number): string {
  return `${verse}:${wordIndex}`;
}

/** Index des gerade per Antippen klingenden Wortes in diesem Vers, sonst `null`. */
export function soundingWordFor(playingKey: string | null | undefined, verse: number): number | null {
  if (!playingKey) return null;
  const sep = playingKey.indexOf(':');
  if (sep < 0 || playingKey.slice(0, sep) !== String(verse)) return null;
  const i = Number(playingKey.slice(sep + 1));
  return Number.isInteger(i) && i >= 0 ? i : null;
}

/** So lange nach eigenem Scrollen nicht automatisch mitscrollen (ms). */
export const FOLLOW_PAUSE_AFTER_SCROLL_MS = 5000;

/**
 * Beim Mitlesen zum aktiven Vers scrollen? Nur während der Wiedergabe und nicht, wenn
 * der Nutzer gerade selbst gescrollt hat.
 */
export function shouldFollowVerse(
  playing: boolean,
  lastManualScrollAt: number,
  now: number,
  pauseMs = FOLLOW_PAUSE_AFTER_SCROLL_MS,
): boolean {
  return playing && now - lastManualScrollAt >= pauseMs;
}

/**
 * Muss für den aktiven Vers gescrollt werden? Nicht, solange er bequem im Bild ist – erst wenn er
 * oberhalb liegt oder der letzte sichtbare ist (dort verdeckt ihn sonst bald das Dock).
 * `visible` = [erster, letzter] gut sichtbarer Vers, `null` = unbekannt (dann scrollen).
 */
export function verseNeedsScroll(verse: number, visible: readonly [number, number] | null): boolean {
  if (!visible) return true;
  return verse < visible[0] || verse >= visible[1];
}

/** Ist der Vers gar nicht (gut) sichtbar? Dann auch mitten im Vers nachscrollen (z. B. nach ungenauem Sprung). */
export function verseOutOfView(verse: number, visible: readonly [number, number] | null): boolean {
  if (!visible) return true;
  return verse < visible[0] || verse > visible[1];
}

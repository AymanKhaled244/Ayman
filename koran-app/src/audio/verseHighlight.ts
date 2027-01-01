/** Reine Helfer für Hervorhebung und Antippen (ohne expo-audio, testbar). */
export type WordRangeTuple = readonly [number, number];

/** Gleicher Wort-Bereich? (Für `memo`-Vergleiche – neue Tupel mit gleichen Werten zählen als gleich.) */
export function sameRange(a: WordRangeTuple | null | undefined, b: WordRangeTuple | null | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return !a && !b;
  return a[0] === b[0] && a[1] === b[1];
}

/** Schlüssel des klingenden Wortes, wie `useWordAudio().playingKey` ihn liefert. */
export function wordAudioKey(verse: number, wordIndex: number): string {
  return `${verse}:${wordIndex}`;
}

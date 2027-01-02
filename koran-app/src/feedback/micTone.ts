/** Nur im Browser nötig (`micTone.web.ts`): In der App spielt expo-audio die Töne auch während der Aufnahme. */
export function playThroughMic(_asset: number): boolean {
  return false;
}

export function setMicContext(_context: unknown): void {}

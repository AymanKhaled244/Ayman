/** Die laufende Aufnahme, damit `liveAudio.web.ts` sie lesen kann, ohne dass es schon eine Datei gibt. */
let running: { uri: string; parts: readonly Int16Array[] } | null = null;

export function setRunning(next: typeof running): void {
  running = next;
}

export function runningParts(uri: string): readonly Int16Array[] | null {
  return running?.uri === uri ? running.parts : null;
}

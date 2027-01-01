/** Web-Fassung: Die Erkennung läuft im Browser, wenn er Mikrofon, Worker und WebAssembly kann (iPhone ab iOS 16.4). */
const MESSAGE = 'Dieser Browser kann nicht zuhören. Öffne die App in Safari (ab iOS 16.4) oder Chrome. Lesen, Anhören und Auswendiglernen gehen trotzdem.';

const supported =
  typeof window !== 'undefined' &&
  typeof WebAssembly !== 'undefined' &&
  typeof Worker !== 'undefined' &&
  typeof AudioWorkletNode !== 'undefined' &&
  !!navigator.mediaDevices?.getUserMedia;

export const UNSUPPORTED_MESSAGES = { web: MESSAGE } as const;

export function isSpeechSupported(): boolean {
  return supported;
}

export function unsupportedReason(): string {
  return supported ? '' : MESSAGE;
}

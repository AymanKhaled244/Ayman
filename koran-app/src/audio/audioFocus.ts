/**
 * Wer darf gerade abspielen? Ein kleiner, modulweiter Schiedsrichter (rein, testbar):
 *
 * - Während einer Aufnahme (Üben/Auswendig) wird nichts abgespielt. Der Bildschirm meldet das
 *   mit `setRecordingActive(true)`; laufende Wiedergabe wird dabei sofort angehalten.
 * - Rezitation, Wort-Audio und die eigene Aufnahme schließen sich gegenseitig aus: wer startet, stoppt den anderen.
 *
 * Die sanften Fehler-Töne (src/feedback/cues.ts) laufen bewusst außerhalb davon.
 */

export type AudioOwner = 'recitation' | 'word' | 'own';

interface Holder {
  owner: AudioOwner;
  stop: () => void;
}

let holder: Holder | null = null;
let recording = false;
const listeners = new Set<(recording: boolean) => void>();

function safeStop(h: Holder | null): void {
  try {
    h?.stop();
  } catch {
    // Stoppen darf nie werfen
  }
}

/**
 * Wiedergabe anmelden. `false` = gerade wird aufgenommen, nicht abspielen.
 * `stop` wird aufgerufen, wenn jemand anderes übernimmt oder eine Aufnahme beginnt.
 */
export function claimAudio(owner: AudioOwner, stop: () => void): boolean {
  if (recording) return false;
  if (holder && holder.stop !== stop) safeStop(holder);
  holder = { owner, stop };
  return true;
}

/** Wiedergabe abmelden (nur, wenn `stop` noch der aktuelle Halter ist). */
export function releaseAudio(stop: () => void): void {
  if (holder?.stop === stop) holder = null;
}

export function currentAudioOwner(): AudioOwner | null {
  return holder?.owner ?? null;
}

/** Vom Bildschirm melden, ob gerade aufgenommen wird (Phase starting/recording/transcribing). */
export function setRecordingActive(active: boolean): void {
  if (active === recording) return;
  recording = active;
  if (active) {
    const h = holder;
    holder = null;
    safeStop(h);
  }
  for (const l of listeners) l(active);
}

export function isRecordingActive(): boolean {
  return recording;
}

export function subscribeRecording(listener: (recording: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Nur für Tests. */
export function resetAudioFocus(): void {
  holder = null;
  recording = false;
  listeners.clear();
}

/**
 * Audio-Sitzung für die Wiedergabe von Rezitationen und Wort-Audio (expo-audio, SDK 58).
 *
 * - playsInSilentMode: true – Koran-Audio ist bewusst gestartet, soll also auch bei
 *   Stummschalter hörbar sein (wie Musik-Apps).
 * - Rezitation: interruptionMode 'doNotMix' (andere Musik pausiert; nötig für die Sperrbildschirm-
 *   Steuerung) und shouldPlayInBackground: true (läuft bei gesperrtem Bildschirm weiter –
 *   funktioniert nur mit `enableBackgroundPlayback: true` im expo-audio-Plugin in app.json).
 * - Danach zurück auf das, was der Rest der App erwartet (recorder.ts / cues.ts):
 *   mixWithOthers, kein Hintergrund. setAudioModeAsync ändert nur die übergebenen Felder.
 *
 * Jeder Fehler wird verschluckt: Ein falscher Modus darf die App nie stoppen.
 */
type ExpoAudioModule = typeof import('expo-audio');

let audioModule: ExpoAudioModule | null | undefined;

export function expoAudio(): ExpoAudioModule | null {
  if (audioModule === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      audioModule = require('expo-audio') as ExpoAudioModule;
    } catch {
      audioModule = null;
    }
  }
  return audioModule;
}

export type PlaybackKind = 'recitation' | 'word';

export async function enterPlaybackMode(kind: PlaybackKind): Promise<void> {
  try {
    await expoAudio()?.setAudioModeAsync(
      kind === 'recitation'
        ? { allowsRecording: false, playsInSilentMode: true, interruptionMode: 'doNotMix', shouldPlayInBackground: true }
        : { allowsRecording: false, playsInSilentMode: true, interruptionMode: 'duckOthers', shouldPlayInBackground: false },
    );
  } catch {
    // ignorieren
  }
}

/** Zurück auf den Standard der App (wie recorder.ts ihn nach einer Aufnahme setzt). */
export async function leavePlaybackMode(): Promise<void> {
  try {
    await expoAudio()?.setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
      interruptionMode: 'mixWithOthers',
      shouldPlayInBackground: false,
    });
  } catch {
    // ignorieren
  }
}

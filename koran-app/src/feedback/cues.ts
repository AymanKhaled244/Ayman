/**
 * Sanfte Rückmeldung: tiefer, weicher Fehler-Ton + leichte Vibration, und ein sehr
 * leiser Klang, wenn ein Vers fehlerfrei war. Bewusst zurückhaltend – Fehler sollen
 * bemerkt werden, aber nie entmutigen.
 *
 * Töne: assets/sounds/*.wav (selbst erzeugt mit tools/sounds/generate_sounds.py).
 * Wiedergabe mit expo-audio `createAudioPlayer`; die Spieler leben so lange wie die
 * App (winzige Dateien), deshalb kein `release()`.
 *
 * Während der Aufnahme läuft die iOS-Audiositzung als `.playAndRecord` (siehe
 * recorder.ts) – dort darf gleichzeitig abgespielt werden, die Aufnahme läuft weiter.
 *
 * Alle nativen Module werden erst beim ersten Ton geladen und jeder Fehler wird
 * verschluckt: Ein Ton darf die App nie stören (Jest, Web, Expo Go).
 */
import { Platform } from 'react-native';

import type { MistakeSound } from '@/types';

import { playThroughMic } from './micTone';

type ExpoAudioModule = typeof import('@/audio/player');
type HapticsModule = typeof import('expo-haptics');
type AudioPlayer = ReturnType<ExpoAudioModule['createAudioPlayer']>;
type CueName = 'mistake-1' | 'mistake-2' | 'mistake-3' | 'verse-done' | 'record-start' | 'record-stop';

export interface CueSettings {
  sounds: boolean;
  haptics: boolean;
  mistakeSound: MistakeSound;
}

/** Mindestabstand zwischen zwei Fehler-Rückmeldungen (mehrere Fehler auf einmal = ein Ton). */
export const MISTAKE_CUE_MIN_GAP_MS = 900;
/** Mindestabstand zwischen zwei „Vers fertig“-Klängen. */
export const VERSE_CUE_MIN_GAP_MS = 1500;

function source(name: CueName): number {
  switch (name) {
    case 'mistake-1':
      return require('../../assets/sounds/mistake-1.wav') as number;
    case 'mistake-2':
      return require('../../assets/sounds/mistake-2.wav') as number;
    case 'mistake-3':
      return require('../../assets/sounds/mistake-3.wav') as number;
    case 'record-start':
      return require('../../assets/sounds/record-start.wav') as number;
    case 'record-stop':
      return require('../../assets/sounds/record-stop.wav') as number;
    default:
      return require('../../assets/sounds/verse-done.wav') as number;
  }
}

const players = new Map<CueName, AudioPlayer>();
let audioModule: ExpoAudioModule | null | undefined;
let hapticsModule: HapticsModule | null | undefined;

function expoAudio(): ExpoAudioModule | null {
  if (audioModule === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      audioModule = require('../audio/player') as ExpoAudioModule;
    } catch {
      audioModule = null;
    }
  }
  return audioModule;
}

function haptics(): HapticsModule | null {
  if (hapticsModule === undefined) {
    if (Platform.OS === 'web') {
      hapticsModule = null;
    } else {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        hapticsModule = require('expo-haptics') as HapticsModule;
      } catch {
        hapticsModule = null;
      }
    }
  }
  return hapticsModule;
}

function player(name: CueName): AudioPlayer | null {
  let p = players.get(name);
  if (!p) {
    const audio = expoAudio();
    if (!audio) return null;
    try {
      p = audio.createAudioPlayer(source(name));
      players.set(name, p);
    } catch {
      return null;
    }
  }
  return p;
}

function play(name: CueName): void {
  if (playThroughMic(source(name))) return;
  const p = player(name);
  if (!p) return;
  try {
    p.seekTo(0).catch(() => undefined);
    p.play();
  } catch {
    // ignorieren – ein Ton darf nie stören
  }
}

/** Lädt die Töne vor, damit der erste Fehler-Ton ohne Verzögerung kommt. */
export function preloadCues(settings: Pick<CueSettings, 'sounds' | 'mistakeSound'>): void {
  if (!settings.sounds) return;
  player(`mistake-${settings.mistakeSound}`);
  player('verse-done');
  player('record-start');
  player('record-stop');
}

let lastMistakeAt = -Infinity;
let lastVerseAt = -Infinity;

/** Fehler: sanfter Ton + leichte Vibration (gedrosselt). */
export function cueMistake(settings: CueSettings, now: number = Date.now()): boolean {
  if (!settings.sounds && !settings.haptics) return false;
  if (now - lastMistakeAt < MISTAKE_CUE_MIN_GAP_MS) return false;
  lastMistakeAt = now;
  if (settings.sounds) play(`mistake-${settings.mistakeSound}`);
  if (settings.haptics) {
    const h = haptics();
    h?.notificationAsync(h.NotificationFeedbackType.Warning).catch(() => undefined);
  }
  return true;
}

/** Vers fehlerfrei: sehr leiser Klang (nur mit „Töne“ an, keine Vibration). */
export function cueVerseDone(settings: Pick<CueSettings, 'sounds'>, now: number = Date.now()): boolean {
  if (!settings.sounds) return false;
  if (now - lastVerseAt < VERSE_CUE_MIN_GAP_MS || now - lastMistakeAt < MISTAKE_CUE_MIN_GAP_MS) return false;
  lastVerseAt = now;
  play('verse-done');
  return true;
}

/** Die Aufnahme läuft jetzt wirklich (steigend) bzw. ist zu Ende (fallend). */
export function cueRecording(on: boolean, settings: CueSettings): void {
  if (settings.sounds) play(on ? 'record-start' : 'record-stop');
  if (settings.haptics) {
    const h = haptics();
    h?.impactAsync(h.ImpactFeedbackStyle.Light).catch(() => undefined);
  }
}

/** Einstellungen: gewählten Ton einmal vorspielen (ohne Drosselung). */
export function previewMistakeSound(variant: MistakeSound): void {
  play(`mistake-${variant}`);
}

/** Einstellungen: leichte Vibration zum Ausprobieren. */
export function previewHaptic(): void {
  const h = haptics();
  h?.notificationAsync(h.NotificationFeedbackType.Warning).catch(() => undefined);
}

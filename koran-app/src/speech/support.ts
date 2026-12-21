/**
 * Ist die Spracherkennung auf diesem Gerät / in dieser App-Variante möglich?
 *
 * - Web: nein (kein whisper.rn).
 * - Expo Go: nein (whisper.rn ist kein Teil von Expo Go).
 * - Jest / jede Umgebung ohne das native Modul "RNWhisper": nein.
 * - iOS Development-/Preview-/Production-Build (Dev Client, TestFlight, App Store): ja.
 * - Android-Build: ja (vorbereitet, noch nicht getestet – Aufnahme ist dort noch TODO).
 *
 * Wichtig: Diese Datei darf `whisper.rn` NICHT importieren – ein statischer Import
 * würde in Expo Go und im Web sofort abstürzen.
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';

export const UNSUPPORTED_MESSAGES = {
  web: 'Die Spracherkennung gibt es nur in der App auf dem iPhone, nicht im Browser. Lesen und Auswendiglernen ohne Prüfung gehen trotzdem.',
  expoGo:
    'Die Spracherkennung funktioniert nur in der installierten App-Version (TestFlight), nicht in Expo Go. Lesen und Auswendiglernen ohne Prüfung gehen trotzdem.',
  platform:
    'Die Spracherkennung wird auf diesem Gerät nicht unterstützt. Lesen und Auswendiglernen ohne Prüfung gehen trotzdem.',
  missingNative:
    'Die Spracherkennung ist in dieser App-Version nicht eingebaut. Bitte installiere die aktuelle Version über TestFlight. Lesen und Auswendiglernen ohne Prüfung gehen trotzdem.',
} as const;

type SupportResult = { supported: true } | { supported: false; reason: string };

/** Ist das native Modul von whisper.rn eingebunden? (Neue und alte Architektur.) */
function hasWhisperNativeModule(): boolean {
  try {
    // whisper.rn selbst nutzt TurboModuleRegistry.get('RNWhisper'); liefert null, wenn es fehlt.
    if (TurboModuleRegistry?.get?.('RNWhisper') != null) return true;
  } catch {
    // ignorieren – dann gilt das Modul als nicht vorhanden
  }
  return NativeModules?.RNWhisper != null;
}

function detect(): SupportResult {
  if (Platform.OS === 'web') {
    return { supported: false, reason: UNSUPPORTED_MESSAGES.web };
  }
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    return { supported: false, reason: UNSUPPORTED_MESSAGES.platform };
  }
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    return { supported: false, reason: UNSUPPORTED_MESSAGES.expoGo };
  }
  if (!hasWhisperNativeModule()) {
    return { supported: false, reason: UNSUPPORTED_MESSAGES.missingNative };
  }
  return { supported: true };
}

let cached: SupportResult | null = null;

function getSupport(): SupportResult {
  // Ändert sich während der Laufzeit nicht → einmal berechnen.
  if (cached === null) cached = detect();
  return cached;
}

/** true, wenn Aufnahme + Erkennung in dieser App-Variante funktionieren können. */
export function isSpeechSupported(): boolean {
  return getSupport().supported;
}

/** Deutsche Begründung, warum die Erkennung nicht geht (leer, wenn sie geht). */
export function unsupportedReason(): string {
  const support = getSupport();
  return support.supported ? '' : support.reason;
}

/** Nur für Tests: Zwischenspeicher leeren. */
export function __resetSpeechSupportCacheForTests(): void {
  cached = null;
}

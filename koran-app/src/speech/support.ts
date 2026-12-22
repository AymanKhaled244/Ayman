/**
 * Ist die Spracherkennung auf diesem Gerät / in dieser App-Variante möglich?
 * Ja, wenn das eigene Modul `quran-ear` eingebaut ist (installierte App auf Android und iOS);
 * nein in Expo Go, im Browser und in Jest.
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

import { isAvailable } from '../../modules/quran-ear';

export const UNSUPPORTED_MESSAGES = {
  web: 'Die Spracherkennung gibt es nur in der App auf dem Handy, nicht im Browser. Lesen und Auswendiglernen ohne Prüfung gehen trotzdem.',
  expoGo:
    'Die Spracherkennung funktioniert nur in der installierten App, nicht in Expo Go. Lesen und Auswendiglernen ohne Prüfung gehen trotzdem.',
  missingNative:
    'Die Spracherkennung ist in dieser App-Version nicht eingebaut. Bitte installiere die aktuelle Version. Lesen und Auswendiglernen ohne Prüfung gehen trotzdem.',
} as const;

type SupportResult = { supported: true } | { supported: false; reason: string };

function detect(): SupportResult {
  if (Platform.OS === 'web') return { supported: false, reason: UNSUPPORTED_MESSAGES.web };
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    return { supported: false, reason: UNSUPPORTED_MESSAGES.expoGo };
  }
  return isAvailable() ? { supported: true } : { supported: false, reason: UNSUPPORTED_MESSAGES.missingNative };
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

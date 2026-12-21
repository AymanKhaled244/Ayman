/**
 * Lokales Expo-Modul (nur iOS): erlaubt Haptik während der Aufnahme.
 * In Expo Go, im Web und in Jest fehlt das native Modul → alles wird zur No-op.
 */
import { requireOptionalNativeModule } from 'expo';

interface RecordingHapticsNative {
  setAllowHapticsDuringRecording(allow: boolean): boolean;
}

const native = requireOptionalNativeModule<RecordingHapticsNative>('RecordingHaptics');

/** true, wenn die Einstellung gesetzt werden konnte. */
export function setAllowHapticsDuringRecording(allow: boolean): boolean {
  try {
    return native?.setAllowHapticsDuringRecording(allow) ?? false;
  } catch {
    return false;
  }
}

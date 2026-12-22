/**
 * Lokales Expo-Modul (nur iOS): erlaubt Haptik während der Aufnahme und nimmt
 * große Dateien (Sprachmodell) vom iCloud-Backup aus.
 * In Expo Go, im Web und in Jest fehlt das native Modul → alles wird zur No-op.
 */
import { requireOptionalNativeModule } from 'expo';

interface RecordingHapticsNative {
  setAllowHapticsDuringRecording(allow: boolean): boolean;
  excludeFromBackup?(path: string): boolean;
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

/** "file:///…" oder Pfad → vom iCloud-Backup ausnehmen. true bei Erfolg. */
export function excludeFromBackup(uriOrPath: string): boolean {
  try {
    let path = uriOrPath.startsWith('file://') ? uriOrPath.slice('file://'.length) : uriOrPath;
    try {
      path = decodeURIComponent(path);
    } catch {
      // Pfad unverändert lassen
    }
    return native?.excludeFromBackup?.(path) ?? false;
  } catch {
    return false;
  }
}

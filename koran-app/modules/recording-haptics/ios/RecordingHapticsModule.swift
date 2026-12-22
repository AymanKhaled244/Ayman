import AVFoundation
import ExpoModulesCore

/// iOS spielt während einer Audio-Aufnahme standardmäßig KEINE Haptik ab.
/// Damit die leichte Vibration bei einem Fehler auch beim Rezitieren spürbar ist,
/// erlaubt dieses Modul sie für die gemeinsame Audiositzung (iOS 13+).
public class RecordingHapticsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RecordingHaptics")

    Function("setAllowHapticsDuringRecording") { (allow: Bool) -> Bool in
      do {
        try AVAudioSession.sharedInstance().setAllowHapticsAndSystemSoundsDuringRecording(allow)
        return true
      } catch {
        return false
      }
    }

    /// Apple-Regel 2.23: Große, wieder herunterladbare Dateien (das Sprachmodell)
    /// dürfen nicht im iCloud-Backup landen. Markiert Datei oder Ordner entsprechend.
    Function("excludeFromBackup") { (path: String) -> Bool in
      var url = URL(fileURLWithPath: path)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      do {
        try url.setResourceValues(values)
        return true
      } catch {
        return false
      }
    }
  }
}

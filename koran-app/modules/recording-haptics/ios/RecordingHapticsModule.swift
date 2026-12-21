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
  }
}

import ExpoModulesCore

/// Buchstaben-Modell. Aufgenommen wird auf iOS weiter mit expo-audio.
public class QuranEarModule: Module {
  private let queue = DispatchQueue(label: "QuranEar", qos: .userInitiated)
  private let model = LetterModel()

  public func definition() -> ModuleDefinition {
    Name("QuranEar")

    AsyncFunction("loadModel") { (path: String) in
      try self.model.load(path)
    }.runOnQueue(queue)

    AsyncFunction("releaseModel") {
      self.model.release()
    }.runOnQueue(queue)

    // Expo kopiert das Uint8Array schon auf dem JS-Thread.
    AsyncFunction("letters") { (pcm: ArrayBuffer) -> ArrayBuffer in
      let samples = pcm.withUnsafeBytes { Array($0.bindMemory(to: Int16.self)) }
      return try self.model.letters(samples)
    }.runOnQueue(queue)

    // Hinten anstellen: Ein laufender Modell-Lauf endet, bevor das Modell freigegeben wird.
    OnDestroy {
      self.queue.async { [model = self.model] in
        model.release()
      }
    }
  }
}

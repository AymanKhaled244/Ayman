import ExpoModulesCore

/// Buchstaben-Modell und weitere Modelle. Aufgenommen wird auf iOS weiter mit expo-audio.
public class QuranEarModule: Module {
  private let queue = DispatchQueue(label: "QuranEar", qos: .userInitiated)
  private let model = LetterModel()
  private let ears = EarModels()

  public func definition() -> ModuleDefinition {
    Name("QuranEar")

    AsyncFunction("loadModel") { (path: String) in
      try self.model.load(path)
    }.runOnQueue(queue)

    AsyncFunction("releaseModel") {
      self.model.release()
      self.ears.release()
    }.runOnQueue(queue)

    // Expo kopiert das Uint8Array schon auf dem JS-Thread.
    AsyncFunction("letters") { (pcm: ArrayBuffer) -> ArrayBuffer in
      let samples = pcm.withUnsafeBytes { Array($0.bindMemory(to: Int16.self)) }
      return try self.model.letters(samples)
    }.runOnQueue(queue)

    AsyncFunction("loadEar") { (name: String, path: String) in
      try self.ears.load(name, path)
    }.runOnQueue(queue)

    AsyncFunction("runEar") {
      (name: String, features: ArrayBuffer, shape: [Int], input: String, output: String, intInput: String?, intValue: Int)
        -> ArrayBuffer in
      return try self.ears.run(
        name, features: features, shape: shape, input: input, output: output, intInput: intInput, intValue: Int64(intValue))
    }.runOnQueue(queue)

    AsyncFunction("releaseEars") {
      self.ears.release()
    }.runOnQueue(queue)

    // Hinten anstellen: Ein laufender Modell-Lauf endet, bevor das Modell freigegeben wird.
    OnDestroy {
      self.queue.async { [model = self.model, ears = self.ears] in
        model.release()
        ears.release()
      }
    }
  }
}

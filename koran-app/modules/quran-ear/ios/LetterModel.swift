import ExpoModulesCore
import onnxruntime_objc

/// Kürzer als das ist kein Wort (nur Stille oder ein Knacken).
private let minFrames = 20
/// Auf dem PC gemessen: mehr als 2 bringen nichts.
private let threads: Int32 = 2

/// Buchstaben-Modell (FastConformer-CTC). Nicht threadsicher: alle Aufrufe kommen nacheinander aus einer Warteschlange.
final class LetterModel {
  private var env: ORTEnv?
  private var session: ORTSession?
  private var path: String?

  func load(_ newPath: String) throws {
    if session != nil && newPath == path { return }
    release()
    guard FileManager.default.fileExists(atPath: newPath) else {
      throw Exception(name: "ModelMissing", description: "Die Modell-Datei fehlt.")
    }
    let env = try self.env ?? ORTEnv(loggingLevel: .warning)
    self.env = env
    let options = try ORTSessionOptions()
    try options.setIntraOpNumThreads(threads)
    session = try ORTSession(env: env, modelPath: newPath, sessionOptions: options)
    path = newPath
  }

  func release() {
    session = nil
  }

  /// - Returns: je Rahmen 63 Log-Wahrscheinlichkeiten als float32
  func letters(_ samples: [Int16]) throws -> ArrayBuffer {
    guard let session else {
      throw Exception(name: "ModelNotLoaded", description: "Das Modell ist nicht geladen.")
    }
    let mel = melFeatures(samples)
    if mel.length < minFrames { return ArrayBuffer(size: 0) }

    let features = mel.data.withUnsafeBytes { NSMutableData(bytes: $0.baseAddress, length: $0.count) }
    var length = Int64(mel.length)
    let lengths = NSMutableData(bytes: &length, length: MemoryLayout<Int64>.size)
    let names = try session.outputNames()
    let out = try session.run(
      withInputs: [
        "features": ORTValue(
          tensorData: features, elementType: .float, shape: [1, NSNumber(value: melBands), NSNumber(value: mel.frames)]),
        "lengths": ORTValue(tensorData: lengths, elementType: .int64, shape: [1])
      ],
      outputNames: Set(names),
      runOptions: nil
    )
    guard let logProbs = out[names[0]], let outLengths = out[names[1]] else {
      throw Exception(name: "ModelOutputMissing", description: "Das Modell liefert kein Ergebnis.")
    }
    // tensorData() zeigt in den Speicher von ORTValue, deshalb kopieren, solange `out` lebt.
    return try withExtendedLifetime(out) {
      let frames = Int(try outLengths.tensorData().bytes.load(as: Int64.self))
      let letters = try logProbs.tensorTypeAndShapeInfo().shape[2].intValue
      return ArrayBuffer.copy(of: try logProbs.tensorData().bytes, count: frames * letters * MemoryLayout<Float>.size)
    }
  }
}

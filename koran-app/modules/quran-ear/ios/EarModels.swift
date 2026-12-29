import ExpoModulesCore
import onnxruntime_objc

/// Rahmen und Klassen vor den Werten
private let headerBytes = 2 * MemoryLayout<Int32>.size

/// Weitere Modelle, jedes unter seinem Namen; die Merkmale kommen fertig aus JS. Gleiche Warteschlange wie das Buchstaben-Modell.
final class EarModels {
  private var models: [String: OrtModel] = [:]

  func load(_ name: String, _ path: String) throws {
    let model = models[name] ?? OrtModel()
    models[name] = model
    try model.load(path)
  }

  func release() {
    models.removeAll()
  }

  /// - Parameters:
  ///   - features: float32, Anordnung wie `shape`
  ///   - intInput: weiterer int64-Eingang [1], bekommt `intValue`
  /// - Returns: int32 Rahmen, int32 Klassen, danach je Rahmen die Log-Wahrscheinlichkeiten als float32
  func run(
    _ name: String, features: ArrayBuffer, shape: [Int], input: String, output: String, intInput: String?, intValue: Int64
  ) throws -> ArrayBuffer {
    guard let session = try models[name]?.loaded() else {
      throw Exception(name: "ModelNotLoaded", description: "Das Modell ist nicht geladen.")
    }
    let data = features.withUnsafeBytes { NSMutableData(bytes: $0.baseAddress, length: $0.count) }
    var inputs = [input: try ORTValue(tensorData: data, elementType: .float, shape: shape.map { NSNumber(value: $0) })]
    if let intInput {
      var value = intValue
      inputs[intInput] = try ORTValue(
        tensorData: NSMutableData(bytes: &value, length: MemoryLayout<Int64>.size), elementType: .int64, shape: [1])
    }
    let out = try session.run(withInputs: inputs, outputNames: [output], runOptions: nil)
    guard let logProbs = out[output] else {
      throw Exception(name: "ModelOutputMissing", description: "Das Modell liefert kein Ergebnis.")
    }
    // tensorData() zeigt in den Speicher von ORTValue, deshalb kopieren, solange `out` lebt.
    return try withExtendedLifetime(out) {
      let size = try logProbs.tensorTypeAndShapeInfo().shape
      let values = try logProbs.tensorData()
      let result = ArrayBuffer(size: headerBytes + values.length)
      result.withUnsafeMutableBytes { target in
        target.storeBytes(of: size[1].int32Value, as: Int32.self)
        target.storeBytes(of: size[2].int32Value, toByteOffset: MemoryLayout<Int32>.size, as: Int32.self)
        UnsafeMutableRawBufferPointer(rebasing: target[headerBytes...])
          .copyMemory(from: UnsafeRawBufferPointer(start: values.bytes, count: values.length))
      }
      return result
    }
  }
}

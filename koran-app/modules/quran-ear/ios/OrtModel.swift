import ExpoModulesCore
import onnxruntime_objc

/// Auf dem PC gemessen: mehr als 2 bringen nichts.
private let threads: Int32 = 2

/// Eine geladene ONNX-Datei. Nicht threadsicher: alle Aufrufe kommen nacheinander aus einer Warteschlange.
final class OrtModel {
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
    // Sonst behält jedes Modell den Arbeitsspeicher seines längsten Laufs (PC, alle vier Modelle: 2 GB statt 0,5 GB).
    try options.addConfigEntry(withKey: "session.enable_cpu_mem_arena", value: "0")
    session = try ORTSession(env: env, modelPath: newPath, sessionOptions: options)
    path = newPath
  }

  func loaded() throws -> ORTSession {
    guard let session else {
      throw Exception(name: "ModelNotLoaded", description: "Das Modell ist nicht geladen.")
    }
    return session
  }

  func release() {
    session = nil
  }
}

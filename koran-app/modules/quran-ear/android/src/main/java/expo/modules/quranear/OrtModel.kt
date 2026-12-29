package expo.modules.quranear

import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import java.io.File

/** Auf dem PC gemessen: 2 sind am schnellsten, mehr warten nur aufeinander und verbrauchen Akku. */
private const val THREADS = 2

/** Eine geladene ONNX-Datei. Nicht threadsicher: alle Aufrufe kommen nacheinander aus einer Warteschlange. */
internal class OrtModel {
  val env: OrtEnvironment by lazy { OrtEnvironment.getEnvironment() }
  private var session: OrtSession? = null
  private var path: String? = null

  fun load(newPath: String) {
    if (session != null && newPath == path) return
    release()
    if (!File(newPath).isFile) throw IllegalStateException("Die Modell-Datei fehlt.")
    session = OrtSession.SessionOptions().use { options ->
      options.setIntraOpNumThreads(THREADS)
      // Sonst behält jedes Modell den Arbeitsspeicher seines längsten Laufs (PC, alle vier Modelle: 2 GB statt 0,5 GB).
      options.setCPUArenaAllocator(false)
      env.createSession(newPath, options)
    }
    path = newPath
  }

  fun loaded(): OrtSession = session ?: throw IllegalStateException("Das Modell ist nicht geladen.")

  fun release() {
    val old = session
    session = null
    old?.close()
  }
}

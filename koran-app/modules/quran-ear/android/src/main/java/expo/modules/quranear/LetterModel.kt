package expo.modules.quranear

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.nio.LongBuffer

/** Kürzer als das ist kein Wort (nur Stille oder ein Knacken). */
private const val MIN_FRAMES = 20

/** Buchstaben-Modell (FastConformer-CTC). Nicht threadsicher: alle Aufrufe kommen nacheinander aus einer Warteschlange. */
internal class LetterModel(
  // Handys mischen schnelle und sparsame Kerne: höchstens die halbe Kernzahl, mehr als 4 bringt nichts.
  private val threads: Int = (Runtime.getRuntime().availableProcessors() / 2).coerceIn(1, 4)
) {
  private val env by lazy { OrtEnvironment.getEnvironment() }
  private var session: OrtSession? = null
  private var path: String? = null

  fun load(newPath: String) {
    if (session != null && newPath == path) return
    release()
    if (!File(newPath).isFile) throw IllegalStateException("Die Modell-Datei fehlt.")
    session = OrtSession.SessionOptions().use { options ->
      options.setIntraOpNumThreads(threads)
      env.createSession(newPath, options)
    }
    path = newPath
  }

  fun release() {
    val old = session
    session = null
    old?.close()
  }

  /** @return je Rahmen 63 Log-Wahrscheinlichkeiten als float32 in Geräte-Bytefolge */
  fun letters(samples: ShortArray): ByteBuffer {
    val session = this.session ?: throw IllegalStateException("Das Modell ist nicht geladen.")
    val mel = melFeatures(samples)
    if (mel.length < MIN_FRAMES) return ByteBuffer.allocateDirect(0)
    val shape = longArrayOf(1, MEL_BANDS.toLong(), mel.frames.toLong())
    OnnxTensor.createTensor(env, FloatBuffer.wrap(mel.data), shape).use { features ->
      OnnxTensor.createTensor(env, LongBuffer.wrap(longArrayOf(mel.length.toLong())), longArrayOf(1)).use { lengths ->
        session.run(mapOf("features" to features, "lengths" to lengths)).use { out ->
          val logProbs = out[0] as OnnxTensor
          val frames = (out[1] as OnnxTensor).longBuffer[0].toInt()
          val floats = logProbs.floatBuffer
          floats.limit(frames * logProbs.info.shape[2].toInt())
          val bytes = ByteBuffer.allocateDirect(floats.limit() * Float.SIZE_BYTES).order(ByteOrder.nativeOrder())
          bytes.asFloatBuffer().put(floats)
          return bytes
        }
      }
    }
  }
}

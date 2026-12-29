package expo.modules.quranear

import ai.onnxruntime.OnnxTensor
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.LongBuffer

/** Weitere Modelle, jedes unter seinem Namen; die Merkmale kommen fertig aus JS. Gleiche Warteschlange wie das Buchstaben-Modell. */
internal class EarModels {
  private val models = mutableMapOf<String, OrtModel>()

  fun load(name: String, path: String) = models.getOrPut(name) { OrtModel() }.load(path)

  fun release() {
    models.values.forEach { it.release() }
    models.clear()
  }

  /**
   * @param features float32 in Geräte-Bytefolge, Anordnung wie `shape`
   * @param intInput weiterer int64-Eingang [1], bekommt `intValue`
   * @return int32 Rahmen, int32 Klassen, danach je Rahmen die Log-Wahrscheinlichkeiten als float32
   */
  fun run(
    name: String,
    features: ByteArray,
    shape: IntArray,
    input: String,
    output: String,
    intInput: String?,
    intValue: Long
  ): ByteBuffer {
    val model = models[name] ?: throw IllegalStateException("Das Modell ist nicht geladen.")
    val session = model.loaded()
    val floats = ByteBuffer.wrap(features).order(ByteOrder.nativeOrder()).asFloatBuffer()
    OnnxTensor.createTensor(model.env, floats, LongArray(shape.size) { shape[it].toLong() }).use { data ->
      OnnxTensor.createTensor(model.env, LongBuffer.wrap(longArrayOf(intValue)), longArrayOf(1)).use { int ->
        val inputs = if (intInput == null) mapOf(input to data) else mapOf(input to data, intInput to int)
        session.run(inputs, setOf(output)).use { out ->
          val logProbs = out[0] as OnnxTensor
          val (_, frames, classes) = logProbs.info.shape
          val values = logProbs.floatBuffer
          val bytes = ByteBuffer.allocateDirect(2 * Int.SIZE_BYTES + values.remaining() * Float.SIZE_BYTES).order(ByteOrder.nativeOrder())
          bytes.putInt(frames.toInt()).putInt(classes.toInt())
          bytes.asFloatBuffer().put(values)
          bytes.rewind()
          return bytes
        }
      }
    }
  }
}

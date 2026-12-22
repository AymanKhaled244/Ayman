package expo.modules.quranear

import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.log10
import kotlin.math.sqrt

internal const val SAMPLE_RATE = 16_000
internal const val WAV_HEADER_BYTES = 44

/** WAV-Kopf für 16 kHz mono 16 bit. Während der Aufnahme steht dort 0 Bytes; der Leser in JS beachtet die Länge nicht. */
internal fun wavHeader(dataBytes: Int): ByteArray =
  ByteBuffer.allocate(WAV_HEADER_BYTES).order(ByteOrder.LITTLE_ENDIAN)
    .put("RIFF".toByteArray()).putInt(WAV_HEADER_BYTES - 8 + dataBytes).put("WAVE".toByteArray())
    .put("fmt ".toByteArray()).putInt(16)
    .putShort(1).putShort(1).putInt(SAMPLE_RATE).putInt(SAMPLE_RATE * 2).putShort(2).putShort(16)
    .put("data".toByteArray()).putInt(dataBytes)
    .array()

/** Mittlerer Pegel in dB (−160 … 0) */
internal fun levelDb(pcm: ByteArray, bytes: Int): Double {
  val samples = ByteBuffer.wrap(pcm, 0, bytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
  var sum = 0.0
  for (i in 0 until samples.limit()) sum += samples[i].toDouble() * samples[i]
  val rms = sqrt(sum / maxOf(1, samples.limit())) / 32768
  return (20 * log10(rms)).coerceIn(-160.0, 0.0)
}

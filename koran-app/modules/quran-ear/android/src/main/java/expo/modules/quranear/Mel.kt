package expo.modules.quranear

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/*
 * Log-Mel-Merkmale: Zeile für Zeile gleich mit src/recitation/acoustic/features.ts.
 * Änderungen immer an beiden Stellen (und in ios/Mel.swift). Ohne Android-Klassen, damit auf dem PC prüfbar.
 */
private const val RATE = 16_000
private const val N_FFT = 512
private const val WIN = 400
private const val HOP = 160
private const val BINS = N_FFT / 2 + 1
internal const val MEL_BANDS = 80
private val LOG_GUARD = 2.0.pow(-24)

/** @property data [80][frames], zeilenweise @property length gültige Rahmen (der letzte ist wie in NeMo leer) */
internal class Mel(val data: FloatArray, val frames: Int, val length: Int)

private val hann = DoubleArray(WIN) { 0.5 - 0.5 * cos(2 * PI * it / (WIN - 1)) }
private val cosTable = DoubleArray(N_FFT / 2) { cos(2 * PI * it / N_FFT) }
private val sinTable = DoubleArray(N_FFT / 2) { -sin(2 * PI * it / N_FFT) }
private val reversed = IntArray(N_FFT) { Integer.reverse(it) ushr (32 - 9) }

private fun fft(re: DoubleArray, im: DoubleArray) {
  for (i in 0 until N_FFT) {
    val j = reversed[i]
    if (j > i) {
      val a = re[i]
      re[i] = re[j]
      re[j] = a
      val b = im[i]
      im[i] = im[j]
      im[j] = b
    }
  }
  var size = 2
  while (size <= N_FFT) {
    val half = size / 2
    val step = N_FFT / size
    for (start in 0 until N_FFT step size) {
      for (k in 0 until half) {
        val c = cosTable[k * step]
        val s = sinTable[k * step]
        val a = start + k
        val b = a + half
        val tr = re[b] * c - im[b] * s
        val ti = re[b] * s + im[b] * c
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
      }
    }
    size *= 2
  }
}

private const val LINEAR_STEP = 200.0 / 3
private val LOG_STEP = ln(6.4) / 27

private fun hzToMel(hz: Double) = if (hz < 1000) hz / LINEAR_STEP else 15 + ln(hz / 1000) / LOG_STEP

private fun melToHz(mel: Double) = if (mel < 15) mel * LINEAR_STEP else 1000 * exp((mel - 15) * LOG_STEP)

/** Mel-Filterbank nach Slaney: [80][257] */
private fun melFilterbank(): DoubleArray {
  val top = hzToMel(RATE / 2.0)
  val edges = DoubleArray(MEL_BANDS + 2) { melToHz(top * it / (MEL_BANDS + 1)) }
  val fb = DoubleArray(MEL_BANDS * BINS)
  for (m in 0 until MEL_BANDS) {
    val lo = edges[m]
    val mid = edges[m + 1]
    val hi = edges[m + 2]
    for (k in 0 until BINS) {
      val hz = k.toDouble() * RATE / N_FFT
      val v = min((hz - lo) / (mid - lo), (hi - hz) / (hi - mid))
      if (v > 0) fb[m * BINS + k] = v * 2 / (hi - lo)
    }
  }
  return fb
}

// Muss hier unten stehen: Kotlin belegt Werte der Reihe nach, LOG_STEP muss schon da sein.
private val bank = melFilterbank()

/** @param samples 16 kHz mono */
internal fun melFeatures(samples: ShortArray): Mel {
  val total = samples.size
  val length = total / HOP
  val frames = length + 1
  val data = FloatArray(MEL_BANDS * frames)
  val re = DoubleArray(N_FFT)
  val im = DoubleArray(N_FFT)
  val pad = (N_FFT - WIN) / 2
  for (t in 0 until length) {
    re.fill(0.0)
    im.fill(0.0)
    val first = t * HOP + pad - N_FFT / 2
    for (n in 0 until WIN) {
      val i = first + n
      if (i < 0 || i >= total) continue
      val x = samples[i] - (if (i > 0) 0.97 * samples[i - 1] else 0.0)
      re[pad + n] = x / 32768 * hann[n]
    }
    fft(re, im)
    for (m in 0 until MEL_BANDS) {
      var sum = 0.0
      val row = m * BINS
      for (k in 0 until BINS) {
        val f = bank[row + k]
        if (f != 0.0) sum += f * (re[k] * re[k] + im[k] * im[k])
      }
      data[m * frames + t] = ln(sum + LOG_GUARD).toFloat()
    }
  }
  for (m in 0 until MEL_BANDS) {
    val row = m * frames
    var mean = 0.0
    for (t in 0 until length) mean += data[row + t]
    mean /= maxOf(1, length)
    var variance = 0.0
    for (t in 0 until length) {
      val d = data[row + t] - mean
      variance += d * d
    }
    val std = sqrt(variance / maxOf(1, length - 1)) + 1e-5
    for (t in 0 until length) data[row + t] = ((data[row + t] - mean) / std).toFloat()
  }
  return Mel(data, frames, length)
}

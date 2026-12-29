package expo.modules.quranear

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.jni.ArrayBuffer
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/** Buchstaben-Modell, weitere Modelle und Aufnahme. Zwei Warteschlangen, damit ein langer Modell-Lauf nie die Aufnahme aufhält. */
class QuranEarModule : Module() {
  private val modelQueue = CoroutineScope(Dispatchers.IO.limitedParallelism(1))
  private val recorderQueue = CoroutineScope(Dispatchers.IO.limitedParallelism(1))
  private val model = LetterModel()
  private val ears = EarModels()
  private val recorder = WavRecorder()

  override fun definition() = ModuleDefinition {
    Name("QuranEar")

    AsyncFunction("loadModel") { path: String ->
      model.load(path)
    }.runOnQueue(modelQueue)

    AsyncFunction("releaseModel") {
      model.release()
      ears.release()
    }.runOnQueue(modelQueue)

    // Expo kopiert das Uint8Array schon auf dem JS-Thread in das ByteArray.
    AsyncFunction("letters") { pcm: ByteArray ->
      val samples = ShortArray(pcm.size / 2)
      ByteBuffer.wrap(pcm).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(samples)
      ArrayBuffer(model.letters(samples))
    }.runOnQueue(modelQueue)

    AsyncFunction("loadEar") { name: String, path: String ->
      ears.load(name, path)
    }.runOnQueue(modelQueue)

    AsyncFunction("runEar") { name: String, features: ByteArray, shape: IntArray, input: String, output: String, intInput: String?, intValue: Int ->
      ArrayBuffer(ears.run(name, features, shape, input, output, intInput, intValue.toLong()))
    }.runOnQueue(modelQueue)

    AsyncFunction("releaseEars") {
      ears.release()
    }.runOnQueue(modelQueue)

    AsyncFunction("startRecording") { path: String ->
      recorder.start(appContext.reactContext ?: throw Exceptions.ReactContextLost(), path)
    }.runOnQueue(recorderQueue)

    AsyncFunction("stopRecording") {
      recorder.stop()
    }.runOnQueue(recorderQueue)

    Function("recordingState") {
      mapOf(
        "recording" to recorder.recording,
        "durationMs" to recorder.durationMs,
        "meteringDb" to recorder.meteringDb
      )
    }

    // Hinten anstellen: Ein laufender Modell-Lauf endet, bevor das Modell freigegeben wird.
    OnDestroy {
      modelQueue.launch {
        model.release()
        ears.release()
      }
      recorderQueue.launch { recorder.stop() }
    }
  }
}

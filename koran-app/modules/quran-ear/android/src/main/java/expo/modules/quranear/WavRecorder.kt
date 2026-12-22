package expo.modules.quranear

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import expo.modules.kotlin.exception.CodedException
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import kotlin.concurrent.thread

/** 100 ms je Leseschritt */
private const val BLOCK_BYTES = SAMPLE_RATE * 2 / 10
/** Reserve im System, falls der Lese-Thread kurz nicht drankommt: 1 s */
private const val BUFFER_BYTES = SAMPLE_RATE * 2
/** So viele stumme Schritte (0,5 s), dann gilt das Mikrofon als entzogen. */
private const val MAX_SILENCED_BLOCKS = 5

internal class NoMicrophonePermissionException : CodedException("Die App darf das Mikrofon nicht benutzen.")
internal class RecordingRunningException : CodedException("Es läuft schon eine Aufnahme.")
internal class MicrophoneBusyException(cause: Throwable? = null) :
  CodedException("Das Mikrofon ist gerade nicht frei (vielleicht durch einen Anruf oder eine andere App).", cause)

/** Nimmt in eine WAV-Datei auf. start und stop kommen nacheinander aus einer Warteschlange, state() von überall. */
internal class WavRecorder {
  @Volatile private var current: Recording? = null

  val recording get() = current?.active == true
  val durationMs get() = (current?.dataBytes ?: 0) / (SAMPLE_RATE * 2 / 1000)
  val meteringDb get() = current?.meteringDb ?: -160.0

  fun start(context: Context, path: String) {
    if (recording) throw RecordingRunningException()
    stop()
    if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      throw NoMicrophonePermissionException()
    }
    val record = openMicrophone()
    try {
      val file = RandomAccessFile(File(path).apply { parentFile?.mkdirs() }, "rw")
      file.setLength(0)
      file.write(wavHeader(0))
      current = Recording(context.getSystemService(Context.AUDIO_SERVICE) as AudioManager, record, file)
    } catch (e: IOException) {
      record.release()
      throw e
    }
  }

  fun stop() {
    current?.finish()
  }

  @SuppressLint("MissingPermission") // start() prüft sie
  private fun openMicrophone(): AudioRecord {
    val mono = AudioFormat.CHANNEL_IN_MONO
    val pcm16 = AudioFormat.ENCODING_PCM_16BIT
    val size = maxOf(BUFFER_BYTES, AudioRecord.getMinBufferSize(SAMPLE_RATE, mono, pcm16))
    // VOICE_RECOGNITION: das System schaltet Rauschfilter und automatische Lautstärke ab.
    val record = try {
      AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, SAMPLE_RATE, mono, pcm16, size)
    } catch (e: IllegalArgumentException) {
      throw MicrophoneBusyException(e)
    }
    try {
      record.startRecording()
    } catch (e: IllegalStateException) {
      record.release()
      throw MicrophoneBusyException(e)
    }
    if (record.recordingState != AudioRecord.RECORDSTATE_RECORDING) {
      record.release()
      throw MicrophoneBusyException()
    }
    return record
  }
}

/** Eine laufende Aufnahme. Mikrofon und Datei gehören dem eigenen Thread; er schließt beide. */
private class Recording(
  private val audio: AudioManager,
  private val record: AudioRecord,
  private val file: RandomAccessFile
) {
  @Volatile var active = true
    private set
  @Volatile var dataBytes = 0
    private set
  @Volatile var meteringDb = -160.0
    private set
  @Volatile private var stopping = false

  private val worker = thread(name = "QuranEarRecorder", priority = Thread.MAX_PRIORITY) {
    try {
      capture()
    } catch (_: IOException) {
      // Speicher voll: Die Aufnahme endet hier, der Rest bleibt lesbar.
    } finally {
      active = false
      record.release()
      closeFile()
    }
  }

  fun finish() {
    stopping = true
    worker.join(1000)
    if (worker.isAlive) {
      // Das Mikrofon liefert nichts mehr: den wartenden Lesevorgang abbrechen.
      try {
        record.stop()
      } catch (_: IllegalStateException) {
        // Der Thread hat es gerade selbst freigegeben.
      }
      worker.join(1000)
    }
  }

  private fun capture() {
    val block = ByteArray(BLOCK_BYTES)
    var silencedBlocks = 0
    while (!stopping && silencedBlocks < MAX_SILENCED_BLOCKS) {
      val n = record.read(block, 0, block.size)
      if (n <= 0) return
      file.write(block, 0, n)
      dataBytes += n
      meteringDb = levelDb(block, n)
      silencedBlocks = if (isSilenced()) silencedBlocks + 1 else 0
    }
  }

  /** Ein Anruf bricht die Aufnahme nicht ab, das System liefert dann nur noch Nullen. */
  private fun isSilenced() =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      record.activeRecordingConfiguration?.isClientSilenced == true
    } else {
      audio.mode == AudioManager.MODE_IN_CALL
    }

  private fun closeFile() {
    try {
      file.use {
        it.seek(0)
        it.write(wavHeader(dataBytes))
      }
    } catch (_: IOException) {
      // Der vorläufige Kopf genügt unserem Leser.
    }
  }
}

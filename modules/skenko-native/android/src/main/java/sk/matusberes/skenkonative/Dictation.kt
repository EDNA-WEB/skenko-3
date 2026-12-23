package sk.matusberes.skenkonative

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

/** Diktovanie cez rozpoznávanie reči v Androide (zadarmo, často aj bez internetu). Volať na hlavnom vlákne. */
object Dictation {
  private var rec: SpeechRecognizer? = null

  fun available(ctx: Context): Boolean = SpeechRecognizer.isRecognitionAvailable(ctx)

  fun start(ctx: Context, lang: String, emit: (Map<String, Any?>) -> Unit): Boolean = start(ctx, lang, emit, 0)

  /**
   * attempt 0: online rozpoznávanie (presné, nepotrebuje stiahnutý jazyk)
   * attempt 1: jazyk nedostupný → bez vynúteného jazyka (jazyk telefónu)
   */
  private fun start(ctx: Context, lang: String, emit: (Map<String, Any?>) -> Unit, attempt: Int): Boolean {
    stop()
    if (!SpeechRecognizer.isRecognitionAvailable(ctx)) return false
    val r = SpeechRecognizer.createSpeechRecognizer(ctx)
    rec = r
    r.setRecognitionListener(object : RecognitionListener {
      override fun onReadyForSpeech(params: Bundle?) { emit(mapOf("type" to "ready")) }
      override fun onBeginningOfSpeech() {}
      override fun onRmsChanged(rmsdB: Float) { emit(mapOf("type" to "rms", "rms" to rmsdB.toDouble())) }
      override fun onBufferReceived(buffer: ByteArray?) {}
      override fun onEndOfSpeech() {}
      override fun onError(error: Int) {
        // 12 = jazyk nepodporovaný, 13 = jazyk nie je stiahnutý → skúsi inak, až potom ohlási chybu
        if ((error == 12 || error == 13) && attempt == 0) {
          android.os.Handler(android.os.Looper.getMainLooper()).post { start(ctx, lang, emit, 1) }
          return
        }
        emit(mapOf("type" to "error", "code" to error))
      }
      override fun onResults(results: Bundle?) {
        val t = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: ""
        emit(mapOf("type" to "final", "text" to t))
      }
      override fun onPartialResults(partialResults: Bundle?) {
        val t = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: ""
        emit(mapOf("type" to "partial", "text" to t))
      }
      override fun onEvent(eventType: Int, params: Bundle?) {}
    })
    val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
      putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      if (attempt == 0) {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang)
      }
      putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
      putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, false)
      putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, ctx.packageName)
      putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
      putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L)
      putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L)
    }
    r.startListening(i)
    return true
  }

  /** Dokončí – ešte príde výsledok „final“. */
  fun finish() { try { rec?.stopListening() } catch (_: Exception) {} }

  fun stop() {
    try { rec?.cancel(); rec?.destroy() } catch (_: Exception) {}
    rec = null
  }
}

package sk.matusberes.skenkonative

import android.content.Context
import android.net.Uri
import com.google.android.gms.common.moduleinstall.ModuleInstall
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest
import com.google.android.gms.tasks.Tasks
import java.util.concurrent.TimeUnit
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Rozpoznanie textu (Google ML Kit cez Služby Google Play) – vlastný modul SKENKO. */
class SkenkoNativeModule : Module() {
  private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }

  /** Uistí sa, že model na rozpoznanie textu je v telefóne (stiahne ho cez Služby Google Play, ak treba). */
  private fun ensureOcrModule(timeoutSec: Long): Boolean {
    return try {
      val client = ModuleInstall.getClient(ctx())
      val available = Tasks.await(client.areModulesAvailable(recognizer), timeoutSec, TimeUnit.SECONDS)
      if (available.areModulesAvailable()) return true
      val req = ModuleInstallRequest.newBuilder().addApi(recognizer).build()
      Tasks.await(client.installModules(req), timeoutSec, TimeUnit.SECONDS)
      // počkaj, kým sa model naozaj nainštaluje
      val end = System.currentTimeMillis() + timeoutSec * 1000
      while (System.currentTimeMillis() < end) {
        if (Tasks.await(client.areModulesAvailable(recognizer), 10, TimeUnit.SECONDS).areModulesAvailable()) return true
        Thread.sleep(700)
      }
      false
    } catch (e: Exception) {
      false
    }
  }

  private fun ctx(): Context =
    appContext.reactContext?.applicationContext
      ?: appContext.currentActivity?.applicationContext
      ?: throw IllegalStateException("Kontext appky nie je dostupný")

  override fun definition() = ModuleDefinition {
    Name("SkenkoNative")

    AsyncFunction("isAvailable") {
      try {
        val gms = com.google.android.gms.common.GoogleApiAvailability.getInstance()
        gms.isGooglePlayServicesAvailable(ctx()) == com.google.android.gms.common.ConnectionResult.SUCCESS
      } catch (e: Throwable) {
        false
      }
    }

    AsyncFunction("prefetchOcr") {
      ensureOcrModule(30)
    }

    AsyncFunction("recognize") { uri: String ->
      ensureOcrModule(120)
      val image = InputImage.fromFilePath(ctx(), Uri.parse(uri))
      val result = Tasks.await(recognizer.process(image))
      val blocks = result.textBlocks.map { b ->
        mapOf(
          "text" to b.text,
          "lines" to b.lines.map { l ->
            mapOf(
              "text" to l.text,
              "elements" to l.elements.map { e ->
                val r = e.boundingBox
                mapOf(
                  "text" to e.text,
                  "left" to (r?.left ?: 0),
                  "top" to (r?.top ?: 0),
                  "width" to (r?.width() ?: 0),
                  "height" to (r?.height() ?: 0)
                )
              }
            )
          }
        )
      }
      mapOf("text" to result.text, "width" to image.width, "height" to image.height, "blocks" to blocks)
    }
  }
}

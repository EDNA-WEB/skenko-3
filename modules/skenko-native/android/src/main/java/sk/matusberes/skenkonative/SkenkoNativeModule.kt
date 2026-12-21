package sk.matusberes.skenkonative

import android.content.Context
import android.content.Intent
import android.net.Uri
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Skener dokumentov (Google ML Kit) a rozpoznanie textu – vlastný modul SKENKO. */
class SkenkoNativeModule : Module() {
  private var pending: Promise? = null
  private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }

  private fun ctx(): Context =
    appContext.reactContext?.applicationContext
      ?: appContext.currentActivity?.applicationContext
      ?: throw IllegalStateException("Kontext appky nie je dostupný")

  override fun definition() = ModuleDefinition {
    Name("SkenkoNative")

    AsyncFunction("scan") { pageLimit: Int, allowGallery: Boolean, promise: Promise ->
      pending?.resolve(mapOf("status" to "cancel", "images" to emptyList<String>()))
      pending = promise
      ScanActivity.callback = { r ->
        val p = pending
        pending = null
        when (r) {
          is ScanActivity.Result.Ok -> p?.resolve(mapOf("status" to if (r.cancelled) "cancel" else "success", "images" to r.images))
          is ScanActivity.Result.Error -> p?.reject(r.code, r.message, null)
        }
      }
      try {
        val activity = appContext.currentActivity
        val intent = Intent(activity ?: ctx(), ScanActivity::class.java)
          .putExtra("pageLimit", pageLimit)
          .putExtra("gallery", allowGallery)
        if (activity != null) activity.startActivity(intent)
        else ctx().startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      } catch (e: Exception) {
        ScanActivity.callback = null
        pending = null
        promise.reject("START_FAILED", e.message ?: "Skener sa nepodarilo spustiť", e)
      }
    }

    AsyncFunction("isAvailable") {
      try {
        val gms = com.google.android.gms.common.GoogleApiAvailability.getInstance()
        gms.isGooglePlayServicesAvailable(ctx()) == com.google.android.gms.common.ConnectionResult.SUCCESS
      } catch (e: Throwable) {
        false
      }
    }

    AsyncFunction("recognize") { uri: String ->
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

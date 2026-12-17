package sk.matusberes.skenkonative

import android.app.Activity
import android.net.Uri
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Skener dokumentov (Google ML Kit) a rozpoznanie textu – vlastný modul SKENKO. */
class SkenkoNativeModule : Module() {
  private var pending: Promise? = null
  private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }

  override fun definition() = ModuleDefinition {
    Name("SkenkoNative")

    AsyncFunction("scan") { pageLimit: Int, allowGallery: Boolean, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("NO_ACTIVITY", "Appka nie je otvorená na popredí.", null)
        return@AsyncFunction
      }
      pending?.reject("CANCELLED", "Nové skenovanie", null)
      pending = promise
      val b = GmsDocumentScannerOptions.Builder()
        .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
        .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
        .setGalleryImportAllowed(allowGallery)
      if (pageLimit > 0) b.setPageLimit(pageLimit)
      GmsDocumentScanning.getClient(b.build())
        .getStartScanIntent(activity)
        .addOnSuccessListener { sender ->
          try {
            activity.startIntentSenderForResult(sender, REQ, null, 0, 0, 0)
          } catch (e: Exception) {
            pending?.reject("START_FAILED", e.message ?: "Skener sa nepodarilo spustiť", e)
            pending = null
          }
        }
        .addOnFailureListener { e ->
          pending?.reject("SCANNER_UNAVAILABLE", e.message ?: "Skener nie je v telefóne dostupný (Služby Google Play).", e)
          pending = null
        }
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQ) return@OnActivityResult
      val p = pending ?: return@OnActivityResult
      pending = null
      if (payload.resultCode != Activity.RESULT_OK) {
        p.resolve(mapOf("status" to "cancel", "images" to emptyList<String>()))
        return@OnActivityResult
      }
      val res = GmsDocumentScanningResult.fromActivityResultIntent(payload.data)
      val images = res?.pages?.map { it.imageUri.toString() } ?: emptyList()
      p.resolve(mapOf("status" to "success", "images" to images))
    }

    AsyncFunction("recognize") { uri: String ->
      val ctx = appContext.reactContext ?: throw IllegalStateException("Kontext appky nie je dostupný")
      val image = InputImage.fromFilePath(ctx, Uri.parse(uri))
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

  companion object {
    const val REQ = 47821
  }
}

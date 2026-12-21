package sk.matusberes.skenkonative

import android.app.Activity
import android.content.Intent
import android.content.IntentSender
import android.os.Bundle
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult

/**
 * Priehľadná pomocná obrazovka, ktorá spustí skener Google ML Kit a sama prevezme výsledok.
 * Nezávisí od toho, či React Native práve pozná „aktuálnu aktivitu“ (príčina pádov NullPointerException).
 */
class ScanActivity : Activity() {
  private var started = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    started = savedInstanceState?.getBoolean("started") ?: false
    if (started) return
    started = true
    val pageLimit = intent.getIntExtra("pageLimit", 0)
    val gallery = intent.getBooleanExtra("gallery", true)
    val b = GmsDocumentScannerOptions.Builder()
      .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
      .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
      .setGalleryImportAllowed(gallery)
    if (pageLimit > 0) b.setPageLimit(pageLimit)
    try {
      GmsDocumentScanning.getClient(b.build())
        .getStartScanIntent(this)
        .addOnSuccessListener { sender ->
          try {
            startIntentSenderForResult(sender, REQ, null, 0, 0, 0)
          } catch (e: IntentSender.SendIntentException) {
            done(Result.Error("START_FAILED", e.message ?: "Skener sa nepodarilo otvoriť"))
          } catch (e: Exception) {
            done(Result.Error("START_FAILED", e.message ?: "Skener sa nepodarilo otvoriť"))
          }
        }
        .addOnFailureListener { e ->
          done(Result.Error("SCANNER_UNAVAILABLE", e.message ?: "Skener Google nie je v telefóne dostupný"))
        }
    } catch (e: Exception) {
      done(Result.Error("SCANNER_UNAVAILABLE", e.message ?: "Skener Google nie je v telefóne dostupný"))
    }
  }

  override fun onSaveInstanceState(outState: Bundle) {
    super.onSaveInstanceState(outState)
    outState.putBoolean("started", started)
  }

  @Deprecated("Activity result API")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode != REQ) return
    if (resultCode != RESULT_OK) return done(Result.Ok(emptyList(), cancelled = true))
    val res = try {
      GmsDocumentScanningResult.fromActivityResultIntent(data)
    } catch (e: Exception) {
      null
    }
    val images = res?.pages?.map { it.imageUri.toString() } ?: emptyList()
    done(Result.Ok(images, cancelled = images.isEmpty()))
  }

  private fun done(r: Result) {
    val cb = callback
    callback = null
    cb?.invoke(r)
    finish()
    overridePendingTransition(0, 0)
  }

  sealed class Result {
    data class Ok(val images: List<String>, val cancelled: Boolean) : Result()
    data class Error(val code: String, val message: String) : Result()
  }

  companion object {
    const val REQ = 47821
    @Volatile var callback: ((Result) -> Unit)? = null
  }
}

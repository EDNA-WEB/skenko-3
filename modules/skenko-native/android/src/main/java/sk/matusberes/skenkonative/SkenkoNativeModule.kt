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
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.nl.languageid.LanguageIdentification
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.TranslatorOptions
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetectorOptions
import com.google.mlkit.vision.segmentation.Segmentation
import com.google.mlkit.vision.segmentation.selfie.SelfieSegmenterOptions
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteOrder
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.Promise
import androidx.camera.view.PreviewView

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

  /** Modely zo Služieb Google Play sa môžu ešte sťahovať – skúšaj znova, kým nie sú pripravené. */
  private fun <T> retryWhileDownloading(timeoutSec: Long, block: () -> T): T {
    val end = System.currentTimeMillis() + timeoutSec * 1000
    while (true) {
      try {
        return block()
      } catch (e: Exception) {
        val msg = (e.cause?.message ?: e.message ?: "").lowercase()
        val waiting = msg.contains("download") || msg.contains("module") || msg.contains("unavailable")
        if (!waiting || System.currentTimeMillis() > end) throw e
        Thread.sleep(1500)
      }
    }
  }

  private fun loadBitmap(uri: String, maxSide: Int): Bitmap {
    val path = Uri.parse(uri).path ?: uri
    val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(path, o)
    var sample = 1
    while (maxOf(o.outWidth, o.outHeight) / sample > maxSide * 2) sample *= 2
    val bmp = BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = sample })
      ?: throw IllegalStateException("Fotku sa nepodarilo načítať")
    val k = maxSide.toFloat() / maxOf(bmp.width, bmp.height)
    return if (k < 1f) Bitmap.createScaledBitmap(bmp, (bmp.width * k).toInt(), (bmp.height * k).toInt(), true) else bmp
  }

  /** Fotka na doklad: nájde tvár, vymení pozadie a oreže na rozmer (mm) pri 300 DPI. */
  private fun idPhoto(uri: String, wMm: Double, hMm: Double, bg: String, headRatio: Double): Map<String, Any> {
    val src = loadBitmap(uri, 1800)
    val image = InputImage.fromBitmap(src, 0)
    val detector = FaceDetection.getClient(FaceDetectorOptions.Builder().setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_ACCURATE).build())
    val faces = retryWhileDownloading(90) { Tasks.await(detector.process(image), 30, TimeUnit.SECONDS) }
    if (faces.isEmpty()) throw IllegalStateException("Na fotke som nenašiel tvár. Odfoť sa spredu, s rovnomerným svetlom.")
    val face = faces.maxByOrNull { it.boundingBox.width() * it.boundingBox.height() }!!
    val bgColor = Color.parseColor(bg)
    // oddelenie postavy od pozadia
    val seg = Tasks.await(
      Segmentation.getClient(SelfieSegmenterOptions.Builder().setDetectorMode(SelfieSegmenterOptions.SINGLE_IMAGE_MODE).build()).process(image)
    )
    val buf = seg.buffer
    buf.order(ByteOrder.nativeOrder())
    buf.rewind()
    val mw = seg.width
    val mh = seg.height
    val conf = FloatArray(mw * mh)
    buf.asFloatBuffer().get(conf)
    val w = src.width
    val h = src.height
    val px = IntArray(w * h)
    src.getPixels(px, 0, w, 0, 0, w, h)
    val br = Color.red(bgColor); val bgG = Color.green(bgColor); val bb = Color.blue(bgColor)
    for (y in 0 until h) {
      val my = minOf(mh - 1, y * mh / h)
      for (x in 0 until w) {
        val mx = minOf(mw - 1, x * mw / w)
        val c = conf[my * mw + mx]
        val a = ((c - 0.35f) / 0.35f).coerceIn(0f, 1f)
        val p = px[y * w + x]
        px[y * w + x] = Color.rgb(
          (Color.red(p) * a + br * (1 - a)).toInt(),
          (Color.green(p) * a + bgG * (1 - a)).toInt(),
          (Color.blue(p) * a + bb * (1 - a)).toInt()
        )
      }
    }
    val comp = Bitmap.createBitmap(px, w, h, Bitmap.Config.ARGB_8888)
    // výrez: hlava (temeno – brada) zaberá headRatio výšky fotky
    val box = face.boundingBox
    val headTop = box.top - box.height() * 0.42
    val headH = box.bottom - headTop
    val outH = headH / headRatio
    val outW = outH * wMm / hMm
    val top = headTop - outH * (1 - headRatio) * 0.42
    val left = box.exactCenterX() - outW / 2
    val pw = (wMm / 25.4 * 300).toInt()
    val ph = (hMm / 25.4 * 300).toInt()
    val out = Bitmap.createBitmap(pw, ph, Bitmap.Config.ARGB_8888)
    val cv = Canvas(out)
    cv.drawColor(bgColor)
    val srcRect = Rect(left.toInt(), top.toInt(), (left + outW).toInt(), (top + outH).toInt())
    cv.drawBitmap(comp, srcRect, Rect(0, 0, pw, ph), Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
    val f = File(ctx().cacheDir, "skenko-foto-${System.currentTimeMillis()}.jpg")
    FileOutputStream(f).use { out.compress(Bitmap.CompressFormat.JPEG, 95, it) }
    val tilt = face.headEulerAngleZ
    return mapOf("uri" to Uri.fromFile(f).toString(), "width" to pw, "height" to ph, "faces" to faces.size, "tilt" to tilt.toDouble())
  }

  private fun findPreview(v: android.view.View): PreviewView? {
    if (v is PreviewView && v.isShown) return v
    if (v is android.view.ViewGroup) for (i in 0 until v.childCount) findPreview(v.getChildAt(i))?.let { return it }
    return null
  }

  private fun findPreviewView(v: android.view.View): android.view.View? {
    if (v.javaClass.name.endsWith("PreviewView")) return v
    if (v is android.view.ViewGroup) for (i in 0 until v.childCount) findPreviewView(v.getChildAt(i))?.let { return it }
    return null
  }

  override fun definition() = ModuleDefinition {
    Name("SkenkoNative")

    // ---- prezentácia na druhej obrazovke ----
    Events("onExternalDisplay", "onDictation")

    // ---- živý náhľad fotoaparátu (hľadanie okrajov papiera) ----
    AsyncFunction("previewFrame") { tag: Int, maxSide: Int ->
      val root = appContext.findView<android.view.View>(tag) ?: return@AsyncFunction null
      val pv = findPreviewView(root) ?: return@AsyncFunction null
      val bmp = try { pv.javaClass.getMethod("getBitmap").invoke(pv) as? Bitmap } catch (_: Exception) { null } ?: return@AsyncFunction null
      val k = minOf(1f, maxSide.toFloat() / maxOf(bmp.width, bmp.height))
      val sw = maxOf(8, (bmp.width * k).toInt())
      val sh = maxOf(8, (bmp.height * k).toInt())
      val small = Bitmap.createScaledBitmap(bmp, sw, sh, true)
      if (small !== bmp) bmp.recycle()
      val out = java.io.ByteArrayOutputStream()
      small.compress(Bitmap.CompressFormat.JPEG, 70, out)
      small.recycle()
      mapOf("b64" to android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP), "w" to sw, "h" to sh)
    }.runOnQueue(Queues.MAIN)

    // živé hľadanie okrajov papiera priamo v Kotline (bez WebView)
    AsyncFunction("previewQuad") { tag: Int, prev: List<Double>?, promise: Promise ->
      // náhľad hľadá v celom okne (spoľahlivejšie než podľa čísla zobrazenia)
      val act = appContext.currentActivity
      var pv: PreviewView? = null
      try { pv = (appContext.findView<android.view.View>(tag))?.let { findPreview(it) } } catch (_: Throwable) {}
      if (pv == null) pv = act?.window?.decorView?.let { findPreview(it) }
      if (pv == null) { promise.resolve(mapOf("status" to "nopreview")); return@AsyncFunction }
      val bmp = try { pv.bitmap } catch (e: Throwable) { null }
      if (bmp == null) { promise.resolve(mapOf("status" to "noframe:" + pv.implementationMode)); return@AsyncFunction }
      Thread {
        try {
          val q = EdgeDetect.detect(bmp, 300, prev?.let { p -> if (p.size == 8) p.toDoubleArray() else null })
          bmp.recycle()
          promise.resolve(mapOf("status" to "ok", "quad" to q?.toList()))
        } catch (e: Throwable) {
          promise.resolve(mapOf("status" to "error", "error" to (e.message ?: e.toString())))
        }
      }.start()
    }.runOnQueue(Queues.MAIN)

    // finálne spracovanie naskenovanej strany v plnom rozlíšení → JPEG (jeden alebo dva pri dvojstrane knihy)
    AsyncFunction("scanRender") { src: String, quad: List<Double>, rot: Int, filter: String, book: Boolean, outDir: String ->
      val path = if (src.startsWith("file://")) android.net.Uri.decode(src.removePrefix("file://")) else src
      val dirPath = if (outDir.startsWith("file://")) android.net.Uri.decode(outDir.removePrefix("file://")) else outDir
      val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      if (path.startsWith("content://")) ctx().contentResolver.openInputStream(android.net.Uri.parse(path))?.use { BitmapFactory.decodeStream(it, null, o) }
      else BitmapFactory.decodeFile(path, o)
      val tries = intArrayOf(3508, 2600, 1800)
      var lastErr: Throwable? = null
      for (maxOut in tries) {
        try {
          var sample = 1
          while (maxOf(o.outWidth, o.outHeight) / (sample * 2) >= maxOut * 1.15) sample *= 2
          val opts = BitmapFactory.Options().apply { inSampleSize = sample; inPreferredConfig = Bitmap.Config.ARGB_8888 }
          var bmp = (if (path.startsWith("content://")) ctx().contentResolver.openInputStream(android.net.Uri.parse(path))?.use { BitmapFactory.decodeStream(it, null, opts) }
            else BitmapFactory.decodeFile(path, opts)) ?: throw IllegalStateException("Fotku sa nepodarilo otvoriť")
          // otočenie podľa EXIF (rovnaké ako v náhľade strany)
          val orient = try {
            if (path.startsWith("content://")) ctx().contentResolver.openInputStream(android.net.Uri.parse(path))?.use { android.media.ExifInterface(it).getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION, 1) } ?: 1
            else android.media.ExifInterface(path).getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION, 1)
          } catch (_: Exception) { 1 }
          val deg = when (orient) { 6 -> 90; 3 -> 180; 8 -> 270; else -> 0 }
          if (deg != 0) {
            val m = android.graphics.Matrix().apply { postRotate(deg.toFloat()) }
            val r = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
            if (r !== bmp) bmp.recycle()
            bmp = r
          }
          val px = IntArray(bmp.width * bmp.height)
          bmp.getPixels(px, 0, bmp.width, 0, 0, bmp.width, bmp.height)
          val srcImg = ScanEnhance.Img(bmp.width, bmp.height, px)
          bmp.recycle()
          var img = ScanEnhance.warp(srcImg, quad.toDoubleArray(), maxOut)
          img = ScanEnhance.rotate(img, rot)
          img = ScanEnhance.enhance(img, filter)
          val parts = if (book && img.w > img.h * 0.9) {
            val hw = img.w / 2
            listOf(0 to hw, hw to img.w - hw)
          } else listOf(0 to img.w)
          val dir = File(dirPath); dir.mkdirs()
          val outs = ArrayList<String>()
          for ((x0, pw) in parts) {
            val b = Bitmap.createBitmap(pw, img.h, Bitmap.Config.ARGB_8888)
            b.setPixels(img.px, x0, img.w, 0, 0, pw, img.h)
            val f = File(dir, "strana-${System.currentTimeMillis()}-${outs.size}.jpg")
            FileOutputStream(f).use { b.compress(Bitmap.CompressFormat.JPEG, if (filter == "bw") 90 else 93, it) }
            b.recycle()
            outs.add("file://" + f.absolutePath)
          }
          return@AsyncFunction outs
        } catch (e: OutOfMemoryError) {
          lastErr = e
          System.gc()
        }
      }
      throw IllegalStateException("Málo pamäte na spracovanie strany: ${lastErr?.message}")
    }

    // okraje papiera na uloženej fotke (rovnaký postup ako v náhľade)
    AsyncFunction("detectQuadFile") { uri: String ->
      val path = if (uri.startsWith("file://")) android.net.Uri.decode(uri.removePrefix("file://")) else uri
      val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(path, o)
      var sample = 1
      while (maxOf(o.outWidth, o.outHeight) / (sample * 2) >= 500) sample *= 2
      val bmp = BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = sample }) ?: return@AsyncFunction null
      val q = EdgeDetect.detect(bmp, 360)
      bmp.recycle()
      q?.toList()
    }

    // ---- úprava nahrávok ----
    AsyncFunction("audioAnalyze") { src: String, windowMs: Int -> AudioEdit.analyze(src, windowMs) }
    AsyncFunction("audioRender") { src: String, dst: String, ranges: List<List<Double>>, gain: Double -> AudioEdit.render(src, dst, ranges, gain) }

    // ---- diktovanie ----
    Function("dictationAvailable") { try { Dictation.available(ctx()) } catch (_: Exception) { false } }
    AsyncFunction("dictationStart") { lang: String ->
      Dictation.start(ctx(), lang) { e -> sendEvent("onDictation", e) }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("dictationFinish") { Dictation.finish() }.runOnQueue(Queues.MAIN)
    AsyncFunction("dictationStop") { Dictation.stop() }.runOnQueue(Queues.MAIN)
    OnStartObserving("onExternalDisplay") {
      try {
        SlideDisplay.listen(ctx()) { on -> sendEvent("onExternalDisplay", mapOf("on" to on)) }
      } catch (_: Exception) {}
    }
    Function("hasExternalDisplay") { try { SlideDisplay.available(ctx()) } catch (_: Exception) { false } }
    AsyncFunction("showExternal") { html: String, baseUrl: String ->
      val act = appContext.currentActivity ?: return@AsyncFunction false
      SlideDisplay.show(act, html, baseUrl)
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("externalEval") { js: String -> SlideDisplay.eval(js) }.runOnQueue(Queues.MAIN)
    AsyncFunction("hideExternal") { SlideDisplay.hide() }.runOnQueue(Queues.MAIN)

    AsyncFunction("identifyLanguage") { text: String ->
      try {
        val client = LanguageIdentification.getClient()
        retryWhileDownloading(60) { Tasks.await(client.identifyLanguage(text), 20, TimeUnit.SECONDS) }
      } catch (e: Exception) {
        "und"
      }
    }

    AsyncFunction("translateLanguages") {
      TranslateLanguage.getAllLanguages()
    }

    AsyncFunction("translate") { lines: List<String>, from: String, to: String ->
      val src = TranslateLanguage.fromLanguageTag(from) ?: throw IllegalArgumentException("Jazyk textu sa nedá preložiť: $from")
      val dst = TranslateLanguage.fromLanguageTag(to) ?: throw IllegalArgumentException("Jazyk sa nedá použiť: $to")
      val tr = Translation.getClient(TranslatorOptions.Builder().setSourceLanguage(src).setTargetLanguage(dst).build())
      try {
        Tasks.await(tr.downloadModelIfNeeded(DownloadConditions.Builder().build()), 300, TimeUnit.SECONDS)
        lines.map { l -> if (l.isBlank()) l else Tasks.await(tr.translate(l), 60, TimeUnit.SECONDS) }
      } finally {
        tr.close()
      }
    }

    AsyncFunction("idPhoto") { uri: String, wMm: Double, hMm: Double, bg: String, headRatio: Double ->
      idPhoto(uri, wMm, hMm, bg, headRatio)
    }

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

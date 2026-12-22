package sk.matusberes.skenkonative

import android.app.Activity
import android.app.Presentation
import android.content.Context
import android.graphics.Color
import android.hardware.display.DisplayManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Display
import android.view.WindowManager
import android.webkit.WebView
import android.webkit.WebViewClient

/**
 * Prezentácia na druhej obrazovke (televízor, projektor – káblom alebo bezdrôtovo).
 * Na pripojenej obrazovke beží vlastný WebView len so snímkami, telefón zostáva pultom prednášajúceho.
 */
object SlideDisplay {
  private var pres: Presentation? = null
  private var web: WebView? = null
  private var loaded = false
  private val queue = mutableListOf<String>()
  private var listening = false

  private fun dm(ctx: Context) = ctx.getSystemService(Context.DISPLAY_SERVICE) as DisplayManager

  fun display(ctx: Context): Display? = dm(ctx).getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION).firstOrNull()

  fun available(ctx: Context) = display(ctx) != null

  fun listen(ctx: Context, cb: (Boolean) -> Unit) {
    if (listening) return
    listening = true
    dm(ctx).registerDisplayListener(
      object : DisplayManager.DisplayListener {
        override fun onDisplayAdded(id: Int) = cb(available(ctx))
        override fun onDisplayRemoved(id: Int) {
          if (pres?.display?.displayId == id) hide()
          cb(available(ctx))
        }
        override fun onDisplayChanged(id: Int) {}
      },
      Handler(Looper.getMainLooper()),
    )
  }

  fun show(act: Activity, html: String, base: String): Boolean {
    hide()
    val d = display(act) ?: return false
    val p =
      object : Presentation(act, d) {
        override fun onCreate(savedInstanceState: Bundle?) {
          super.onCreate(savedInstanceState)
          val w = WebView(context)
          w.setBackgroundColor(Color.BLACK)
          w.settings.javaScriptEnabled = true
          w.settings.domStorageEnabled = true
          w.settings.allowFileAccess = true
          @Suppress("DEPRECATION")
          w.settings.allowFileAccessFromFileURLs = true
          @Suppress("DEPRECATION")
          w.settings.allowUniversalAccessFromFileURLs = true
          w.settings.textZoom = 100
          w.webViewClient =
            object : WebViewClient() {
              override fun onPageFinished(view: WebView?, url: String?) {
                loaded = true
                for (js in queue) view?.evaluateJavascript(js, null)
                queue.clear()
              }
            }
          setContentView(w)
          web = w
          w.loadDataWithBaseURL(base.ifEmpty { null }, html, "text/html", "utf-8", null)
        }
      }
    p.window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    loaded = false
    p.show()
    pres = p
    return true
  }

  fun eval(js: String) {
    val w = web
    if (w != null && loaded) w.evaluateJavascript(js, null) else queue.add(js)
  }

  fun hide() {
    try {
      pres?.dismiss()
    } catch (_: Exception) {}
    pres = null
    try {
      web?.destroy()
    } catch (_: Exception) {}
    web = null
    loaded = false
    queue.clear()
  }
}

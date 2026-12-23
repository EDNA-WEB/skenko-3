package sk.matusberes.skenkonative

import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Spracovanie naskenovanej strany v plnom rozlíšení (bez Androidu – čisté výpočty nad pixelmi ARGB):
 * vyrovnanie perspektívy s vyhladzovaním, vyrovnanie osvetlenia, vyváženie bielej, kontrast a doostrenie.
 */
object ScanEnhance {
  class Img(val w: Int, val h: Int, val px: IntArray)

  // ---------- perspektíva ----------
  /** Homografia, ktorá zobrazí bod výstupu (x,y) na bod zdroja. */
  private fun homography(dst: DoubleArray, src: DoubleArray): DoubleArray {
    // rieši 8×8 sústavu (Gauss) – dst → src
    val a = Array(8) { DoubleArray(9) }
    for (i in 0 until 4) {
      val x = dst[i * 2]; val y = dst[i * 2 + 1]; val u = src[i * 2]; val v = src[i * 2 + 1]
      a[i * 2] = doubleArrayOf(x, y, 1.0, 0.0, 0.0, 0.0, -u * x, -u * y, u)
      a[i * 2 + 1] = doubleArrayOf(0.0, 0.0, 0.0, x, y, 1.0, -v * x, -v * y, v)
    }
    for (c in 0 until 8) {
      var p = c
      for (r in c + 1 until 8) if (abs(a[r][c]) > abs(a[p][c])) p = r
      val t = a[c]; a[c] = a[p]; a[p] = t
      val d = a[c][c]
      if (abs(d) < 1e-12) continue
      for (k in c until 9) a[c][k] /= d
      for (r in 0 until 8) if (r != c) {
        val f = a[r][c]
        if (f != 0.0) for (k in c until 9) a[r][k] -= f * a[c][k]
      }
    }
    return DoubleArray(8) { a[it][8] }
  }

  /**
   * quad = [x0,y0,…,x3,y3] v 0..1 (ľavý horný, pravý horný, pravý dolný, ľavý dolný).
   * maxSide = najdlhšia strana výsledku (napr. 3508 = A4 pri 300 DPI).
   */
  fun warp(src: Img, quad: DoubleArray, maxSide: Int): Img {
    val q = DoubleArray(8) { if (it % 2 == 0) quad[it] * (src.w - 1) else quad[it] * (src.h - 1) }
    fun d(i: Int, j: Int) = hypot(q[i * 2] - q[j * 2], q[i * 2 + 1] - q[j * 2 + 1])
    var ow = max(d(0, 1), d(3, 2))
    var oh = max(d(0, 3), d(1, 2))
    val k = min(1.0, maxSide / max(ow, oh))
    ow *= k; oh *= k
    val W = max(16, ow.roundToInt()); val H = max(16, oh.roundToInt())
    val hm = homography(doubleArrayOf(0.0, 0.0, W - 1.0, 0.0, W - 1.0, H - 1.0, 0.0, H - 1.0), q)
    val out = IntArray(W * H)
    // pri zmenšení viac bodov na pixel (bez zubov a moaré)
    val ss = if (1 / k > 1.6) 2 else 1
    val sp = src.px; val sw = src.w; val sh = src.h
    for (y in 0 until H) {
      for (x in 0 until W) {
        var r = 0.0; var g = 0.0; var b = 0.0
        for (sy in 0 until ss) for (sx in 0 until ss) {
          val fx = x + (sx + 0.5) / ss - 0.5; val fy = y + (sy + 0.5) / ss - 0.5
          val den = hm[6] * fx + hm[7] * fy + 1
          var u = (hm[0] * fx + hm[1] * fy + hm[2]) / den
          var v = (hm[3] * fx + hm[4] * fy + hm[5]) / den
          if (u < 0) u = 0.0; if (v < 0) v = 0.0
          if (u > sw - 1.001) u = sw - 1.001; if (v > sh - 1.001) v = sh - 1.001
          val x0 = u.toInt(); val y0 = v.toInt(); val tx = u - x0; val ty = v - y0
          val i00 = y0 * sw + x0
          val c00 = sp[i00]; val c10 = sp[i00 + 1]; val c01 = sp[i00 + sw]; val c11 = sp[i00 + sw + 1]
          fun ch(c: Int, s: Int) = ((c shr s) and 255).toDouble()
          for (s in intArrayOf(16, 8, 0)) {
            val top = ch(c00, s) + (ch(c10, s) - ch(c00, s)) * tx
            val bot = ch(c01, s) + (ch(c11, s) - ch(c01, s)) * tx
            val vv = top + (bot - top) * ty
            when (s) { 16 -> r += vv; 8 -> g += vv; else -> b += vv }
          }
        }
        val n = (ss * ss).toDouble()
        out[y * W + x] = (0xFF shl 24) or ((r / n).roundToInt() shl 16) or ((g / n).roundToInt() shl 8) or (b / n).roundToInt()
      }
    }
    return Img(W, H, out)
  }

  fun rotate(im: Img, rot: Int): Img {
    val r = ((rot % 360) + 360) % 360
    if (r == 0) return im
    val w = im.w; val h = im.h
    return when (r) {
      90 -> { val o = IntArray(w * h); for (y in 0 until h) for (x in 0 until w) o[x * h + (h - 1 - y)] = im.px[y * w + x]; Img(h, w, o) }
      180 -> { val o = IntArray(w * h); for (i in 0 until w * h) o[w * h - 1 - i] = im.px[i]; Img(w, h, o) }
      else -> { val o = IntArray(w * h); for (y in 0 until h) for (x in 0 until w) o[(w - 1 - x) * h + y] = im.px[y * w + x]; Img(h, w, o) }
    }
  }

  // ---------- pomocné ----------
  private fun boxBlur(src: FloatArray, w: Int, h: Int, r: Int): FloatArray {
    if (r <= 0) return src.copyOf()
    val tmp = FloatArray(src.size); val out = FloatArray(src.size)
    val n = 2 * r + 1
    for (y in 0 until h) {
      var acc = 0f
      for (x in -r..r) acc += src[y * w + min(w - 1, max(0, x))]
      for (x in 0 until w) {
        tmp[y * w + x] = acc / n
        acc += src[y * w + min(w - 1, x + r + 1)] - src[y * w + max(0, x - r)]
      }
    }
    for (x in 0 until w) {
      var acc = 0f
      for (y in -r..r) acc += tmp[min(h - 1, max(0, y)) * w + x]
      for (y in 0 until h) {
        out[y * w + x] = acc / n
        acc += tmp[min(h - 1, y + r + 1) * w + x] - tmp[max(0, y - r) * w + x]
      }
    }
    return out
  }
  /** približne Gaussovské rozmazanie (3× box) */
  private fun gauss(src: FloatArray, w: Int, h: Int, sigma: Double): FloatArray {
    val r = max(1, (sigma * 0.95).roundToInt())
    return boxBlur(boxBlur(boxBlur(src, w, h, r), w, h, r), w, h, r)
  }
  private fun percentile(hist: IntArray, total: Int, p: Double): Int {
    var acc = 0
    val target = total * p
    for (i in hist.indices) { acc += hist[i]; if (acc >= target) return i }
    return hist.size - 1
  }

  /**
   * Odhad jasu papiera (pozadia) v každom mieste: v blokoch vezme svetlú hodnotu (text je tmavý),
   * vyhladí a zväčší späť. Delením týmto odhadom zmizne tieň a nerovnomerné svetlo.
   */
  private fun paperLevel(lum: FloatArray, w: Int, h: Int): FloatArray {
    val B = max(16, max(w, h) / 48)
    val gw = (w + B - 1) / B; val gh = (h + B - 1) / B
    val grid = FloatArray(gw * gh)
    val hist = IntArray(64)
    for (gy in 0 until gh) for (gx in 0 until gw) {
      hist.fill(0); var cnt = 0
      var y = gy * B
      while (y < min(h, gy * B + B)) {
        var x = gx * B
        while (x < min(w, gx * B + B)) { hist[min(63, (lum[y * w + x] / 4).toInt())]++; cnt++; x += 2 }
        y += 2
      }
      var acc = 0; var v = 63
      for (i in 63 downTo 0) { acc += hist[i]; if (acc >= cnt * 0.1) { v = i; break } }
      grid[gy * gw + gx] = v * 4f + 2f
    }
    // ojedinelé tmavé bloky (obrázok, logo) nahradí mediánom susedov – tieň (plynulý) ostane
    var sm = FloatArray(gw * gh)
    val nb = FloatArray(9)
    for (y in 0 until gh) for (x in 0 until gw) {
      var c = 0
      for (dy in -1..1) for (dx in -1..1) {
        val xx = min(gw - 1, max(0, x + dx)); val yy = min(gh - 1, max(0, y + dy))
        nb[c++] = grid[yy * gw + xx]
      }
      nb.sort()
      sm[y * gw + x] = max(grid[y * gw + x], nb[4] * 0.8f).coerceAtMost(nb[4] * 1.1f)
    }
    sm = boxBlur(boxBlur(sm, gw, gh, 1), gw, gh, 1)
    val out = FloatArray(w * h)
    for (y in 0 until h) {
      val fy = min(gh - 1.001f, max(0f, y.toFloat() / B - 0.5f)); val y0 = fy.toInt(); val ty = fy - y0
      val y1 = min(gh - 1, y0 + 1)
      for (x in 0 until w) {
        val fx = min(gw - 1.001f, max(0f, x.toFloat() / B - 0.5f)); val x0 = fx.toInt(); val tx = fx - x0
        val x1 = min(gw - 1, x0 + 1)
        val a = sm[y0 * gw + x0] + (sm[y0 * gw + x1] - sm[y0 * gw + x0]) * tx
        val b = sm[y1 * gw + x0] + (sm[y1 * gw + x1] - sm[y1 * gw + x0]) * tx
        out[y * w + x] = max(30f, a + (b - a) * ty)
      }
    }
    return out
  }

  /** filter: orig | auto | gray | bw | board | noink */
  fun enhance(im: Img, filter: String): Img {
    if (filter == "orig") return sharpenColor(im, 0.35)
    val w = im.w; val h = im.h; val n = w * h
    val R = FloatArray(n); val G = FloatArray(n); val Bc = FloatArray(n); val L = FloatArray(n)
    for (i in 0 until n) {
      val c = im.px[i]
      R[i] = ((c shr 16) and 255).toFloat(); G[i] = ((c shr 8) and 255).toFloat(); Bc[i] = (c and 255).toFloat()
      L[i] = 0.299f * R[i] + 0.587f * G[i] + 0.114f * Bc[i]
    }
    // 1) vyrovnanie osvetlenia (tieň ruky, žiarovka zboku)
    val bg = paperLevel(L, w, h)
    // biela papiera podľa farby pozadia (odstráni žltý / modrý nádych)
    var sr = 0.0; var sg = 0.0; var sb = 0.0; var cnt = 0
    for (i in 0 until n step 7) if (L[i] > bg[i] * 0.9f) { sr += R[i]; sg += G[i]; sb += Bc[i]; cnt++ }
    val wr = if (cnt > 0) (sr / cnt).toFloat() else 1f; val wg = if (cnt > 0) (sg / cnt).toFloat() else 1f; val wb = if (cnt > 0) (sb / cnt).toFloat() else 1f
    val wl = (0.299f * wr + 0.587f * wg + 0.114f * wb).coerceAtLeast(1f)
    val kr = wl / max(1f, wr); val kg = wl / max(1f, wg); val kb = wl / max(1f, wb)
    for (i in 0 until n) {
      val f = 255f / bg[i]
      R[i] = min(255f, R[i] * f * kr); G[i] = min(255f, G[i] * f * kg); Bc[i] = min(255f, Bc[i] * f * kb)
      L[i] = 0.299f * R[i] + 0.587f * G[i] + 0.114f * Bc[i]
    }
    if (filter == "noink") {
      for (i in 0 until n) {
        val mx = max(R[i], max(G[i], Bc[i])); val mn = min(R[i], min(G[i], Bc[i]))
        if (mx > 0 && (mx - mn) / mx > 0.28f && mx - mn > 38) { R[i] = 255f; G[i] = 255f; Bc[i] = 255f; L[i] = 255f }
      }
    }
    when (filter) {
      "bw" -> {
        // po vyrovnaní osvetlenia je papier biely → stačí mäkký prah okolo stredu (tenké, ostré písmo, otvorené „o“, „e“)
        val t = unsharp(tone(gauss(L, w, h, 0.5), n, 0.004, 0.97, 1.0), w, h, max(1.0, w / 1400.0), 0.9)
        return Img(w, h, IntArray(n) {
          val v = (((t[it] - 120f) / 70f).coerceIn(0f, 1f) * 255f).roundToInt()
          (0xFF shl 24) or (v shl 16) or (v shl 8) or v
        })
      }
      "gray" -> {
        val o = tone(gauss(L, w, h, 0.5), n, 0.006, 0.97, 1.25)
        val s = unsharp(o, w, h, max(1.0, w / 1400.0), 0.8)
        return Img(w, h, IntArray(n) {
          var f = s[it]
          if (f > 228f) f += (255f - f) * ((f - 228f) / 16f).coerceAtMost(1f)
          val v = f.roundToInt().coerceIn(0, 255); (0xFF shl 24) or (v shl 16) or (v shl 8) or v
        })
      }
    }
    // 2) farebný dokument: biely papier, sýty tmavý text, živé farby pečiatok a podpisov
    val Lt = tone(gauss(L, w, h, 0.5), n, 0.004, 0.97, if (filter == "board") 1.45 else 1.3)
    val Ls = unsharp(Lt, w, h, max(1.0, w / 1400.0), if (filter == "board") 0.9 else 0.75)
    val sat = if (filter == "board") 1.5f else 1.3f
    val out = IntArray(n)
    for (i in 0 until n) {
      val l0 = max(1f, L[i])
      // farebné miesta (pečiatka, modré pero) stmaví menej, aby ostali živé
      val chroma = max(R[i], max(G[i], Bc[i])) - min(R[i], min(G[i], Bc[i]))
      val cmix = ((chroma - 20f) / 50f).coerceIn(0f, 1f) * 0.65f
      val lsI = Ls[i] + (L[i] - Ls[i]) * cmix
      val k = lsI / l0
      // farba: chroma okolo jasu, mierne zosilnená; papier ostane čisto biely
      // farebnosť (pečiatka, podpis perom) ostane – len sa prenesie na upravený jas
      val kk = min(1.4f, max(0.6f, k))
      var r = lsI + (R[i] - L[i]) * kk * sat
      var g = lsI + (G[i] - L[i]) * kk * sat
      var b = lsI + (Bc[i] - L[i]) * kk * sat
      // papier: čistá biela s jemným prechodom (žiadny šum ani šedé fliačiky)
      if (lsI > 232f && chroma < 25f) { val t = ((lsI - 232f) / 14f).coerceAtMost(1f); r += (255f - r) * t; g += (255f - g) * t; b += (255f - b) * t }
      out[i] = (0xFF shl 24) or (r.roundToInt().coerceIn(0, 255) shl 16) or (g.roundToInt().coerceIn(0, 255) shl 8) or b.roundToInt().coerceIn(0, 255)
    }
    return Img(w, h, out)
  }

  /** tónová krivka: čierny/biely bod z histogramu + stmavenie tmavých tónov (text) */
  private fun tone(L: FloatArray, n: Int, loP: Double, hiP: Double, gamma: Double): FloatArray {
    val hist = IntArray(256)
    for (v in L) hist[v.toInt().coerceIn(0, 255)]++
    val lo = percentile(hist, n, loP).toFloat()
    val hi = max(lo + 40f, percentile(hist, n, hiP).toFloat().coerceAtMost(250f))
    val lut = FloatArray(256)
    for (i in 0 until 256) {
      val t = ((i - lo) / (hi - lo)).coerceIn(0f, 1f).toDouble()
      lut[i] = (255.0 * t.pow(gamma)).toFloat()
    }
    return FloatArray(n) { lut[L[it].toInt().coerceIn(0, 255)] }
  }

  private fun unsharp(L: FloatArray, w: Int, h: Int, sigma: Double, amount: Double): FloatArray {
    val bl = gauss(L, w, h, sigma)
    // prah: šum papiera sa nezosilní, len skutočné hrany písma
    return FloatArray(L.size) {
      val d = L[it] - bl[it]
      val a = if (abs(d) < 3f) 0.0 else amount
      (L[it] + d * a).toFloat().coerceIn(0f, 255f)
    }
  }

  private fun sharpenColor(im: Img, amount: Double): Img {
    val n = im.w * im.h
    val L = FloatArray(n) { val c = im.px[it]; 0.299f * ((c shr 16) and 255) + 0.587f * ((c shr 8) and 255) + 0.114f * (c and 255) }
    val s = unsharp(L, im.w, im.h, max(1.0, im.w / 1400.0), amount)
    return Img(im.w, im.h, IntArray(n) {
      val c = im.px[it]; val d = s[it] - L[it]
      val r = (((c shr 16) and 255) + d).roundToInt().coerceIn(0, 255)
      val g = (((c shr 8) and 255) + d).roundToInt().coerceIn(0, 255)
      val b = ((c and 255) + d).roundToInt().coerceIn(0, 255)
      (0xFF shl 24) or (r shl 16) or (g shl 8) or b
    })
  }

  /** čiernobiely dokument: adaptívny prah s mäkkým prechodom = ostré písmo bez zubov a bez šumu */
  private fun bw(L0: FloatArray, w: Int, h: Int): Img {
    val n = w * h
    val L = gauss(L0, w, h, 0.6)
    val r = max(8, min(w, h) / 40)
    val mean = boxBlur(L, w, h, r)
    val out = IntArray(n)
    for (i in 0 until n) {
      val t = (L[i] - (mean[i] - 9f)) / 12f
      val v = if (t <= 0) 0 else if (t >= 1) 255 else (t * 255).toInt()
      // veľmi svetlé miesta vždy biele (žiadne šedé fliačiky)
      val o = if (L[i] > 235f) 255 else v
      out[i] = (0xFF shl 24) or (o shl 16) or (o shl 8) or o
    }
    return Img(w, h, out)
  }
}

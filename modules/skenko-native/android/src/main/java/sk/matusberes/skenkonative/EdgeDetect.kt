package sk.matusberes.skenkonative

import android.graphics.Bitmap
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Hľadanie okrajov papiera v malom obrázku (živý náhľad fotoaparátu).
 * Rovnaký postup ako v skeneri: hrany (Sobel) → uzavretá oblasť, záloha podľa jasu.
 * Výsledok: 8 čísel (x,y rohov ľavý horný, pravý horný, pravý dolný, ľavý dolný; 0..1) alebo null.
 */
object EdgeDetect {
  private class Cand(val q: DoubleArray, val score: Double, val rank: Int)

  fun detect(src: Bitmap, maxSide: Int = 220): DoubleArray? {
    val k = min(1.0, maxSide.toDouble() / max(src.width, src.height))
    val w = max(8, (src.width * k).toInt())
    val h = max(8, (src.height * k).toInt())
    val bmp = if (w == src.width && h == src.height) src else Bitmap.createScaledBitmap(src, w, h, true)
    val px = IntArray(w * h)
    bmp.getPixels(px, 0, w, 0, 0, w, h)
    if (bmp !== src) bmp.recycle()
    val gray = FloatArray(w * h)
    for (i in px.indices) {
      val c = px[i]
      gray[i] = 0.299f * ((c shr 16) and 255) + 0.587f * ((c shr 8) and 255) + 0.114f * (c and 255)
    }
    val g = blur(gray, w, h, 2)

    // Sobel
    val mag = FloatArray(w * h)
    var mmax = 1f
    for (y in 1 until h - 1) for (x in 1 until w - 1) {
      val i = y * w + x
      val gx = g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1]
      val gy = g[i + w - 1] + 2 * g[i + w] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - w] - g[i - w + 1]
      val m = hypot(gx, gy)
      mag[i] = m
      if (m > mmax) mmax = m
    }
    val scaled = FloatArray(mag.size) { mag[it] / mmax * 255f }
    val et = otsu(scaled) * (mmax / 255f)

    val cands = ArrayList<Cand>()
    for (th in floatArrayOf(max(et, mmax * 0.12f), mmax * 0.07f)) {
      val edge = ByteArray(w * h)
      for (i in edge.indices) if (mag[i] > th) edge[i] = 1
      val thick = ByteArray(w * h)
      for (y in 1 until h - 1) for (x in 1 until w - 1) {
        val i = y * w + x
        if (edge[i].toInt() == 1 || edge[i - 1].toInt() == 1 || edge[i + 1].toInt() == 1 || edge[i - w].toInt() == 1 || edge[i + w].toInt() == 1) thick[i] = 1
      }
      // zaplav pozadie od okrajov – čo ostane, je vnútri uzavretého okraja
      val outside = ByteArray(w * h)
      val st = IntArray(w * h)
      var sp = 0
      fun push(i: Int) {
        if (outside[i].toInt() == 0 && thick[i].toInt() == 0) {
          outside[i] = 1; st[sp++] = i
        }
      }
      for (x in 0 until w) { push(x); push((h - 1) * w + x) }
      for (y in 0 until h) { push(y * w); push(y * w + w - 1) }
      while (sp > 0) {
        val p = st[--sp]
        val x = p % w
        val y = p / w
        if (x > 0) push(p - 1)
        if (x < w - 1) push(p + 1)
        if (y > 0) push(p - w)
        if (y < h - 1) push(p + w)
      }
      val inside = ByteArray(w * h)
      for (i in inside.indices) if (outside[i].toInt() == 0) inside[i] = 1
      quadFrom(largest(inside, w, h), w, h)?.let { cands.add(Cand(it.first, it.second, 0)) }
    }
    // jas – biely papier na tmavom podklade
    val th = otsu(g)
    val bright = ByteArray(w * h)
    for (i in bright.indices) if (g[i] > th) bright[i] = 1
    quadFrom(largest(bright, w, h), w, h)?.let { cands.add(Cand(it.first, it.second, 2)) }

    if (cands.isEmpty()) return null
    val bestEdge = cands.filter { it.rank == 0 }.maxOfOrNull { it.score }
    val pick = if (bestEdge != null) cands.filter { it.rank == 0 && it.score >= bestEdge - 0.03 } else cands
    return pick.maxByOrNull { it.score }?.q
  }

  private fun blur(src: FloatArray, w: Int, h: Int, r: Int): FloatArray {
    val tmp = FloatArray(src.size)
    val out = FloatArray(src.size)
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

  private fun otsu(a: FloatArray): Float {
    val hist = IntArray(256)
    for (v in a) hist[min(255, max(0, v.toInt()))]++
    val total = a.size.toDouble()
    var sum = 0.0
    for (i in 0 until 256) sum += i * hist[i].toDouble()
    var sumB = 0.0
    var wB = 0.0
    var best = 0.0
    var th = 128
    for (i in 0 until 256) {
      wB += hist[i]
      if (wB == 0.0) continue
      val wF = total - wB
      if (wF == 0.0) break
      sumB += i * hist[i].toDouble()
      val mB = sumB / wB
      val mF = (sum - sumB) / wF
      val v = wB * wF * (mB - mF) * (mB - mF)
      if (v > best) { best = v; th = i }
    }
    return th.toFloat()
  }

  private fun largest(mask: ByteArray, w: Int, h: Int): IntArray {
    val lab = IntArray(w * h)
    var best = IntArray(0)
    var id = 0
    val stack = IntArray(w * h)
    val pts = IntArray(w * h)
    for (i in mask.indices) {
      if (mask[i].toInt() == 0 || lab[i] != 0) continue
      id++
      var sp = 0
      var n = 0
      stack[sp++] = i
      lab[i] = id
      while (sp > 0) {
        val p = stack[--sp]
        pts[n++] = p
        val x = p % w
        val y = p / w
        if (x > 0 && mask[p - 1].toInt() == 1 && lab[p - 1] == 0) { lab[p - 1] = id; stack[sp++] = p - 1 }
        if (x < w - 1 && mask[p + 1].toInt() == 1 && lab[p + 1] == 0) { lab[p + 1] = id; stack[sp++] = p + 1 }
        if (y > 0 && mask[p - w].toInt() == 1 && lab[p - w] == 0) { lab[p - w] = id; stack[sp++] = p - w }
        if (y < h - 1 && mask[p + w].toInt() == 1 && lab[p + w] == 0) { lab[p + w] = id; stack[sp++] = p + w }
      }
      if (n > best.size) best = pts.copyOf(n)
    }
    return best
  }

  private fun area4(a: IntArray, b: IntArray, c: IntArray, d: IntArray): Double =
    abs((a[0].toDouble() * b[1] - b[0].toDouble() * a[1]) + (b[0].toDouble() * c[1] - c[0].toDouble() * b[1]) +
      (c[0].toDouble() * d[1] - d[0].toDouble() * c[1]) + (d[0].toDouble() * a[1] - a[0].toDouble() * d[1])) / 2

  private fun quadFrom(pts: IntArray, w: Int, h: Int): Pair<DoubleArray, Double>? {
    if (pts.size < w * h * 0.1) return null
    // obrys: krajné body v každom riadku → konvexný obal
    val minX = IntArray(h) { Int.MAX_VALUE }
    val maxX = IntArray(h) { -1 }
    for (p in pts) {
      val x = p % w
      val y = p / w
      if (x < minX[y]) minX[y] = x
      if (x > maxX[y]) maxX[y] = x
    }
    val P = ArrayList<IntArray>()
    for (y in 0 until h) if (maxX[y] >= 0) { P.add(intArrayOf(minX[y], y)); P.add(intArrayOf(maxX[y], y)) }
    P.sortWith(compareBy<IntArray>({ it[0] }, { it[1] }))
    fun cr(o: IntArray, a: IntArray, b: IntArray) = (a[0] - o[0]).toLong() * (b[1] - o[1]) - (a[1] - o[1]).toLong() * (b[0] - o[0])
    val lo = ArrayList<IntArray>()
    for (p in P) { while (lo.size >= 2 && cr(lo[lo.size - 2], lo[lo.size - 1], p) <= 0) lo.removeAt(lo.size - 1); lo.add(p) }
    val up = ArrayList<IntArray>()
    for (i in P.indices.reversed()) { val p = P[i]; while (up.size >= 2 && cr(up[up.size - 2], up[up.size - 1], p) <= 0) up.removeAt(up.size - 1); up.add(p) }
    val hull = ArrayList<IntArray>()
    hull.addAll(lo.subList(0, max(0, lo.size - 1)))
    hull.addAll(up.subList(0, max(0, up.size - 1)))
    val n = hull.size
    if (n < 4) return null
    val ix = IntArray(4)
    var s0 = Int.MAX_VALUE; var s1 = Int.MIN_VALUE; var s2 = Int.MIN_VALUE; var s3 = Int.MAX_VALUE
    for ((i, p) in hull.withIndex()) {
      if (p[0] + p[1] < s0) { s0 = p[0] + p[1]; ix[0] = i }
      if (p[0] - p[1] > s1) { s1 = p[0] - p[1]; ix[1] = i }
      if (p[0] + p[1] > s2) { s2 = p[0] + p[1]; ix[2] = i }
      if (p[0] - p[1] < s3) { s3 = p[0] - p[1]; ix[3] = i }
    }
    repeat(3) {
      for (kk in 0 until 4) {
        val a = hull[ix[(kk + 3) % 4]]; val c = hull[ix[(kk + 1) % 4]]; val d = hull[ix[(kk + 2) % 4]]
        var best = area4(a, hull[ix[kk]], c, d); var bi = ix[kk]
        for (i in 0 until n) { val v = area4(a, hull[i], c, d); if (v > best + 1e-6) { best = v; bi = i } }
        ix[kk] = bi
      }
    }
    if (ix.toSet().size < 4) return null
    val p4 = ix.map { hull[it] }.toMutableList()
    val cx0 = p4.sumOf { it[0] } / 4.0
    val cy0 = p4.sumOf { it[1] } / 4.0
    p4.sortBy { atan2(it[1] - cy0, it[0] - cx0) }
    var start = 0
    var bs = Int.MAX_VALUE
    for ((i, p) in p4.withIndex()) if (p[0] + p[1] < bs) { bs = p[0] + p[1]; start = i }
    val ord = List(4) { p4[(start + it) % 4] }
    val qa = area4(ord[0], ord[1], ord[2], ord[3])
    val fill = pts.size / max(1.0, qa)
    val raw = DoubleArray(8)
    for (i in 0 until 4) { raw[i * 2] = ord[i][0].toDouble() / (w - 1); raw[i * 2 + 1] = ord[i][1].toDouble() / (h - 1) }
    val cx = (raw[0] + raw[2] + raw[4] + raw[6]) / 4
    val cy = (raw[1] + raw[3] + raw[5] + raw[7]) / 4
    val q = DoubleArray(8)
    for (i in 0 until 4) { q[i * 2] = raw[i * 2] + (cx - raw[i * 2]) * 0.008; q[i * 2 + 1] = raw[i * 2 + 1] + (cy - raw[i * 2 + 1]) * 0.008 }
    var ar = 0.0
    for (i in 0 until 4) { val j = (i + 1) % 4; ar += q[i * 2] * q[j * 2 + 1] - q[j * 2] * q[i * 2 + 1] }
    val area = abs(ar) / 2
    if (area < 0.1 || area > 0.985 || fill < 0.82) return null
    for (kk in 0 until 4) {
      val p = ord[kk]; val a = ord[(kk + 3) % 4]; val b = ord[(kk + 1) % 4]
      val v1x = (a[0] - p[0]).toDouble(); val v1y = (a[1] - p[1]).toDouble()
      val v2x = (b[0] - p[0]).toDouble(); val v2y = (b[1] - p[1]).toDouble()
      val den = hypot(v1x, v1y) * hypot(v2x, v2y)
      val cos = if (den > 0) (v1x * v2x + v1y * v2y) / den else 1.0
      if (abs(cos) > 0.72) return null
    }
    return q to min(1.0, fill) * sqrt(area)
  }
}

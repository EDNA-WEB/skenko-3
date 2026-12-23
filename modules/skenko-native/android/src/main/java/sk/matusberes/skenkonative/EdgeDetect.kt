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
    detectLines(gray, w, h)?.let { return it }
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

  // ---------- priamky: Canny → Hough → najlepší štvoruholník ----------
  private class Ln(val t: Int, val r: Int, val v: Float)

  fun detectLines(gray0: FloatArray, w: Int, h: Int): DoubleArray? {
    val g = blur(blur(gray0, w, h, 1), w, h, 1)
    val n = w * h
    val gx = FloatArray(n); val gy = FloatArray(n); val mag = FloatArray(n)
    for (y in 1 until h - 1) for (x in 1 until w - 1) {
      val i = y * w + x
      val a = g[i + 1 - w] + 2 * g[i + 1] + g[i + 1 + w] - g[i - 1 - w] - 2 * g[i - 1] - g[i - 1 + w]
      val b = g[i - 1 + w] + 2 * g[i + w] + g[i + 1 + w] - g[i - 1 - w] - 2 * g[i - w] - g[i + 1 - w]
      gx[i] = a; gy[i] = b; mag[i] = hypot(a, b)
    }
    val thin = FloatArray(n)
    for (y in 1 until h - 1) for (x in 1 until w - 1) {
      val i = y * w + x
      val m = mag[i]
      if (m < 1f) continue
      var ang = atan2(gy[i].toDouble(), gx[i].toDouble())
      if (ang < 0) ang += Math.PI
      val d = Math.round(ang / Math.PI * 4).toInt() % 4
      val o = when (d) { 0 -> 1; 1 -> w + 1; 2 -> w; else -> w - 1 }
      if (m >= mag[i + o] && m >= mag[i - o]) thin[i] = m
    }
    val vals = ArrayList<Float>()
    var i0 = 0
    while (i0 < n) { if (thin[i0] > 0) vals.add(thin[i0]); i0 += 3 }
    if (vals.size < 50) return null
    vals.sort()
    val hi = vals[(vals.size * 0.8).toInt()]
    val lo = hi * 0.45f
    val edge = ByteArray(n)
    val st = IntArray(n)
    var sp = 0
    for (i in 0 until n) if (thin[i] >= hi) { edge[i] = 1; st[sp++] = i }
    val offs = intArrayOf(-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1)
    while (sp > 0) {
      val p = st[--sp]
      for (o in offs) {
        val q = p + o
        if (q > 0 && q < n && edge[q].toInt() == 0 && thin[q] >= lo) { edge[q] = 1; st[sp++] = q }
      }
    }
    val near = ByteArray(n)
    for (y in 0 until h) for (x in 0 until w) {
      if (edge[y * w + x].toInt() == 0) continue
      for (dy in -2..2) for (dx in -2..2) {
        val xx = x + dx; val yy = y + dy
        if (xx >= 0 && yy >= 0 && xx < w && yy < h) near[yy * w + xx] = 1
      }
    }
    val T = 180
    val diag = Math.ceil(hypot(w.toDouble(), h.toDouble())).toInt()
    val R = 2 * diag + 1
    val acc = FloatArray(T * R)
    val cs = DoubleArray(T) { Math.cos(it * Math.PI / 180) }
    val sn = DoubleArray(T) { Math.sin(it * Math.PI / 180) }
    for (y in 0 until h) for (x in 0 until w) {
      val i = y * w + x
      if (edge[i].toInt() == 0) continue
      var a = Math.toDegrees(atan2(gy[i].toDouble(), gx[i].toDouble()))
      if (a < 0) a += 180.0
      val c = Math.round(a).toInt()
      for (dt in -12..12) {
        val t = (((c + dt) % T) + T) % T
        val r = Math.round(x * cs[t] + y * sn[t]).toInt() + diag
        acc[t * R + r] += 1f
      }
    }
    val minVotes = min(w, h) * 0.12f
    val peaks = ArrayList<Ln>()
    for (t in 0 until T) for (r in 0 until R) {
      val v = acc[t * R + r]
      if (v < minVotes) continue
      var isMax = true
      loop@ for (dt in -3..3) for (dr in -4..4) {
        if (dt == 0 && dr == 0) continue
        val tt = (((t + dt) % T) + T) % T
        val rr = if (t + dt < 0 || t + dt >= T) 2 * diag - r + dr else r + dr
        if (rr < 0 || rr >= R) continue
        val u = acc[tt * R + rr]
        if (u > v || (u == v && (dt < 0 || (dt == 0 && dr < 0)))) { isMax = false; break@loop }
      }
      if (isMax) peaks.add(Ln(t, r - diag, v))
    }
    peaks.sortByDescending { it.v }
    val lines = ArrayList<Ln>()
    val tolR = min(w, h) * 0.04
    for (p in peaks) {
      val dup = lines.any { l ->
        val dtt = abs(l.t - p.t)
        min(dtt, 180 - dtt) < 6 && abs(l.r - (if (dtt > 90) -p.r else p.r)) < tolR
      }
      if (dup) continue
      lines.add(p)
      if (lines.size >= 22) break
    }
    val hor = lines.filter { it.t in 45..134 }.take(9)
    val ver = lines.filter { it.t < 45 || it.t >= 135 }.take(9)
    if (hor.size < 2 || ver.size < 2) return null
    fun inter(a: Ln, b: Ln): DoubleArray? {
      val d = cs[a.t] * sn[b.t] - sn[a.t] * cs[b.t]
      if (abs(d) < 1e-6) return null
      return doubleArrayOf((a.r * sn[b.t] - b.r * sn[a.t]) / d, (cs[a.t] * b.r - cs[b.t] * a.r) / d)
    }
    fun support(p: DoubleArray, q: DoubleArray): Double {
      val L = hypot(q[0] - p[0], q[1] - p[1])
      val N = max(12, min(80, Math.round(L / 3).toInt()))
      var hit = 0; var tot = 0
      for (k in 1 until N) {
        val x = Math.round(p[0] + (q[0] - p[0]) * k / N).toInt()
        val y = Math.round(p[1] + (q[1] - p[1]) * k / N).toInt()
        if (x < 0 || y < 0 || x >= w || y >= h) continue
        tot++
        if (near[y * w + x].toInt() == 1) hit++
      }
      return if (tot < N * 0.5) 0.0 else hit.toDouble() / tot
    }
    fun yOf(l: Ln) = if (abs(sn[l.t]) > 1e-6) (l.r - (w / 2.0) * cs[l.t]) / sn[l.t] else 0.0
    fun xOf(l: Ln) = if (abs(cs[l.t]) > 1e-6) (l.r - (h / 2.0) * sn[l.t]) / cs[l.t] else 0.0
    var best: DoubleArray? = null
    var bestScore = -1.0
    for (a in hor.indices) for (b in a + 1 until hor.size) {
      var top = hor[a]; var bot = hor[b]
      if (yOf(top) > yOf(bot)) { val t = top; top = bot; bot = t }
      if (abs(yOf(bot) - yOf(top)) < h * 0.2) continue
      for (c in ver.indices) for (d in c + 1 until ver.size) {
        var lef = ver[c]; var rig = ver[d]
        if (xOf(lef) > xOf(rig)) { val t = lef; lef = rig; rig = t }
        if (abs(xOf(rig) - xOf(lef)) < w * 0.2) continue
        val P = arrayOf(inter(top, lef), inter(top, rig), inter(bot, rig), inter(bot, lef))
        if (P.any { it == null || it[0] < -w * 0.06 || it[0] > w * 1.06 || it[1] < -h * 0.06 || it[1] > h * 1.06 }) continue
        val Q = P.map { it!! }
        var ok = true
        var sgn = 0.0
        for (k in 0 until 4) {
          val p0 = Q[(k + 3) % 4]; val p1 = Q[k]; val p2 = Q[(k + 1) % 4]
          val v1x = p0[0] - p1[0]; val v1y = p0[1] - p1[1]; val v2x = p2[0] - p1[0]; val v2y = p2[1] - p1[1]
          val cr = v1x * v2y - v1y * v2x
          if (sgn == 0.0) sgn = Math.signum(cr) else if (Math.signum(cr) != sgn) { ok = false; break }
          val den = hypot(v1x, v1y) * hypot(v2x, v2y)
          val cos = if (den > 0) (v1x * v2x + v1y * v2y) / den else 1.0
          if (abs(cos) > 0.6) { ok = false; break }
        }
        if (!ok) continue
        val area = abs((Q[0][0] * Q[1][1] - Q[1][0] * Q[0][1]) + (Q[1][0] * Q[2][1] - Q[2][0] * Q[1][1]) +
          (Q[2][0] * Q[3][1] - Q[3][0] * Q[2][1]) + (Q[3][0] * Q[0][1] - Q[0][0] * Q[3][1])) / 2 / (w.toDouble() * h)
        if (area < 0.12 || area > 0.97) continue
        val s = doubleArrayOf(support(Q[0], Q[1]), support(Q[1], Q[2]), support(Q[2], Q[3]), support(Q[3], Q[0]))
        val mn = s.minOrNull()!!
        val mean = s.average()
        if (mn < 0.3 || mean < 0.5) continue
        val score = mean * sqrt(mn) * (0.55 + 0.45 * sqrt(area))
        if (score > bestScore) {
          bestScore = score
          val out = DoubleArray(8)
          for (k in 0 until 4) {
            out[k * 2] = min(1.0, max(0.0, Q[k][0] / (w - 1)))
            out[k * 2 + 1] = min(1.0, max(0.0, Q[k][1] / (h - 1)))
          }
          best = out
        }
      }
    }
    return best
  }
}

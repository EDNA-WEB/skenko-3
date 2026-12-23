package sk.matusberes.skenkonative

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Úprava zvukových nahrávok (m4a / AAC) priamo v telefóne.
 *  - analyze: dĺžka + priebeh hlasitosti (pre vlnu a hľadanie ticha)
 *  - render:  ponechá zvolené úseky (orezanie, vystrihnutie, rozdelenie, odstránenie ticha)
 *             a voliteľne zosilní. Bez zosilnenia sa úseky kopírujú bez straty kvality.
 */
object AudioEdit {
  private fun path(uri: String): String = if (uri.startsWith("file://")) android.net.Uri.decode(uri.removePrefix("file://")) else uri

  private fun openAudio(src: String): Pair<MediaExtractor, Int> {
    val ex = MediaExtractor()
    ex.setDataSource(path(src))
    for (i in 0 until ex.trackCount) {
      val mime = ex.getTrackFormat(i).getString(MediaFormat.KEY_MIME) ?: continue
      if (mime.startsWith("audio/")) {
        ex.selectTrack(i)
        return ex to i
      }
    }
    ex.release()
    throw IllegalArgumentException("Súbor neobsahuje zvuk")
  }

  /** Dekóduje zvuk na 16-bit PCM a pre každý blok PCM zavolá onPcm(pcm, sampleRate, channels, ptsUs). */
  private fun decode(src: String, onPcm: (ShortArray, Int, Int, Long) -> Unit): Long {
    val (ex, ti) = openAudio(src)
    val fmt = ex.getTrackFormat(ti)
    val durUs = if (fmt.containsKey(MediaFormat.KEY_DURATION)) fmt.getLong(MediaFormat.KEY_DURATION) else 0L
    val dec = MediaCodec.createDecoderByType(fmt.getString(MediaFormat.KEY_MIME)!!)
    dec.configure(fmt, null, null, 0)
    dec.start()
    var sr = fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)
    var ch = fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
    val info = MediaCodec.BufferInfo()
    var inDone = false
    var outDone = false
    try {
      while (!outDone) {
        if (!inDone) {
          val ii = dec.dequeueInputBuffer(10000)
          if (ii >= 0) {
            val buf = dec.getInputBuffer(ii)!!
            val n = ex.readSampleData(buf, 0)
            if (n < 0) {
              dec.queueInputBuffer(ii, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inDone = true
            } else {
              dec.queueInputBuffer(ii, 0, n, ex.sampleTime, 0)
              ex.advance()
            }
          }
        }
        val oi = dec.dequeueOutputBuffer(info, 10000)
        if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
          val of = dec.outputFormat
          sr = of.getInteger(MediaFormat.KEY_SAMPLE_RATE)
          ch = of.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        } else if (oi >= 0) {
          if (info.size > 0) {
            val ob = dec.getOutputBuffer(oi)!!
            ob.position(info.offset)
            ob.limit(info.offset + info.size)
            val sb = ob.order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
            val pcm = ShortArray(sb.remaining())
            sb.get(pcm)
            onPcm(pcm, sr, ch, info.presentationTimeUs)
          }
          dec.releaseOutputBuffer(oi, false)
          if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outDone = true
        }
      }
    } finally {
      try { dec.stop() } catch (_: Exception) {}
      dec.release()
      ex.release()
    }
    return durUs
  }

  /** Hlasitosť po úsekoch dĺžky windowMs (0..1, špička). */
  fun analyze(src: String, windowMs: Int): Map<String, Any> {
    val peaks = ArrayList<Double>()
    var sr = 44100
    var ch = 1
    var win = 0
    var acc = 0
    var peak = 0
    var total = 0L
    decode(src) { pcm, r, c, _ ->
      if (win == 0 || r != sr || c != ch) {
        sr = r; ch = c; win = max(1, sr * windowMs / 1000)
      }
      var i = 0
      while (i < pcm.size) {
        var m = 0
        for (k in 0 until ch) if (i + k < pcm.size) m = max(m, abs(pcm[i + k].toInt()))
        peak = max(peak, m)
        acc++
        total++
        if (acc >= win) {
          peaks.add(peak / 32768.0)
          acc = 0; peak = 0
        }
        i += ch
      }
    }
    if (acc > 0) peaks.add(peak / 32768.0)
    return mapOf("dur" to total.toDouble() / max(1, sr), "peaks" to peaks, "sampleRate" to sr, "channels" to ch)
  }

  private fun inRanges(tUs: Long, r: List<LongArray>): Int {
    for ((i, x) in r.withIndex()) if (tUs >= x[0] && tUs < x[1]) return i
    return -1
  }

  /** ranges = [[začiatok s, koniec s], …] v pôvodnom čase; gain 1 = bez zmeny hlasitosti. */
  fun render(src: String, dst: String, ranges: List<List<Double>>, gain: Double): Map<String, Any> {
    val r = ranges.map { longArrayOf((it[0] * 1e6).toLong(), (it[1] * 1e6).toLong()) }.filter { it[1] > it[0] }.sortedBy { it[0] }
    if (r.isEmpty()) throw IllegalArgumentException("Nič na uloženie")
    val out = File(path(dst))
    out.parentFile?.mkdirs()
    if (out.exists()) out.delete()
    val durUs = if (abs(gain - 1.0) < 0.01) copyLossless(src, out.path, r) else reencode(src, out.path, r, gain)
    return mapOf("dur" to durUs / 1e6)
  }

  private fun copyLossless(src: String, dst: String, r: List<LongArray>): Long {
    val (ex, ti) = openAudio(src)
    val fmt = ex.getTrackFormat(ti)
    val mux = MediaMuxer(dst, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
    val track = mux.addTrack(fmt)
    mux.start()
    val maxSize = if (fmt.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) fmt.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE) else 256 * 1024
    val buf = ByteBuffer.allocate(max(maxSize, 64 * 1024))
    val info = MediaCodec.BufferInfo()
    var outT = 0L
    var lastIdx = -1
    var segOffset = 0L
    var written = 0L
    var lastFrame = 23220L
    var prevPts = -1L
    try {
      while (true) {
        buf.clear()
        val n = ex.readSampleData(buf, 0)
        if (n < 0) break
        val t = ex.sampleTime
        if (prevPts >= 0 && t > prevPts) lastFrame = min(t - prevPts, 200000L)
        prevPts = t
        val idx = inRanges(t, r)
        if (idx >= 0) {
          if (idx != lastIdx) {
            segOffset = outT - (t - 0)
            lastIdx = idx
          }
          val pts = t + segOffset
          info.set(0, n, max(pts, written), ex.sampleFlags and MediaCodec.BUFFER_FLAG_KEY_FRAME)
          mux.writeSampleData(track, buf, info)
          written = info.presentationTimeUs + 1
          outT = pts + lastFrame
        }
        ex.advance()
      }
    } finally {
      try { mux.stop() } catch (_: Exception) {}
      mux.release()
      ex.release()
    }
    return outT
  }

  private fun reencode(src: String, dst: String, r: List<LongArray>, gain: Double): Long {
    var enc: MediaCodec? = null
    var mux: MediaMuxer? = null
    var track = -1
    var muxStarted = false
    var sr = 0
    var ch = 0
    var outFrames = 0L
    val info = MediaCodec.BufferInfo()

    fun drain(end: Boolean) {
      val e = enc ?: return
      while (true) {
        val oi = e.dequeueOutputBuffer(info, if (end) 10000 else 0)
        if (oi == MediaCodec.INFO_TRY_AGAIN_LATER) {
          if (!end) return else continue
        }
        if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
          track = mux!!.addTrack(e.outputFormat)
          mux!!.start()
          muxStarted = true
          continue
        }
        if (oi >= 0) {
          val ob = e.getOutputBuffer(oi)!!
          if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) info.size = 0
          if (info.size > 0 && muxStarted) {
            ob.position(info.offset)
            ob.limit(info.offset + info.size)
            mux!!.writeSampleData(track, ob, info)
          }
          e.releaseOutputBuffer(oi, false)
          if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
        }
      }
    }

    fun feed(samples: ShortArray, count: Int, eos: Boolean) {
      val e = enc!!
      var off = 0
      while (true) {
        val ii = e.dequeueInputBuffer(10000)
        if (ii < 0) {
          drain(false)
          continue
        }
        val ib = e.getInputBuffer(ii)!!
        ib.clear()
        val room = ib.capacity() / 2 / ch * ch
        val take = min(room, count - off)
        if (take > 0) ib.order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().put(samples, off, take)
        val pts = outFrames * 1_000_000L / sr
        off += take
        outFrames += take / ch
        val last = eos && off >= count
        e.queueInputBuffer(ii, 0, take * 2, pts, if (last) MediaCodec.BUFFER_FLAG_END_OF_STREAM else 0)
        drain(false)
        if (off >= count) break
      }
    }

    try {
      decode(src) { pcm, rate, chans, ptsUs ->
        if (enc == null) {
          sr = rate; ch = chans
          val f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, sr, ch)
          f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
          f.setInteger(MediaFormat.KEY_BIT_RATE, if (ch > 1) 192000 else 128000)
          f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 64 * 1024)
          enc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
          enc!!.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
          enc!!.start()
          mux = MediaMuxer(dst, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
        }
        // vyber vzorky v ponechaných úsekoch a zosilni (s mäkkým obmedzením, aby nepraskalo)
        val frames = pcm.size / ch
        val out = ShortArray(pcm.size)
        var n = 0
        for (fi in 0 until frames) {
          val t = ptsUs + fi * 1_000_000L / sr
          if (inRanges(t, r) < 0) continue
          for (k in 0 until ch) {
            var v = pcm[fi * ch + k] * gain
            val a = abs(v)
            if (a > 28000) {
              // mäkké obmedzenie – hlasné miesta sa nezlomia na praskanie
              val over = a - 28000
              v = (if (v > 0) 1 else -1) * (28000 + over / (1 + over / 4767.0))
            }
            out[n++] = v.roundToInt().coerceIn(-32768, 32767).toShort()
          }
        }
        if (n > 0) feed(out, n, false)
      }
      if (enc == null) throw IllegalStateException("Zvuk sa nepodarilo prečítať")
      feed(ShortArray(0), 0, true)
      drain(true)
    } finally {
      try { enc?.stop() } catch (_: Exception) {}
      enc?.release()
      try { if (muxStarted) mux?.stop() } catch (_: Exception) {}
      mux?.release()
    }
    return outFrames * 1_000_000L / max(1, sr)
  }
}

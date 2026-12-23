// Úpravy nahrávky bez straty: zoznam ponechaných úsekov pôvodného súboru (v sekundách).
export type Seg = [number, number];
export type Edl = Seg[];

export const edlLen = (e: Edl) => e.reduce((s, [a, b]) => s + (b - a), 0);

/** Pôvodný čas → čas v upravenej nahrávke (null, ak je miesto vystrihnuté). */
export function toDisp(e: Edl, t: number): number | null {
  let acc = 0;
  for (const [a, b] of e) {
    if (t >= a && t < b) return acc + (t - a);
    acc += b - a;
  }
  return null;
}

/** Čas v upravenej nahrávke → pôvodný čas. */
export function toOrig(e: Edl, d: number): number {
  let acc = 0;
  for (const [a, b] of e) {
    const L = b - a;
    if (d < acc + L) return a + Math.max(0, d - acc);
    acc += L;
  }
  const last = e[e.length - 1];
  return last ? last[1] : 0;
}

/** Úseky pôvodného súboru, ktoré tvoria upravený čas [d1, d2). */
export function slice(e: Edl, d1: number, d2: number): Edl {
  const out: Edl = [];
  let acc = 0;
  for (const [a, b] of e) {
    const L = b - a;
    const s = Math.max(d1, acc);
    const t = Math.min(d2, acc + L);
    if (t - s > 0.0005) out.push([a + (s - acc), a + (t - acc)]);
    acc += L;
  }
  return out;
}

const MIN = 0.05;
const clean = (e: Edl) => e.filter(([a, b]) => b - a >= MIN);

/** Ponechá len výber (orezanie). */
export const keep = (e: Edl, d1: number, d2: number) => clean(slice(e, d1, d2));
/** Vystrihne výber. */
export const cut = (e: Edl, d1: number, d2: number) => clean([...slice(e, 0, d1), ...slice(e, d2, edlLen(e) + 1)]);

/**
 * Úseky bez ticha. peaks = hlasitosť po win sekundách v pôvodnom čase.
 * Ticho = pod prahom aspoň minSil sekúnd; okolo reči nechá rezervu pad.
 */
export function speechRanges(peaks: number[], win: number, minSil = 0.8, pad = 0.18): Edl {
  if (!peaks.length) return [];
  const sorted = [...peaks].sort((x, y) => x - y);
  const floor = sorted[Math.floor(sorted.length * 0.1)] ?? 0;
  const top = sorted[Math.floor(sorted.length * 0.95)] ?? 1;
  const thr = Math.max(0.015, floor + (top - floor) * 0.12);
  const out: Edl = [];
  let i = 0;
  const n = peaks.length;
  while (i < n) {
    if (peaks[i] < thr) {
      let j = i;
      while (j < n && peaks[j] < thr) j++;
      const len = (j - i) * win;
      if (len < minSil) {
        // krátka pauza ostáva
        addRange(out, i * win, j * win);
      }
      i = j;
    } else {
      let j = i;
      while (j < n && peaks[j] >= thr) j++;
      addRange(out, Math.max(0, i * win - pad), Math.min(n * win, j * win + pad));
      i = j;
    }
  }
  return out;
}
function addRange(out: Edl, a: number, b: number) {
  const last = out[out.length - 1];
  if (last && a <= last[1] + 0.001) last[1] = Math.max(last[1], b);
  else out.push([a, b]);
}

/** Prienik úsekov (napr. aktuálne úpravy ∩ reč). */
export function intersect(e: Edl, f: Edl): Edl {
  const out: Edl = [];
  for (const [a, b] of e)
    for (const [c, d] of f) {
      const s = Math.max(a, c);
      const t = Math.min(b, d);
      if (t - s >= MIN) out.push([s, t]);
    }
  return out;
}

/** Vlna z hlasitosti pre zobrazený (upravený) čas – n stĺpcov. */
export function waveFor(e: Edl, peaks: number[], win: number, n: number): number[] {
  const L = edlLen(e);
  if (!L || !peaks.length) return Array(n).fill(0.05);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const d1 = (i / n) * L;
    const d2 = ((i + 1) / n) * L;
    let m = 0;
    for (const [a, b] of slice(e, d1, d2)) {
      const i1 = Math.floor(a / win);
      const i2 = Math.max(i1 + 1, Math.ceil(b / win));
      for (let k = i1; k < i2 && k < peaks.length; k++) m = Math.max(m, peaks[k]);
    }
    out.push(m);
  }
  const top = Math.max(0.05, ...out);
  return out.map((v) => Math.max(0.05, Math.min(1, v / top)));
}

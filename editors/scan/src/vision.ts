// Spracovanie skenov priamo v telefóne – bez Google, bez internetu.
// Hľadanie okrajov papiera, narovnanie (perspektíva) a filtre.

export type Pt = { x: number; y: number };
export type Quad = [Pt, Pt, Pt, Pt]; // ľavý horný, pravý horný, pravý dolný, ľavý dolný (0..1)
export type Filter = 'orig' | 'auto' | 'gray' | 'bw' | 'board' | 'noink';

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('Obrázok sa nepodarilo načítať'));
    im.src = src;
  });
}

function grayOf(img: HTMLImageElement, maxSide: number) {
  const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(8, Math.round(img.naturalWidth * k));
  const h = Math.max(8, Math.round(img.naturalHeight * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const gray = new Float32Array(w * h);
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) gray[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  return { gray, w, h };
}

function blur(src: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = acc / n;
      acc += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / n;
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

function otsu(a: Float32Array) {
  const hist = new Array(256).fill(0);
  for (const v of a) hist[Math.max(0, Math.min(255, v | 0))]++;
  const total = a.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0,
    wB = 0,
    best = 0,
    th = 128;
  for (let i = 0; i < 256; i++) {
    wB += hist[i];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += i * hist[i];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const v = wB * wF * (mB - mF) * (mB - mF);
    if (v > best) {
      best = v;
      th = i;
    }
  }
  return th;
}

/** Najväčšia súvislá oblasť v maske (1 = patrí). Vráti body oblasti. */
function largestComponent(mask: Uint8Array, w: number, h: number) {
  const lab = new Int32Array(w * h);
  let bestPts: number[] = [];
  let id = 0;
  const stack: number[] = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || lab[i]) continue;
    id++;
    const pts: number[] = [];
    stack.push(i);
    lab[i] = id;
    while (stack.length) {
      const p = stack.pop()!;
      pts.push(p);
      const x = p % w,
        y = (p / w) | 0;
      if (x > 0 && mask[p - 1] && !lab[p - 1]) (lab[p - 1] = id), stack.push(p - 1);
      if (x < w - 1 && mask[p + 1] && !lab[p + 1]) (lab[p + 1] = id), stack.push(p + 1);
      if (y > 0 && mask[p - w] && !lab[p - w]) (lab[p - w] = id), stack.push(p - w);
      if (y < h - 1 && mask[p + w] && !lab[p + w]) (lab[p + w] = id), stack.push(p + w);
    }
    if (pts.length > bestPts.length) bestPts = pts;
  }
  return bestPts;
}

/** Obrys oblasti: pre každý riadok krajný ľavý a pravý bod → konvexný obal. */
function hullOf(pts: number[], w: number) {
  const minX = new Map<number, number>(),
    maxX = new Map<number, number>();
  for (const p of pts) {
    const x = p % w,
      y = (p / w) | 0;
    if (!(minX.get(y)! <= x)) minX.set(y, x);
    if (!(maxX.get(y)! >= x)) maxX.set(y, x);
  }
  const P: [number, number][] = [];
  minX.forEach((x, y) => P.push([x, y]));
  maxX.forEach((x, y) => P.push([x, y]));
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [],
    up: [number, number][] = [];
  for (const p of P) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
    lo.push(p);
  }
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i];
    while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop();
    up.push(p);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function area4(a: number[], b: number[], c: number[], d: number[]) {
  return Math.abs((a[0] * b[1] - b[0] * a[1]) + (b[0] * c[1] - c[0] * b[1]) + (c[0] * d[1] - d[0] * c[1]) + (d[0] * a[1] - a[0] * d[1])) / 2;
}

/** Zo bodov oblasti vyberie 4 rohy (štvoruholník s najväčšou plochou v obale) a skontroluje, či dávajú zmysel. */
function quadFrom(pts: number[], w: number, h: number): { q: Quad; score: number } | null {
  if (pts.length < w * h * 0.1) return null;
  const hull = hullOf(pts, w);
  const n = hull.length;
  if (n < 4) return null;
  // štart: extrémy x+y a x−y, potom vylepšovanie každého rohu
  let ix = [0, 0, 0, 0];
  let s0 = Infinity,
    s1 = -Infinity,
    s2 = -Infinity,
    s3 = Infinity;
  hull.forEach(([x, y], i) => {
    if (x + y < s0) (s0 = x + y), (ix[0] = i);
    if (x - y > s1) (s1 = x - y), (ix[1] = i);
    if (x + y > s2) (s2 = x + y), (ix[2] = i);
    if (x - y < s3) (s3 = x - y), (ix[3] = i);
  });
  for (let pass = 0; pass < 3; pass++)
    for (let k = 0; k < 4; k++) {
      const a = hull[ix[(k + 3) % 4]],
        c = hull[ix[(k + 1) % 4]],
        d = hull[ix[(k + 2) % 4]];
      let best = area4(a, hull[ix[k]], c, d),
        bi = ix[k];
      for (let i = 0; i < n; i++) {
        const v = area4(a, hull[i], c, d);
        if (v > best + 1e-6) (best = v), (bi = i);
      }
      ix[k] = bi;
    }
  if (new Set(ix).size < 4) return null;
  // poradie: ľavý horný, pravý horný, pravý dolný, ľavý dolný
  const pts4 = ix.map((i) => hull[i]);
  const cx0 = pts4.reduce((s, p) => s + p[0], 0) / 4,
    cy0 = pts4.reduce((s, p) => s + p[1], 0) / 4;
  pts4.sort((a, b) => Math.atan2(a[1] - cy0, a[0] - cx0) - Math.atan2(b[1] - cy0, b[0] - cx0));
  let start = 0,
    bs = Infinity;
  pts4.forEach((p, i) => {
    if (p[0] + p[1] < bs) (bs = p[0] + p[1]), (start = i);
  });
  const ord = [0, 1, 2, 3].map((k) => pts4[(start + k) % 4]);
  const qa = area4(ord[0], ord[1], ord[2], ord[3]);
  const fill = pts.length / Math.max(1, qa);
  const raw = ord.map(([x, y]) => ({ x: x / (w - 1), y: y / (h - 1) })) as Quad;
  const cx = raw.reduce((s, p) => s + p.x, 0) / 4,
    cy = raw.reduce((s, p) => s + p.y, 0) / 4;
  // jemne dovnútra – aby na okraji neostal pásik stola
  const q = raw.map((p) => ({ x: p.x + (cx - p.x) * 0.008, y: p.y + (cy - p.y) * 0.008 })) as Quad;
  const area = polyArea(q);
  if (area < 0.1 || area > 0.985 || fill < 0.82) return null;
  // uhly – papier nemá byť „motýlik“ ani extrémne skosený
  for (let k = 0; k < 4; k++) {
    const p = ord[k],
      a = ord[(k + 3) % 4],
      b = ord[(k + 1) % 4];
    const v1 = [a[0] - p[0], a[1] - p[1]],
      v2 = [b[0] - p[0], b[1] - p[1]];
    const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(v1[0], v1[1]) * Math.hypot(v2[0], v2[1]) || 1);
    if (Math.abs(cos) > 0.72) return null;
  }
  return { q, score: Math.min(1, fill) * Math.sqrt(area) };
}

export function polyArea(q: Quad) {
  let a = 0;
  for (let i = 0; i < 4; i++) {
    const p = q[i],
      n = q[(i + 1) % 4];
    a += p.x * n.y - n.x * p.y;
  }
  return Math.abs(a) / 2;
}

/** Nájde okraje dokumentu na fotke. Keď si nie je istý, vráti rám s malým okrajom. */
export function detect(img: HTMLImageElement, fast = false): { quad: Quad; found: boolean } {
  const { gray, w, h } = grayOf(img, fast ? 220 : 360);
  // 1) priamky – najpresnejšie a najodolnejšie
  const byLines = detectLines(gray, w, h);
  if (byLines) return { quad: byLines.quad, found: true };
  const g = blur(gray, w, h, 2);
  // 1) hrany (Sobel) – papier na podobne svetlom stole
  const mag = new Float32Array(w * h);
  let mmax = 1;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1];
      const gy = g[i + w - 1] + 2 * g[i + w] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - w] - g[i - w + 1];
      const m = Math.hypot(gx, gy);
      mag[i] = m;
      if (m > mmax) mmax = m;
    }
  const et = otsu(mag.map((v) => (v / mmax) * 255)) * (mmax / 255);
  // kandidáti: hrany sú najpresnejšie (pri slabšom zhrubnutí), jas a farba len ako záloha
  const cands: { q: Quad; score: number; rank: number }[] = [];
  let rank = 0;
  const tryMask = (m: Uint8Array) => {
    const r = quadFrom(largestComponent(m, w, h), w, h);
    if (r) cands.push({ ...r, rank });
  };
  // 1) hrany (Sobel) pri viacerých citlivostiach – papier na podobne svetlom stole, rozmazaná fotka
  for (const th of fast ? [Math.max(et, mmax * 0.12), mmax * 0.07] : [Math.max(et, mmax * 0.12), mmax * 0.07, mmax * 0.2, mmax * 0.04])
    for (const dil of fast ? [1] : [1, 2]) {
      rank = dil === 1 ? 0 : 1;
      const edge = new Uint8Array(w * h);
      for (let i = 0; i < edge.length; i++) edge[i] = mag[i] > th ? 1 : 0;
      let thick = edge;
      for (let k = 0; k < dil; k++) {
        const t2 = new Uint8Array(w * h);
        for (let y = 1; y < h - 1; y++)
          for (let x = 1; x < w - 1; x++) {
            const i = y * w + x;
            if (thick[i] || thick[i - 1] || thick[i + 1] || thick[i - w] || thick[i + w]) t2[i] = 1;
          }
        thick = t2;
      }
      // zaplav pozadie od okrajov fotky – čo sa nezaplaví, je vnútri uzavretého okraja (papier)
      const outside = new Uint8Array(w * h);
      const st: number[] = [];
      const push = (i: number) => {
        if (!outside[i] && !thick[i]) {
          outside[i] = 1;
          st.push(i);
        }
      };
      for (let x = 0; x < w; x++) push(x), push((h - 1) * w + x);
      for (let y = 0; y < h; y++) push(y * w), push(y * w + w - 1);
      while (st.length) {
        const p = st.pop()!;
        const x = p % w,
          y = (p / w) | 0;
        if (x > 0) push(p - 1);
        if (x < w - 1) push(p + 1);
        if (y > 0) push(p - w);
        if (y < h - 1) push(p + w);
      }
      const inside = new Uint8Array(w * h);
      for (let i = 0; i < inside.length; i++) inside[i] = outside[i] ? 0 : 1;
      tryMask(inside);
    }
  // 2) jas – biely papier na tmavšom podklade (aj keď papier presahuje okraj fotky)
  rank = 2;
  const g2 = blur(gray, w, h, 5);
  for (const src of fast ? [g] : [g, g2]) {
    const th = otsu(src);
    for (const off of fast ? [0] : [0, -12, 12]) {
      const bright = new Uint8Array(w * h);
      for (let i = 0; i < bright.length; i++) bright[i] = src[i] > th + off ? 1 : 0;
      tryMask(bright);
    }
  }
  rank = 3;
  // 3) farba podobná stredu fotky (papier je zvyčajne v strede záberu)
  if (!fast) {
    const cxp = (w / 2) | 0,
      cyp = (h / 2) | 0;
    let ref = 0,
      cnt = 0;
    for (let y = cyp - 8; y <= cyp + 8; y++) for (let x = cxp - 8; x <= cxp + 8; x++) (ref += g2[y * w + x]), cnt++;
    ref /= cnt;
    for (const tol of [25, 40]) {
      const m = new Uint8Array(w * h);
      for (let i = 0; i < m.length; i++) m[i] = Math.abs(g2[i] - ref) < tol ? 1 : 0;
      tryMask(m);
    }
  }
  const top = Math.min(...cands.map((c) => c.rank));
  const pool = cands.filter((c) => c.rank === top);
  const bestEdge = Math.max(0, ...cands.filter((c) => c.rank <= 1).map((c) => c.score));
  // rozumný kandidát z hrán (d1), inak d2, inak jas/farba
  const ok1 = cands.filter((c) => c.rank === 0 && c.score >= bestEdge - 0.03);
  const ok2 = cands.filter((c) => c.rank === 1 && c.score >= bestEdge - 0.03);
  const pick = ok1.length ? ok1 : ok2.length ? ok2 : pool;
  pick.sort((a, b) => b.score - a.score);
  cands.length = 0;
  cands.push(...pick);
  const q = cands[0]?.q;
  if (q) return { quad: q, found: true };
  return {
    quad: [
      { x: 0.04, y: 0.04 },
      { x: 0.96, y: 0.04 },
      { x: 0.96, y: 0.96 },
      { x: 0.04, y: 0.96 },
    ],
    found: false,
  };
}

/** Homografia zo štvorca výstupu do štvoruholníka na fotke. */
function homography(src: Pt[], dst: Pt[]) {
  // rieši 8 neznámych: dst -> src
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = dst[i];
    const { x: u, y: v } = src[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  // Gaussova eliminácia
  const n = 8;
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    [b[c], b[piv]] = [b[piv], b[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const h = b.map((v, i) => v / A[i][i]);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Narovná dokument podľa rohov a použije filter. Vráti plátno s výsledkom. */
export function warp(img: HTMLImageElement, quad: Quad, rot: number, filter: Filter, maxSide = 2400): HTMLCanvasElement {
  const W0 = img.naturalWidth,
    H0 = img.naturalHeight;
  const q = quad.map((p) => ({ x: p.x * W0, y: p.y * H0 })) as Quad;
  let ow = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
  let oh = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  const k = Math.min(1, maxSide / Math.max(ow, oh));
  ow = Math.max(16, Math.round(ow * k));
  oh = Math.max(16, Math.round(oh * k));
  const sc = document.createElement('canvas');
  sc.width = W0;
  sc.height = H0;
  const sg = sc.getContext('2d', { willReadFrequently: true })!;
  sg.drawImage(img, 0, 0);
  const sd = sg.getImageData(0, 0, W0, H0).data;
  const H = homography(q, [
    { x: 0, y: 0 },
    { x: ow, y: 0 },
    { x: ow, y: oh },
    { x: 0, y: oh },
  ]);
  const out = new ImageData(ow, oh);
  const od = out.data;
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      const den = H[6] * x + H[7] * y + 1;
      let u = (H[0] * x + H[1] * y + H[2]) / den;
      let v = (H[3] * x + H[4] * y + H[5]) / den;
      if (u < 0) u = 0;
      if (v < 0) v = 0;
      if (u > W0 - 1.001) u = W0 - 1.001;
      if (v > H0 - 1.001) v = H0 - 1.001;
      const x0 = u | 0,
        y0 = v | 0,
        fx = u - x0,
        fy = v - y0;
      const i00 = (y0 * W0 + x0) * 4,
        i10 = i00 + 4,
        i01 = i00 + W0 * 4,
        i11 = i01 + 4;
      const o = (y * ow + x) * 4;
      for (let c = 0; c < 3; c++) {
        const a = sd[i00 + c] + (sd[i10 + c] - sd[i00 + c]) * fx;
        const bb = sd[i01 + c] + (sd[i11 + c] - sd[i01 + c]) * fx;
        od[o + c] = a + (bb - a) * fy;
      }
      od[o + 3] = 255;
    }
  }
  applyFilter(out, filter);
  const oc = document.createElement('canvas');
  oc.width = ow;
  oc.height = oh;
  oc.getContext('2d')!.putImageData(out, 0, 0);
  return rotate(oc, rot);
}

export function rotate(c: HTMLCanvasElement, rot: number) {
  const r = ((rot % 360) + 360) % 360;
  if (!r) return c;
  const o = document.createElement('canvas');
  o.width = r === 180 ? c.width : c.height;
  o.height = r === 180 ? c.height : c.width;
  const g = o.getContext('2d')!;
  g.translate(o.width / 2, o.height / 2);
  g.rotate((r * Math.PI) / 180);
  g.drawImage(c, -c.width / 2, -c.height / 2);
  return o;
}

function percentile(hist: number[], total: number, p: number) {
  let acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc >= total * p) return i;
  }
  return 255;
}

/** Vyrovná nerovnomerné osvetlenie (tieň od ruky/telefónu) – papier bude všade rovnako biely. */
function flattenLight(im: ImageData) {
  const w = im.width,
    h = im.height,
    d = im.data;
  const B = 24;
  const gw = Math.ceil(w / B),
    gh = Math.ceil(h / B);
  const grid = new Float32Array(gw * gh);
  // pre každý blok: jas papiera ≈ 90. percentil (text je tmavý, papier svetlý)
  const hist = new Uint32Array(64);
  for (let gy = 0; gy < gh; gy++)
    for (let gx = 0; gx < gw; gx++) {
      hist.fill(0);
      let cnt = 0;
      for (let y = gy * B; y < Math.min(h, gy * B + B); y += 2)
        for (let x = gx * B; x < Math.min(w, gx * B + B); x += 2) {
          const j = (y * w + x) * 4;
          hist[((0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]) / 4) | 0]++;
          cnt++;
        }
      let acc = 0,
        v = 63;
      for (let i = 63; i >= 0; i--) {
        acc += hist[i];
        if (acc >= cnt * 0.12) {
          v = i;
          break;
        }
      }
      grid[gy * gw + gx] = v * 4 + 2;
    }
  // vyhladenie mriežky (bloky s veľa textom nesmú stmaviť okolie)
  const sm = blur(grid, gw, gh, 2);
  const glob = Math.max(...Array.from(sm));
  for (let y = 0; y < h; y++) {
    const fy = Math.min(gh - 1.001, Math.max(0, y / B - 0.5));
    const y0 = fy | 0,
      ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(gw - 1.001, Math.max(0, x / B - 0.5));
      const x0 = fx | 0,
        tx = fx - x0;
      const a = sm[y0 * gw + x0] + (sm[y0 * gw + x0 + 1] - sm[y0 * gw + x0]) * tx;
      const b = sm[(y0 + 1) * gw + x0] + (sm[(y0 + 1) * gw + x0 + 1] - sm[(y0 + 1) * gw + x0]) * tx;
      const bg = Math.max(40, a + (b - a) * ty);
      const k = Math.min(3, glob / bg);
      const j = (y * w + x) * 4;
      d[j] = Math.min(255, d[j] * k);
      d[j + 1] = Math.min(255, d[j + 1] * k);
      d[j + 2] = Math.min(255, d[j + 2] * k);
    }
  }
}

export function applyFilter(im: ImageData, f: Filter) {
  const d = im.data;
  const n = im.width * im.height;
  if (f === 'orig') return;
  flattenLight(im);
  if (f === 'noink') {
    // odstráni modré a červené pero – ostane čierna tlač
    for (let j = 0; j < d.length; j += 4) {
      const r = d[j], g = d[j + 1], b = d[j + 2];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const sat = mx ? (mx - mn) / mx : 0;
      if (sat > 0.28 && mx - mn > 38) d[j] = d[j + 1] = d[j + 2] = 255;
    }
  }
  if (f === 'auto' || f === 'board' || f === 'noink') {
    // vyváženie bielej a kontrast – papier biely, text sýty, farby ostanú
    for (let c = 0; c < 3; c++) {
      const hist = new Array(256).fill(0);
      for (let i = c; i < d.length; i += 4) hist[d[i]]++;
      const lo = percentile(hist, n, 0.01);
      const hi = Math.max(lo + 30, percentile(hist, n, 0.94));
      const s = 255 / (hi - lo);
      for (let i = c; i < d.length; i += 4) d[i] = Math.max(0, Math.min(255, (d[i] - lo) * s));
    }
    if (f === 'board') {
      // tabuľa / plátno: silnejší kontrast a sýtejšie farby fixiek
      for (let j = 0; j < d.length; j += 4) {
        const l = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
        for (let c = 0; c < 3; c++) {
          let v = l + (d[j + c] - l) * 1.6;
          v = v > 200 ? 255 : v * 0.92;
          d[j + c] = Math.max(0, Math.min(255, v));
        }
      }
    }
    return;
  }
  const gray = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) gray[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  if (f === 'gray') {
    const hist = new Array(256).fill(0);
    for (const v of gray) hist[v | 0]++;
    const lo = percentile(hist, n, 0.01),
      hi = Math.max(lo + 30, percentile(hist, n, 0.95));
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const v = Math.max(0, Math.min(255, ((gray[i] - lo) * 255) / (hi - lo)));
      d[j] = d[j + 1] = d[j + 2] = v;
    }
    return;
  }
  // 'bw' – dokument: adaptívny prah (ostrý čierny text na bielom), jemné hrany
  const w = im.width,
    h = im.height;
  const r = Math.max(8, Math.round(Math.min(w, h) / 40));
  const ii = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x];
      ii[(y + 1) * (w + 1) + x + 1] = ii[y * (w + 1) + x + 1] + row;
    }
  }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r),
      y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r),
        x1 = Math.min(w, x + r + 1);
      const s = ii[y1 * (w + 1) + x1] - ii[y0 * (w + 1) + x1] - ii[y1 * (w + 1) + x0] + ii[y0 * (w + 1) + x0];
      const mean = s / ((x1 - x0) * (y1 - y0));
      const v = gray[y * w + x];
      // plynulý prechod okolo prahu = hladké písmo bez zubov
      const t = (v - (mean - 12)) / 14;
      const o = t <= 0 ? 0 : t >= 1 ? 255 : t * 255;
      const j = (y * w + x) * 4;
      d[j] = d[j + 1] = d[j + 2] = o;
    }
  }
}

// ---------- hárok odpovedí (sken testov) ----------
// Rozloženie v mm na A4 – musí sedieť s hárkom, ktorý tlačí appka (src/omr.ts).
export const OMR = { mark: [[14, 14], [196, 14], [196, 283], [14, 283]], colX: 22, colStep: 62, rowY: 62, rowStep: 10.5, bubX: 16, bubStep: 10, r: 3.2 };
export function omrCols(n: number) {
  return n <= 20 ? 1 : n <= 40 ? 2 : 3;
}

/** Prečíta zaškrtnuté odpovede (A–D) z narovnaného hárku. */
export function readOmr(img: HTMLImageElement, quad: Quad, rot: number, n: number): string[] {
  const c = warp(img, quad, rot, 'orig', 1400);
  const W = c.width, H = c.height;
  const d = c.getContext('2d')!.getImageData(0, 0, W, H).data;
  const g = new Float32Array(W * H);
  for (let i = 0, j = 0; i < W * H; i++, j += 4) g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  // značky v rohoch: najväčší tmavý štvorček v každom rohu
  const marks: Pt[] = [];
  for (let k = 0; k < 4; k++) {
    const x0 = k === 0 || k === 3 ? 0 : Math.floor(W * 0.7), x1 = k === 0 || k === 3 ? Math.ceil(W * 0.3) : W;
    const y0 = k < 2 ? 0 : Math.floor(H * 0.75), y1 = k < 2 ? Math.ceil(H * 0.25) : H;
    const ww = x1 - x0, hh = y1 - y0;
    const vals: number[] = [];
    for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) vals.push(g[y * W + x]);
    vals.sort((a, b) => a - b);
    const paper = vals[Math.floor(vals.length * 0.9)];
    const thr = Math.min(paper * 0.55, 120);
    const lab = new Int32Array(ww * hh).fill(-1);
    let best: { cx: number; cy: number; score: number } | null = null;
    const expect = (8 / 210) * W;
    for (let y = 0; y < hh; y++)
      for (let x = 0; x < ww; x++) {
        const i = y * ww + x;
        if (lab[i] !== -1 || g[(y + y0) * W + x + x0] > thr) continue;
        // vyplnenie oblasti
        const st = [i];
        lab[i] = 1;
        let cnt = 0, sx = 0, sy = 0, mnx = x, mxx = x, mny = y, mxy = y;
        while (st.length) {
          const q = st.pop()!;
          const qx = q % ww, qy = (q / ww) | 0;
          cnt++;
          sx += qx;
          sy += qy;
          if (qx < mnx) mnx = qx;
          if (qx > mxx) mxx = qx;
          if (qy < mny) mny = qy;
          if (qy > mxy) mxy = qy;
          for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = qx + ax, ny = qy + ay;
            if (nx < 0 || ny < 0 || nx >= ww || ny >= hh) continue;
            const ni = ny * ww + nx;
            if (lab[ni] !== -1 || g[(ny + y0) * W + nx + x0] > thr) continue;
            lab[ni] = 1;
            st.push(ni);
          }
        }
        const bw = mxx - mnx + 1, bh = mxy - mny + 1;
        const fill = cnt / (bw * bh), asp = bw / bh;
        const sizeOk = bw > expect * 0.45 && bw < expect * 2.2;
        if (fill > 0.6 && asp > 0.6 && asp < 1.6 && sizeOk) {
          const score = cnt * fill;
          if (!best || score > best.score) best = { cx: x0 + sx / cnt, cy: y0 + sy / cnt, score };
        }
      }
    if (!best) throw new Error('Na hárku som nenašiel štyri čierne štvorčeky v rohoch. Odfoť celý hárok.');
    marks.push({ x: best.cx, y: best.cy });
  }
  const M = OMR.mark;
  const map = (X: number, Y: number): Pt => {
    const u = (X - M[0][0]) / (M[1][0] - M[0][0]), v = (Y - M[0][1]) / (M[3][1] - M[0][1]);
    return {
      x: (1 - u) * (1 - v) * marks[0].x + u * (1 - v) * marks[1].x + u * v * marks[2].x + (1 - u) * v * marks[3].x,
      y: (1 - u) * (1 - v) * marks[0].y + u * (1 - v) * marks[1].y + u * v * marks[2].y + (1 - u) * v * marks[3].y,
    };
  };
  const pxPerMm = Math.hypot(marks[1].x - marks[0].x, marks[1].y - marks[0].y) / (M[1][0] - M[0][0]);
  const rr = Math.max(2, 2.1 * pxPerMm);
  // úroveň papiera = medzi bublinkami
  const sample = (p: Pt, r: number) => {
    let s = 0, k = 0;
    for (let y = Math.round(p.y - r); y <= p.y + r; y++)
      for (let x = Math.round(p.x - r); x <= p.x + r; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H || (x - p.x) ** 2 + (y - p.y) ** 2 > r * r) continue;
        s += g[y * W + x];
        k++;
      }
    return k ? s / k : 255;
  };
  const cols = omrCols(n), rows = Math.ceil(n / cols);
  const out: string[] = [];
  for (let q = 0; q < n; q++) {
    const col = Math.floor(q / rows), row = q % rows;
    const X0 = OMR.colX + col * OMR.colStep, Y = OMR.rowY + row * OMR.rowStep;
    const paper = sample(map(X0 + OMR.bubX + 4 * OMR.bubStep - 3, Y), rr * 0.8);
    const dk = [0, 1, 2, 3].map((k) => 1 - sample(map(X0 + OMR.bubX + k * OMR.bubStep, Y), rr) / Math.max(60, paper));
    const srt = [...dk].sort((a, b) => b - a);
    if (srt[0] < 0.3) out.push('');
    else if (srt[1] > 0.3 && srt[0] - srt[1] < 0.15) out.push('*');
    else out.push('ABCD'[dk.indexOf(srt[0])]);
  }
  return out;
}

// ---------- hľadanie okrajov podľa priamok (ako profesionálne skenery) ----------
/**
 * Hrany (Canny) → priamky (Houghova transformácia) → najlepší štvoruholník z 2 „vodorovných“ a 2 „zvislých“ priamok,
 * ktorého strany ležia na skutočných hranách. Odolné voči ruke, tieňu, svetlej stene aj rozmazaniu.
 */
export function detectLines(gray0: Float32Array, w: number, h: number): { quad: Quad; score: number } | null {
  const g = blur(blur(gray0, w, h, 1), w, h, 1);
  const n = w * h;
  const gx = new Float32Array(n),
    gy = new Float32Array(n),
    mag = new Float32Array(n);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const a = g[i + 1 - w] + 2 * g[i + 1] + g[i + 1 + w] - g[i - 1 - w] - 2 * g[i - 1] - g[i - 1 + w];
      const b = g[i - 1 + w] + 2 * g[i + w] + g[i + 1 + w] - g[i - 1 - w] - 2 * g[i - w] - g[i + 1 - w];
      gx[i] = a;
      gy[i] = b;
      mag[i] = Math.hypot(a, b);
    }
  // potlačenie nemaxím – tenké hrany
  const thin = new Float32Array(n);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const m = mag[i];
      if (m < 1) continue;
      const ang = Math.atan2(gy[i], gx[i]);
      let d = Math.round(((ang < 0 ? ang + Math.PI : ang) / Math.PI) * 4) % 4;
      const o = d === 0 ? 1 : d === 1 ? w + 1 : d === 2 ? w : w - 1;
      if (m >= mag[i + o] && m >= mag[i - o]) thin[i] = m;
    }
  // prahy z rozloženia síl hrán
  const vals: number[] = [];
  for (let i = 0; i < n; i += 3) if (thin[i] > 0) vals.push(thin[i]);
  if (vals.length < 50) return null;
  vals.sort((a, b) => a - b);
  const hi = vals[Math.floor(vals.length * 0.8)];
  const lo = hi * 0.45;
  const edge = new Uint8Array(n);
  const st: number[] = [];
  for (let i = 0; i < n; i++)
    if (thin[i] >= hi) {
      edge[i] = 1;
      st.push(i);
    }
  while (st.length) {
    const p = st.pop()!;
    for (const o of [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1]) {
      const q = p + o;
      if (q > 0 && q < n && !edge[q] && thin[q] >= lo) {
        edge[q] = 1;
        st.push(q);
      }
    }
  }
  // hrana „v blízkosti“ (±2 px) pre hodnotenie strán
  const near = new Uint8Array(n);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!edge[y * w + x]) continue;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx,
            yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h) near[yy * w + xx] = 1;
        }
    }
  // Hough: θ 0..179°, hlasujú len smery blízko smeru gradientu
  const T = 180;
  const diag = Math.ceil(Math.hypot(w, h));
  const R = 2 * diag + 1;
  const acc = new Float32Array(T * R);
  const cs = new Float32Array(T),
    sn = new Float32Array(T);
  for (let t = 0; t < T; t++) {
    cs[t] = Math.cos((t * Math.PI) / 180);
    sn[t] = Math.sin((t * Math.PI) / 180);
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!edge[i]) continue;
      let a = (Math.atan2(gy[i], gx[i]) * 180) / Math.PI;
      if (a < 0) a += 180;
      const c = Math.round(a);
      for (let dt = -12; dt <= 12; dt++) {
        const t = (((c + dt) % T) + T) % T;
        const r = Math.round(x * cs[t] + y * sn[t]) + diag;
        acc[t * R + r] += 1;
      }
    }
  // vrcholy
  type Ln = { t: number; r: number; v: number };
  const minVotes = Math.min(w, h) * 0.12;
  const peaks: Ln[] = [];
  for (let t = 0; t < T; t++)
    for (let r = 0; r < R; r++) {
      const v = acc[t * R + r];
      if (v < minVotes) continue;
      let isMax = true;
      for (let dt = -3; dt <= 3 && isMax; dt++)
        for (let dr = -4; dr <= 4; dr++) {
          if (!dt && !dr) continue;
          const tt = (((t + dt) % T) + T) % T;
          const rr = t + dt < 0 || t + dt >= T ? 2 * diag - r + dr : r + dr;
          if (rr < 0 || rr >= R) continue;
          const u = acc[tt * R + rr];
          if (u > v || (u === v && (dt < 0 || (dt === 0 && dr < 0)))) {
            isMax = false;
            break;
          }
        }
      if (isMax) peaks.push({ t, r: r - diag, v });
    }
  peaks.sort((a, b) => b.v - a.v);
  // zlúč takmer rovnaké priamky
  const lines: Ln[] = [];
  for (const p of peaks) {
    if (lines.some((l) => Math.min(Math.abs(l.t - p.t), 180 - Math.abs(l.t - p.t)) < 6 && Math.abs(l.r - (Math.abs(l.t - p.t) > 90 ? -p.r : p.r)) < Math.min(w, h) * 0.04)) continue;
    lines.push(p);
    if (lines.length >= 22) break;
  }
  const hor = lines.filter((l) => l.t >= 45 && l.t < 135).slice(0, 9);
  const ver = lines.filter((l) => l.t < 45 || l.t >= 135).slice(0, 9);
  if (hor.length < 2 || ver.length < 2) return null;
  const inter = (a: Ln, b: Ln): [number, number] | null => {
    const d = cs[a.t] * sn[b.t] - sn[a.t] * cs[b.t];
    if (Math.abs(d) < 1e-6) return null;
    return [(a.r * sn[b.t] - b.r * sn[a.t]) / d, (cs[a.t] * b.r - cs[b.t] * a.r) / d];
  };
  // podiel strany, ktorý leží na hrane
  const support = (p: [number, number], q: [number, number]) => {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const N = Math.max(12, Math.min(80, Math.round(L / 3)));
    let hit = 0,
      tot = 0;
    for (let k = 1; k < N; k++) {
      const x = Math.round(p[0] + ((q[0] - p[0]) * k) / N),
        y = Math.round(p[1] + ((q[1] - p[1]) * k) / N);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      tot++;
      if (near[y * w + x]) hit++;
    }
    return tot < N * 0.5 ? 0 : hit / tot;
  };
  const yOf = (l: Ln) => (Math.abs(sn[l.t]) > 1e-6 ? (l.r - (w / 2) * cs[l.t]) / sn[l.t] : 0);
  const xOf = (l: Ln) => (Math.abs(cs[l.t]) > 1e-6 ? (l.r - (h / 2) * sn[l.t]) / cs[l.t] : 0);
  let best: { quad: Quad; score: number } | null = null;
  for (let a = 0; a < hor.length; a++)
    for (let b = a + 1; b < hor.length; b++) {
      let [top, bot] = [hor[a], hor[b]];
      if (yOf(top) > yOf(bot)) [top, bot] = [bot, top];
      if (Math.abs(yOf(bot) - yOf(top)) < h * 0.2) continue;
      for (let c = 0; c < ver.length; c++)
        for (let d = c + 1; d < ver.length; d++) {
          let [lef, rig] = [ver[c], ver[d]];
          if (xOf(lef) > xOf(rig)) [lef, rig] = [rig, lef];
          if (Math.abs(xOf(rig) - xOf(lef)) < w * 0.2) continue;
          const P = [inter(top, lef), inter(top, rig), inter(bot, rig), inter(bot, lef)];
          if (P.some((p) => !p || p[0] < -w * 0.06 || p[0] > w * 1.06 || p[1] < -h * 0.06 || p[1] > h * 1.06)) continue;
          const Q = P as [number, number][];
          // konvexnosť a uhly
          let ok = true;
          let sgn = 0;
          for (let k = 0; k < 4 && ok; k++) {
            const p0 = Q[(k + 3) % 4],
              p1 = Q[k],
              p2 = Q[(k + 1) % 4];
            const v1 = [p0[0] - p1[0], p0[1] - p1[1]],
              v2 = [p2[0] - p1[0], p2[1] - p1[1]];
            const cr = v1[0] * v2[1] - v1[1] * v2[0];
            if (!sgn) sgn = Math.sign(cr);
            else if (Math.sign(cr) !== sgn) ok = false;
            const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(v1[0], v1[1]) * Math.hypot(v2[0], v2[1]) || 1);
            if (Math.abs(cos) > 0.6) ok = false;
          }
          if (!ok) continue;
          const area = Math.abs((Q[0][0] * Q[1][1] - Q[1][0] * Q[0][1]) + (Q[1][0] * Q[2][1] - Q[2][0] * Q[1][1]) + (Q[2][0] * Q[3][1] - Q[3][0] * Q[2][1]) + (Q[3][0] * Q[0][1] - Q[0][0] * Q[3][1])) / 2 / (w * h);
          if (area < 0.12 || area > 0.97) continue;
          const s = [support(Q[0], Q[1]), support(Q[1], Q[2]), support(Q[2], Q[3]), support(Q[3], Q[0])];
          const mn = Math.min(...s);
          const mean = (s[0] + s[1] + s[2] + s[3]) / 4;
          if (mn < 0.3 || mean < 0.5) continue;
          const score = mean * Math.sqrt(mn) * (0.55 + 0.45 * Math.sqrt(area));
          if (!best || score > best.score)
            best = { quad: Q.map(([x, y]) => ({ x: Math.min(1, Math.max(0, x / (w - 1))), y: Math.min(1, Math.max(0, y / (h - 1))) })) as Quad, score };
        }
    }
  return best;
}

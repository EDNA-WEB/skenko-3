// Import PowerPointu (.pptx): motív, predloha a rozloženia, text, tvary, obrázky, tabuľky, grafy, skupiny, poznámky, prechody, animácie.
import JSZip from 'jszip';
import { Anim, Bg, ChartData, Deck, El, ShapeKind, Slide, Theme, Transition, themeById, uid } from './model';

const EMU = 12700;
type Doc = Document;
type Ctx = { zip: JSZip; colors: Record<string, string>; major: string; minor: string; media: Map<string, string> };

const kids = (el: Element | null | undefined, name: string) => (el ? Array.from(el.children).filter((c) => c.nodeName === name) : []);
const kid = (el: Element | null | undefined, name: string) => (el ? Array.from(el.children).find((c) => c.nodeName === name) ?? null : null);
const deep = (el: Element | Doc | null | undefined, name: string) => (el ? Array.from(el.getElementsByTagName(name)) : []);
const att = (el: Element | null | undefined, n: string) => el?.getAttribute(n) ?? null;
const num = (v: string | null, d = 0) => (v == null || v === '' ? d : +v);

async function xml(zip: JSZip, path: string): Promise<Doc | null> {
  const f = zip.file(path);
  if (!f) return null;
  return new DOMParser().parseFromString(await f.async('string'), 'application/xml');
}
async function rels(zip: JSZip, path: string): Promise<Record<string, { t: string; type: string }>> {
  const p = path.replace(/([^/]+)$/, '_rels/$1.rels');
  const d = await xml(zip, p);
  const out: Record<string, { t: string; type: string }> = {};
  deep(d, 'Relationship').forEach((r) => {
    const tg = att(r, 'Target') ?? '';
    out[att(r, 'Id')!] = { t: att(r, 'TargetMode') === 'External' ? tg : join(path, tg), type: (att(r, 'Type') ?? '').split('/').pop()! };
  });
  return out;
}
function join(base: string, t: string) {
  if (t.startsWith('/')) return t.slice(1);
  const parts = base.split('/').slice(0, -1);
  for (const s of t.split('/')) s === '..' ? parts.pop() : s !== '.' && parts.push(s);
  return parts.join('/');
}

// ---------------- farby ----------------
function hsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (mx + mn) / 2;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}
function fromHsl(h: number, s: number, l: number) {
  const f = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r, g, b;
  if (!s) r = g = b = l;
  else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    r = f(p, q, h + 1 / 3);
    g = f(p, q, h);
    b = f(p, q, h - 1 / 3);
  }
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}
const PRESET: Record<string, string> = { black: '#000000', white: '#FFFFFF', red: '#FF0000', green: '#008000', blue: '#0000FF', yellow: '#FFFF00', gray: '#808080', grey: '#808080', darkGray: '#A9A9A9', lightGray: '#D3D3D3' };

/** Farba z a:srgbClr / a:schemeClr / a:sysClr / a:prstClr s úpravami (lumMod, lumOff, tint, shade, alpha). */
function color(el: Element | null, c: Ctx): { c: string; a: number } | null {
  if (!el) return null;
  const node = Array.from(el.children).find((x) => /^a:(srgbClr|schemeClr|sysClr|prstClr|scrgbClr|hslClr)$/.test(x.nodeName));
  if (!node) return null;
  let hex = '#000000';
  const n = node.nodeName;
  if (n === 'a:srgbClr') hex = '#' + (att(node, 'val') ?? '000000');
  else if (n === 'a:sysClr') hex = '#' + (att(node, 'lastClr') ?? (att(node, 'val') === 'window' ? 'FFFFFF' : '000000'));
  else if (n === 'a:prstClr') hex = PRESET[att(node, 'val') ?? ''] ?? '#000000';
  else if (n === 'a:schemeClr') hex = c.colors[att(node, 'val') ?? ''] ?? '#000000';
  else if (n === 'a:scrgbClr') hex = '#' + ['r', 'g', 'b'].map((k) => Math.round((num(att(node, k)) / 100000) * 255).toString(16).padStart(2, '0')).join('');
  let a = 1;
  let [h, s, l] = hsl(hex.length === 7 ? hex : '#000000');
  let changed = false;
  for (const m of Array.from(node.children)) {
    const v = num(att(m, 'val')) / 100000;
    switch (m.nodeName) {
      case 'a:lumMod': l *= v; changed = true; break;
      case 'a:lumOff': l += v; changed = true; break;
      case 'a:tint': l = l + (1 - l) * (1 - v); changed = true; break;
      case 'a:shade': l *= v; changed = true; break;
      case 'a:satMod': s *= v; changed = true; break;
      case 'a:alpha': a = v; break;
    }
  }
  return { c: changed ? fromHsl(h, Math.min(1, s), Math.max(0, Math.min(1, l))) : hex.toUpperCase(), a };
}

function fillOf(sp: Element | null, c: Ctx): { c: string | null; a: number; img?: string } | undefined {
  if (!sp) return undefined;
  if (kid(sp, 'a:noFill')) return { c: null, a: 1 };
  const sf = kid(sp, 'a:solidFill');
  if (sf) { const x = color(sf, c); return x ? { c: x.c, a: x.a } : undefined; }
  const gf = kid(sp, 'a:gradFill');
  if (gf) {
    const gs = deep(gf, 'a:gs');
    const x = color(gs[Math.floor(gs.length / 2)] ?? gs[0], c);
    return x ? { c: x.c, a: x.a } : undefined;
  }
  return undefined;
}

// ---------------- text ----------------
type PhStyle = { sz?: number; color?: string; font?: string; b?: boolean; algn?: string; anchor?: string; bullet?: boolean };
const escH = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function runStyle(rp: Element | null, c: Ctx, base: PhStyle): string {
  if (!rp) return '';
  const st: string[] = [];
  const sz = att(rp, 'sz');
  if (sz) st.push(`font-size:${+sz / 100}px`);
  if (att(rp, 'b') === '1' && !base.b) st.push('font-weight:700');
  if (att(rp, 'b') === '0' && base.b) st.push('font-weight:400');
  if (att(rp, 'i') === '1') st.push('font-style:italic');
  const u = att(rp, 'u'), s = att(rp, 'strike');
  const dec = [u && u !== 'none' ? 'underline' : '', s && s !== 'noStrike' ? 'line-through' : ''].filter(Boolean).join(' ');
  if (dec) st.push(`text-decoration:${dec}`);
  const col = color(kid(rp, 'a:solidFill'), c);
  if (col) st.push(`color:${col.c}`);
  let font = att(kid(rp, 'a:latin'), 'typeface');
  if (font === '+mj-lt') font = c.major;
  if (font === '+mn-lt') font = c.minor;
  if (font) st.push(`font-family:"${font}"`);
  const bl = +(att(rp, 'baseline') ?? 0);
  if (bl > 0) st.push('vertical-align:super;font-size:.65em');
  if (bl < 0) st.push('vertical-align:sub;font-size:.65em');
  return st.join(';');
}

function txToHtml(tx: Element | null, c: Ctx, ph: PhStyle, fontScale = 1): { html: string; size?: number } {
  if (!tx) return { html: '' };
  const paras = kids(tx, 'a:p');
  type P = { html: string; lvl: number; bullet: '' | 'ul' | 'ol'; algn: string };
  const out: P[] = [];
  let firstSize: number | undefined;
  for (const p of paras) {
    const pp = kid(p, 'a:pPr');
    const lvl = num(att(pp, 'lvl'));
    let bullet: '' | 'ul' | 'ol' = ph.bullet ? 'ul' : '';
    if (kid(pp, 'a:buNone')) bullet = '';
    if (kid(pp, 'a:buChar')) bullet = 'ul';
    if (kid(pp, 'a:buAutoNum')) bullet = 'ol';
    const algn = att(pp, 'algn') ?? ph.algn ?? 'l';
    let h = '';
    for (const r of Array.from(p.children)) {
      if (r.nodeName === 'a:r' || r.nodeName === 'a:fld') {
        const t = kid(r, 'a:t')?.textContent ?? '';
        const rp = kid(r, 'a:rPr');
        const sz = att(rp, 'sz');
        if (sz && firstSize == null) firstSize = +sz / 100;
        const st = runStyle(rp, c, ph);
        h += st ? `<span style="${st}">${escH(t)}</span>` : escH(t);
      } else if (r.nodeName === 'a:br') h += '<br>';
    }
    // prázdny odsek s odrážkou PowerPoint nezobrazuje
    if (!h && bullet) bullet = '';
    out.push({ html: h || '<br>', lvl, bullet, algn });
  }
  // zoskupenie odrážok do zoznamov s úrovňami
  let html = '';
  const stack: string[] = [];
  const al = (a: string) => ({ ctr: 'center', r: 'right', just: 'justify', dist: 'justify' } as Record<string, string>)[a];
  for (const p of out) {
    const style = al(p.algn) ? ` style="text-align:${al(p.algn)}"` : '';
    if (!p.bullet) {
      while (stack.length) html += `</li></${stack.pop()}>`;
      html += `<p${style}>${p.html}</p>`;
      continue;
    }
    const want = p.lvl + 1;
    while (stack.length > want) html += `</li></${stack.pop()}>`;
    if (stack.length === want && stack[stack.length - 1] !== p.bullet) html += `</li></${stack.pop()}>`;
    if (stack.length === want) html += '</li>';
    while (stack.length < want) {
      html += `<${p.bullet}>`;
      stack.push(p.bullet);
    }
    html += `<li><p${style}>${p.html}</p>`;
  }
  while (stack.length) html += `</li></${stack.pop()}>`;
  void fontScale;
  return { html, size: firstSize };
}

// ---------------- tvary ----------------
const GEOM: Record<string, ShapeKind> = {
  rect: 'rect', roundRect: 'round', snipRoundRect: 'round', round2SameRect: 'round', ellipse: 'ellipse', triangle: 'triangle', rtTriangle: 'rtriangle', diamond: 'diamond', pentagon: 'pentagon', homePlate: 'chevron',
  hexagon: 'hexagon', octagon: 'hexagon', star5: 'star', star4: 'star', star6: 'star', rightArrow: 'arrowR', leftArrow: 'arrowL', upArrow: 'arrowU', downArrow: 'arrowD', chevron: 'chevron',
  wedgeRoundRectCallout: 'callout', wedgeRectCallout: 'callout', wedgeEllipseCallout: 'callout', heart: 'heart', plus: 'plus', mathPlus: 'plus', parallelogram: 'parallelogram', flowChartProcess: 'rect', flowChartAlternateProcess: 'round', flowChartDecision: 'diamond',
};

type Xf = { x: number; y: number; w: number; h: number; rot: number; flipH: boolean; flipV: boolean };
function xfrmOf(el: Element | null): Xf | null {
  if (!el) return null;
  const off = kid(el, 'a:off'), ext = kid(el, 'a:ext');
  if (!off || !ext) return null;
  return { x: num(att(off, 'x')) / EMU, y: num(att(off, 'y')) / EMU, w: num(att(ext, 'cx')) / EMU, h: num(att(ext, 'cy')) / EMU, rot: num(att(el, 'rot')) / 60000, flipH: att(el, 'flipH') === '1', flipV: att(el, 'flipV') === '1' };
}

type PhInfo = { xf: Xf | null; style: PhStyle; bodyPr: Element | null };
type PhMap = Map<string, PhInfo>;
const phKey = (type: string | null, idx: string | null) => [`t:${type ?? 'body'}`, `i:${idx ?? ''}`];

function phOf(sp: Element) {
  const nv = kid(sp, 'p:nvSpPr') ?? kid(sp, 'p:nvPicPr') ?? kid(sp, 'p:nvGraphicFramePr');
  const ph = deep(nv, 'p:ph')[0];
  if (!ph) return null;
  return { type: att(ph, 'type'), idx: att(ph, 'idx') };
}

function lookupPh(maps: PhMap[], type: string | null, idx: string | null): PhInfo | null {
  const [kt, ki] = phKey(type, idx);
  const norm = type === 'ctrTitle' ? 't:title' : type === 'subTitle' || type === 'obj' ? 't:body' : kt;
  // rozloženie môže mať zástupný symbol bez polohy – vtedy ju dedí z predlohy
  const found: PhInfo[] = [];
  for (const m of maps) {
    const hit = (idx != null ? m.get(ki) : null) ?? m.get(kt) ?? m.get(norm);
    if (hit) found.push(hit);
  }
  if (!found.length) return null;
  const style: PhStyle = {};
  for (const f of [...found].reverse()) Object.assign(style, Object.fromEntries(Object.entries(f.style).filter(([, v]) => v !== undefined)));
  return { xf: found.find((f) => f.xf)?.xf ?? null, style, bodyPr: found.find((f) => f.bodyPr && f.bodyPr.attributes.length)?.bodyPr ?? found[0].bodyPr };
}

/** Zástupné symboly rozloženia/predlohy (poloha a štýl textu). */
function collectPh(doc: Doc, c: Ctx, txStyles?: { title: PhStyle; body: PhStyle }): PhMap {
  const m: PhMap = new Map();
  for (const sp of deep(doc, 'p:sp')) {
    const ph = phOf(sp);
    if (!ph) continue;
    const xf = xfrmOf(kid(kid(sp, 'p:spPr'), 'a:xfrm'));
    const tx = kid(sp, 'p:txBody');
    const lv = kid(kid(tx, 'a:lstStyle'), 'a:lvl1pPr');
    const dr = kid(lv, 'a:defRPr');
    const isTitle = ph.type === 'title' || ph.type === 'ctrTitle';
    const base = txStyles ? (isTitle ? txStyles.title : txStyles.body) : {};
    const style: PhStyle = { ...base, bullet: isTitle || ph.type === 'subTitle' || ph.type === 'ctrTitle' ? false : base.bullet };
    if (att(dr, 'sz')) style.sz = +att(dr, 'sz')! / 100;
    const col = color(kid(dr, 'a:solidFill'), c);
    if (col) style.color = col.c;
    if (att(lv, 'algn')) style.algn = att(lv, 'algn')!;
    if (kid(lv, 'a:buNone')) style.bullet = false;
    if (att(dr, 'b') === '1') style.b = true;
    const bp = kid(tx, 'a:bodyPr');
    if (att(bp, 'anchor')) style.anchor = att(bp, 'anchor')!;
    const info = { xf, style, bodyPr: bp };
    const [kt, ki] = phKey(ph.type, ph.idx);
    if (!m.has(kt)) m.set(kt, info);
    if (ph.idx != null) m.set(ki, info);
  }
  return m;
}

function txStylesOf(master: Doc, c: Ctx) {
  const ts = deep(master, 'p:txStyles')[0];
  const read = (name: string, dflt: number): PhStyle => {
    const lv = kid(kid(ts, name), 'a:lvl1pPr');
    const dr = kid(lv, 'a:defRPr');
    let font = att(kid(dr, 'a:latin'), 'typeface') ?? undefined;
    if (font === '+mj-lt') font = c.major;
    if (font === '+mn-lt') font = c.minor;
    return { sz: att(dr, 'sz') ? +att(dr, 'sz')! / 100 : dflt, color: color(kid(dr, 'a:solidFill'), c)?.c, font, b: att(dr, 'b') === '1', algn: att(lv, 'algn') ?? undefined, bullet: name === 'p:bodyStyle' && !kid(lv, 'a:buNone') };
  };
  return { title: read('p:titleStyle', 44), body: read('p:bodyStyle', 28) };
}

async function media(c: Ctx, path: string): Promise<string | null> {
  if (c.media.has(path)) return c.media.get(path)!;
  const f = c.zip.file(path);
  if (!f) return null;
  const ext = path.split('.').pop()!.toLowerCase();
  const mime = ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp', tif: 'image/tiff', tiff: 'image/tiff' } as Record<string, string>)[ext];
  if (!mime) return null; // EMF/WMF prehliadač nevie zobraziť
  const u = `data:${mime};base64,${await f.async('base64')}`;
  c.media.set(path, u);
  return u;
}

async function bgOf(doc: Doc | null, r: Record<string, { t: string }>, c: Ctx): Promise<Bg | null> {
  const bg = deep(doc, 'p:bg')[0];
  if (!bg) return null;
  const pr = kid(bg, 'p:bgPr');
  if (pr) {
    const bf = kid(pr, 'a:blipFill');
    if (bf) {
      const id = att(kid(bf, 'a:blip'), 'r:embed');
      const u = id && r[id] ? await media(c, r[id].t) : null;
      if (u) return { type: 'image', src: u };
    }
    const gf = kid(pr, 'a:gradFill');
    if (gf) {
      const gs = deep(gf, 'a:gs');
      const a = color(gs[0], c), b = color(gs[gs.length - 1], c);
      const ang = num(att(kid(gf, 'a:lin'), 'ang')) / 60000;
      if (a && b) return { type: 'grad', from: a.c, to: b.c, angle: (ang + 90) % 360 };
    }
    const f = fillOf(pr, c);
    if (f?.c) return { type: 'color', color: f.c };
  }
  const ref = kid(bg, 'p:bgRef');
  if (ref) {
    const x = color(ref, c);
    if (x) return { type: 'color', color: x.c };
  }
  return null;
}

// ---------------- prvky ----------------
async function readTree(tree: Element, c: Ctx, r: Record<string, { t: string; type: string }>, maps: PhMap[], out: El[], ids: Map<string, string>, deco: boolean, grp?: { ox: number; oy: number; sx: number; sy: number; cx: number; cy: number }) {
  const tf = (xf: Xf): Xf => (grp ? { ...xf, x: grp.ox + (xf.x - grp.cx) * grp.sx, y: grp.oy + (xf.y - grp.cy) * grp.sy, w: xf.w * grp.sx, h: xf.h * grp.sy } : xf);
  for (const n of Array.from(tree.children)) {
    const name = n.nodeName;
    const cnv = deep(n, 'p:cNvPr')[0];
    const sid = att(cnv, 'id') ?? '';
    if (att(cnv, 'hidden') === '1') continue;
    if (name === 'p:sp') {
      const ph = phOf(n);
      // v predlohe a rozložení zástupné symboly nekreslíme
      if (deco && ph) continue;
      if (ph && /^(dt|ftr|sldNum)$/.test(ph.type ?? '') && !kid(n, 'p:txBody')?.textContent?.trim()) continue;
      const spPr = kid(n, 'p:spPr');
      const inh = ph ? lookupPh(maps, ph.type, ph.idx) : null;
      let xf = xfrmOf(kid(spPr, 'a:xfrm')) ?? inh?.xf ?? null;
      if (!xf) continue;
      xf = tf(xf);
      const geomEl = kid(spPr, 'a:prstGeom');
      const prst = att(geomEl, 'prst') ?? (kid(spPr, 'a:custGeom') ? 'cust' : 'rect');
      const style = kid(n, 'p:style');
      let fill = fillOf(spPr, c);
      if (fill === undefined && style) {
        const fr = kid(style, 'a:fillRef');
        if (fr && att(fr, 'idx') !== '0') { const x = color(fr, c); fill = x ? { c: x.c, a: x.a } : undefined; }
      }
      const ln = kid(spPr, 'a:ln');
      let stroke: string | null = null, sw = 0;
      if (ln && !kid(ln, 'a:noFill')) {
        const x = fillOf(ln, c);
        if (x?.c) { stroke = x.c; sw = num(att(ln, 'w'), 9525) / EMU; }
      } else if (!ln && style) {
        const lr = kid(style, 'a:lnRef');
        if (lr && att(lr, 'idx') !== '0') { const x = color(lr, c); if (x) { stroke = x.c; sw = 1; } }
      }
      const txb = kid(n, 'p:txBody');
      const phStyle: PhStyle = { ...(inh?.style ?? {}) };
      if (!ph) phStyle.bullet = false;
      const lv1 = kid(kid(txb, 'a:lstStyle'), 'a:lvl1pPr');
      if (att(lv1, 'algn')) phStyle.algn = att(lv1, 'algn')!;
      const t = txToHtml(txb, c, phStyle);
      const hasText = !!txb && !!txb.textContent?.trim();
      const bp = kid(txb, 'a:bodyPr') ?? inh?.bodyPr ?? null;
      const anchor = att(bp, 'anchor') ?? phStyle.anchor ?? (ph?.type === 'ctrTitle' ? 'b' : ph?.type === 'title' ? 'ctr' : 't');
      const fs = num(att(kid(bp, 'a:normAutofit'), 'fontScale'), 100000) / 100000;
      if (prst === 'cust' && !hasText && !fill?.c) continue;
      const shapeKind = GEOM[prst] ?? (prst === 'cust' ? 'rect' : 'rect');
      const isTextBox = (prst === 'rect' || prst === 'cust') && (hasText || !!ph);
      // farba textu zo štýlu tvaru (fontRef), ak ju text nemá sám
      const fref = style ? color(kid(style, 'a:fontRef'), c)?.c : undefined;
      const color0 = phStyle.color ?? fref ?? c.colors.tx1;
      const e: El = {
        id: uid(),
        type: isTextBox ? 'text' : 'shape',
        x: xf.x, y: xf.y, w: xf.w, h: xf.h,
        rot: xf.rot || undefined,
        flipH: xf.flipH || undefined,
        flipV: xf.flipV || undefined,
        html: hasText || ph ? t.html : undefined,
        size: Math.round(((phStyle.sz ?? 18) * fs) * 10) / 10,
        font: phStyle.font ?? (ph && (ph.type === 'title' || ph.type === 'ctrTitle') ? c.major : c.minor),
        color: color0,
        bold: phStyle.b || undefined,
        align: (({ ctr: 'c', r: 'r', just: 'j' } as Record<string, 'c' | 'r' | 'j'>)[phStyle.algn ?? 'l']) ?? 'l',
        va: anchor === 'ctr' ? 'm' : anchor === 'b' ? 'b' : 't',
        fit: !!kid(bp, 'a:normAutofit') || !!ph,
        fill: fill?.c ?? null,
        opacity: fill && fill.a < 1 ? fill.a : undefined,
        stroke,
        sw: sw || undefined,
        deco: deco || undefined,
        locked: deco || undefined,
      };
      if (ph) e.ph = ph.type === 'title' || ph.type === 'ctrTitle' ? 'title' : ph.type === 'subTitle' ? 'subtitle' : 'body';
      if (!isTextBox) e.shape = shapeKind;
      if (shapeKind === 'round' && e.type === 'shape') e.radius = Math.min(xf.w, xf.h) * (num(deep(geomEl, 'a:gd')[0]?.getAttribute('fmla')?.replace('val ', '') ?? '16667') / 100000);
      if (!isTextBox && !hasText) e.html = undefined;
      // textové pole bez textu a bez výplne je zbytočné (okrem zástupných symbolov)
      if (isTextBox && !hasText && !ph && !fill?.c && !stroke) continue;
      // pri zástupných symboloch bez textu necháme prázdne pole, aby sa dalo písať
      out.push(e);
      ids.set(sid, e.id);
    } else if (name === 'p:pic') {
      const ph = phOf(n);
      if (deco && ph) continue;
      const inh = ph ? lookupPh(maps, ph.type, ph.idx) : null;
      let xf = xfrmOf(kid(kid(n, 'p:spPr'), 'a:xfrm')) ?? inh?.xf ?? null;
      if (!xf) continue;
      xf = tf(xf);
      const id = att(deep(n, 'a:blip')[0], 'r:embed');
      const u = id && r[id] ? await media(c, r[id].t) : null;
      if (!u) continue;
      const e: El = { id: uid(), type: 'image', x: xf.x, y: xf.y, w: xf.w, h: xf.h, rot: xf.rot || undefined, flipH: xf.flipH || undefined, flipV: xf.flipV || undefined, src: u, deco: deco || undefined, locked: deco || undefined };
      const sr = deep(n, 'a:srcRect')[0];
      if (sr && (att(sr, 'l') || att(sr, 't') || att(sr, 'r') || att(sr, 'b'))) e.src = await crop(u, num(att(sr, 'l')) / 1e5, num(att(sr, 't')) / 1e5, num(att(sr, 'r')) / 1e5, num(att(sr, 'b')) / 1e5).catch(() => u);
      out.push(e);
      ids.set(sid, e.id);
    } else if (name === 'p:cxnSp') {
      let xf = xfrmOf(kid(kid(n, 'p:spPr'), 'a:xfrm'));
      if (!xf) continue;
      xf = tf(xf);
      const ln = kid(kid(n, 'p:spPr'), 'a:ln');
      const st = kid(n, 'p:style');
      const cl = fillOf(ln, c)?.c ?? (st ? color(kid(st, 'a:lnRef'), c)?.c : null) ?? c.colors.tx1;
      const e: El = { id: uid(), type: 'line', x: xf.x, y: xf.y, w: xf.w, h: xf.h, stroke: cl, sw: num(att(ln, 'w'), 12700) / EMU, lineDown: !xf.flipV, arrowEnd: !!kid(ln, 'a:tailEnd') && att(kid(ln, 'a:tailEnd'), 'type') !== 'none', arrowStart: !!kid(ln, 'a:headEnd') && att(kid(ln, 'a:headEnd'), 'type') !== 'none', deco: deco || undefined, locked: deco || undefined };
      if (xf.flipH) e.lineDown = !e.lineDown;
      out.push(e);
      ids.set(sid, e.id);
    } else if (name === 'p:grpSp') {
      const gx = kid(kid(n, 'p:grpSpPr'), 'a:xfrm');
      const g = xfrmOf(gx);
      const chOff = kid(gx, 'a:chOff'), chExt = kid(gx, 'a:chExt');
      if (g && chOff && chExt) {
        const cw = num(att(chExt, 'cx')) / EMU || g.w, ch = num(att(chExt, 'cy')) / EMU || g.h;
        const outer = grp ? tf(g) : g;
        await readTree(n, c, r, maps, out, ids, deco, { ox: outer.x, oy: outer.y, sx: outer.w / cw, sy: outer.h / ch, cx: num(att(chOff, 'x')) / EMU, cy: num(att(chOff, 'y')) / EMU });
      } else await readTree(n, c, r, maps, out, ids, deco, grp);
    } else if (name === 'p:graphicFrame') {
      let xf = xfrmOf(kid(n, 'p:xfrm'));
      if (!xf) continue;
      xf = tf(xf);
      const tbl = deep(n, 'a:tbl')[0];
      if (tbl) {
        const rowsEl = kids(tbl, 'a:tr');
        const rows = rowsEl.map((tr) => kids(tr, 'a:tc').map((tc) => kids(kid(tc, 'a:txBody'), 'a:p').map((p) => p.textContent ?? '').join('\n')));
        const colW = kids(kid(tbl, 'a:tblGrid'), 'a:gridCol').map((g) => num(att(g, 'w')) / EMU);
        const firstFill = rowsEl[0] ? fillOf(kid(kids(rowsEl[0], 'a:tc')[0], 'a:tcPr'), c)?.c : null;
        const sz = deep(tbl, 'a:rPr').map((x) => att(x, 'sz')).find(Boolean);
        const tp = kid(tbl, 'a:tblPr');
        out.push({ id: uid(), type: 'table', x: xf.x, y: xf.y, w: xf.w, h: xf.h, rows, colW, tbl: { head: att(tp, 'firstRow') === '1', band: att(tp, 'bandRow') === '1', color: firstFill ?? c.colors.accent1 ?? 'acc', size: sz ? +sz / 100 : 16 } });
        continue;
      }
      const ch = deep(n, 'c:chart')[0];
      const rid = att(ch, 'r:id');
      if (rid && r[rid]) {
        const data = await readChart(c, r[rid].t);
        if (data) out.push({ id: uid(), type: 'chart', x: xf.x, y: xf.y, w: xf.w, h: xf.h, chart: data });
      }
    } else if (name === 'mc:AlternateContent') {
      const fb = kid(n, 'mc:Fallback') ?? kid(n, 'mc:Choice');
      if (fb) await readTree(fb, c, r, maps, out, ids, deco, grp);
    }
  }
}

async function crop(u: string, l: number, t: number, r: number, b: number): Promise<string> {
  const img = new Image();
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(); img.src = u; });
  const W = img.naturalWidth, H = img.naturalHeight;
  const cw = Math.max(1, W * (1 - l - r)), ch = Math.max(1, H * (1 - t - b));
  const cv = document.createElement('canvas');
  cv.width = Math.round(cw);
  cv.height = Math.round(ch);
  cv.getContext('2d')!.drawImage(img, W * l, H * t, cw, ch, 0, 0, cw, ch);
  return cv.toDataURL(/png/.test(u.slice(0, 20)) ? 'image/png' : 'image/jpeg', 0.88);
}

async function readChart(c: Ctx, path: string): Promise<ChartData | null> {
  const d = await xml(c.zip, path);
  if (!d) return null;
  const plot = deep(d, 'c:plotArea')[0];
  if (!plot) return null;
  const typeEl = Array.from(plot.children).find((x) => /Chart$/.test(x.nodeName));
  if (!typeEl) return null;
  const tn = typeEl.nodeName;
  const dir = att(kid(typeEl, 'c:barDir'), 'val');
  const kind: ChartData['kind'] = tn.includes('pie') ? (tn.includes('doughnut') ? 'donut' : 'pie') : tn.includes('doughnut') ? 'donut' : tn.includes('line') || tn.includes('scatter') ? 'line' : tn.includes('area') ? 'area' : dir === 'bar' ? 'bar' : 'col';
  const series = kids(typeEl, 'c:ser');
  let labels: string[] = [];
  const out: ChartData['series'] = [];
  for (const s of series) {
    const name = deep(kid(s, 'c:tx'), 'c:v')[0]?.textContent ?? `Rad ${out.length + 1}`;
    const cat = kid(s, 'c:cat');
    if (!labels.length && cat) labels = deep(cat, 'c:pt').map((p) => kid(p, 'c:v')?.textContent ?? '');
    const vals = deep(kid(s, 'c:val') ?? kid(s, 'c:yVal'), 'c:pt').map((p) => +(kid(p, 'c:v')?.textContent ?? 0));
    const sf = color(kid(kid(s, 'c:spPr'), 'a:solidFill'), c);
    out.push({ name, values: vals, color: sf?.c });
  }
  if (!out.length) return null;
  if (!labels.length) labels = out[0].values.map((_, i) => String(i + 1));
  const title = deep(deep(d, 'c:title')[0], 'a:t').map((x) => x.textContent).join('') || undefined;
  return { kind, labels, series: out, title, values: true, legend: !!deep(d, 'c:legend')[0] };
}

// ---------------- prechody a animácie ----------------
function transOf(sld: Doc): Transition | undefined {
  let tr = deep(sld, 'p:transition')[0];
  const ac = deep(sld, 'mc:AlternateContent').find((a) => deep(a, 'p:transition').length);
  if (ac) tr = deep(kid(ac, 'mc:Fallback'), 'p:transition')[0] ?? deep(ac, 'p:transition')[0];
  if (!tr) return undefined;
  const ch = tr.firstElementChild;
  const nm = ch?.localName ?? ch?.nodeName.split(':').pop() ?? '';
  const spd = att(tr, 'spd');
  const durMs = att(tr, 'p14:dur') ?? att(tr, 'dur');
  const dur = durMs ? +durMs / 1000 : spd === 'fast' ? 0.5 : spd === 'slow' ? 1.5 : 0.75;
  const dirA = att(ch, 'dir');
  const dir = ({ l: 'l', r: 'r', u: 't', d: 'b' } as Record<string, 'l' | 'r' | 't' | 'b'>)[dirA ?? 'l'];
  const type: Transition['type'] = nm === 'fade' || nm === 'dissolve' ? 'fade' : nm === 'push' ? 'push' : nm === 'wipe' || nm === 'randomBar' ? 'wipe' : nm === 'cover' || nm === 'pull' ? 'cover' : nm === 'split' ? 'split' : nm === 'zoom' || nm === 'newsflash' ? 'zoom' : nm ? 'fade' : 'none';
  return { type, dur, dir };
}

function animsOf(sld: Doc, ids: Map<string, string>): Map<string, Anim> {
  const out = new Map<string, Anim>();
  const seq = deep(sld, 'p:cTn').find((x) => att(x, 'nodeType') === 'mainSeq');
  if (!seq) return out;
  let order = 0;
  for (const ctn of deep(seq, 'p:cTn')) {
    const cls = att(ctn, 'presetClass');
    if (cls !== 'entr') continue;
    const spid = att(deep(ctn, 'p:spTgt')[0], 'spid');
    const id = spid ? ids.get(spid) : null;
    if (!id || out.has(id)) continue;
    const pid = +(att(ctn, 'presetID') ?? 1);
    const sub = +(att(ctn, 'presetSubtype') ?? 0);
    const durs = deep(ctn, 'p:cTn').map((x) => +(att(x, 'dur') ?? 0)).filter((x) => x > 1);
    const type: Anim['type'] = pid === 1 ? 'appear' : pid === 10 || pid === 9 ? 'fade' : pid === 2 || pid === 12 ? 'fly' : pid === 22 ? 'wipe' : pid === 53 || pid === 23 || pid === 21 ? 'zoom' : pid === 42 || pid === 47 ? 'rise' : 'fade';
    const dir = sub === 8 ? 'l' : sub === 2 ? 'r' : sub === 1 ? 't' : 'b';
    out.set(id, { type, dir, order: order++, dur: durs.length ? Math.max(...durs) / 1000 : 0.5 });
  }
  return out;
}

// ---------------- hlavný import ----------------
export async function fromPptx(b64: string): Promise<Deck> {
  const zip = await JSZip.loadAsync(b64, { base64: true });
  const pres = await xml(zip, 'ppt/presentation.xml');
  if (!pres) throw new Error('Toto nie je prezentácia PowerPoint (.pptx).');
  const sz = deep(pres, 'p:sldSz')[0];
  const W = Math.round((num(att(sz, 'cx'), 12192000) / EMU) * 100) / 100;
  const H = Math.round((num(att(sz, 'cy'), 6858000) / EMU) * 100) / 100;
  const prel = await rels(zip, 'ppt/presentation.xml');
  const themeRel = Object.values(prel).find((r) => r.type === 'theme');
  const themeDoc = themeRel ? await xml(zip, themeRel.t) : null;
  const colors: Record<string, string> = {};
  const cs = deep(themeDoc, 'a:clrScheme')[0];
  if (cs) for (const ch of Array.from(cs.children)) {
    const x = color(ch, { colors: {}, zip, major: '', minor: '', media: new Map() });
    if (x) colors[ch.nodeName.replace('a:', '')] = x.c;
  }
  const major = att(kid(deep(themeDoc, 'a:majorFont')[0], 'a:latin'), 'typeface') || 'Calibri';
  const minor = att(kid(deep(themeDoc, 'a:minorFont')[0], 'a:latin'), 'typeface') || 'Calibri';
  const map = (k: string, d: string) => colors[k] ?? d;
  const c: Ctx = { zip, colors: {}, major: major.startsWith('+') ? 'Calibri' : major, minor: minor.startsWith('+') ? 'Calibri' : minor, media: new Map() };
  // predvolené mapovanie farieb (clrMap): bg1=lt1, tx1=dk1, bg2=lt2, tx2=dk2
  Object.assign(c.colors, colors, { bg1: map('lt1', '#FFFFFF'), tx1: map('dk1', '#000000'), bg2: map('lt2', '#E7E6E6'), tx2: map('dk2', '#44546A') });

  const t: Theme = { ...themeById('cisty'), id: 'pptx', name: 'Z PowerPointu', font: c.minor, tfont: c.major, bg: c.colors.bg1, bg2: c.colors.tx2, tx: c.colors.tx1, tx2: c.colors.bg1, acc: map('accent1', '#4472C4'), acc2: map('accent2', '#ED7D31'), mute: '#6B7079', deco: 'none', grad: false };
  const slides: Slide[] = [];
  const order = deep(pres, 'p:sldId').map((s) => prel[att(s, 'r:id')!]?.t).filter(Boolean);
  const cache = new Map<string, { doc: Doc; rels: Record<string, { t: string; type: string }> }>();
  const load = async (p: string) => {
    if (!cache.has(p)) cache.set(p, { doc: (await xml(zip, p))!, rels: await rels(zip, p) });
    return cache.get(p)!;
  };
  for (const path of order) {
    const sd = await load(path);
    if (!sd.doc) continue;
    const lpath = Object.values(sd.rels).find((r) => r.type === 'slideLayout')?.t;
    const lay = lpath ? await load(lpath) : null;
    const mpath = lay ? Object.values(lay.rels).find((r) => r.type === 'slideMaster')?.t : undefined;
    const mas = mpath ? await load(mpath) : null;
    // mapovanie farieb predlohy
    const cm = mas ? deep(mas.doc, 'p:clrMap')[0] : null;
    if (cm) for (const k of ['bg1', 'tx1', 'bg2', 'tx2']) { const v = att(cm, k); if (v && colors[v]) c.colors[k] = colors[v]; }
    const txs = mas ? txStylesOf(mas.doc, c) : { title: { sz: 44 }, body: { sz: 28, bullet: true } };
    const maps = [lay ? collectPh(lay.doc, c, txs) : new Map(), mas ? collectPh(mas.doc, c, txs) : new Map()] as PhMap[];
    const els: El[] = [];
    const ids = new Map<string, string>();
    // grafika predlohy a rozloženia (logá, pruhy), ak ju snímka neskrýva
    const showMaster = (doc: Doc) => att(doc.documentElement, 'showMasterSp') !== '0';
    if (mas && lay && showMaster(sd.doc) && showMaster(lay.doc)) await readTree(deep(mas.doc, 'p:spTree')[0], c, mas.rels, [], els, new Map(), true);
    if (lay && showMaster(sd.doc)) await readTree(deep(lay.doc, 'p:spTree')[0], c, lay.rels, [], els, new Map(), true);
    await readTree(deep(sd.doc, 'p:spTree')[0], c, sd.rels, maps, els, ids, false);
    const bg = (await bgOf(sd.doc, sd.rels, c)) ?? (lay ? await bgOf(lay.doc, lay.rels, c) : null) ?? (mas ? await bgOf(mas.doc, mas.rels, c) : null) ?? { type: 'color', color: c.colors.bg1 };
    const an = animsOf(sd.doc, ids);
    els.forEach((e) => { if (an.has(e.id)) e.anim = an.get(e.id); });
    let notes = '';
    const np = Object.values(sd.rels).find((r) => r.type === 'notesSlide')?.t;
    if (np) {
      const nd = await xml(zip, np);
      const body = deep(nd, 'p:sp').find((sp) => att(deep(sp, 'p:ph')[0], 'type') === 'body');
      notes = kids(kid(body, 'p:txBody'), 'a:p').map((p) => p.textContent ?? '').join('\n').trim();
    }
    slides.push({ id: uid(), layout: 'blank', els, bg, notes, trans: transOf(sd.doc), hidden: att(sd.doc.documentElement, 'show') === '0' || undefined });
  }
  if (!slides.length) throw new Error('Prezentácia neobsahuje žiadne snímky.');
  // prirodzená veľkosť obrázkov (pre export)
  await Promise.all(
    slides.flatMap((s) => s.els.filter((e) => e.type === 'image' && e.src)).map(
      (e) => new Promise<void>((res) => { const i = new Image(); i.onload = () => { e.iw = i.naturalWidth; e.ih = i.naturalHeight; res(); }; i.onerror = () => res(); i.src = e.src!; }),
    ),
  );
  return { v: 1, w: W, h: H, theme: t, slides };
}

// Export prezentácie do PowerPointu (.pptx) – text, tvary, obrázky, tabuľky, grafy, poznámky, prechody, animácie.
import JSZip from 'jszip';
import { Bg, Deck, El, Slide, Theme, col, slideBg } from './model';
import { chartSvg, fontOf } from './render';

const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const esc = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const E = (pt: number) => Math.round(pt * 12700);
const hex = (c: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  if (m) return m[1].toUpperCase();
  const r = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c);
  if (r) return [r[1], r[2], r[3]].map((v) => (+v).toString(16).padStart(2, '0')).join('').toUpperCase();
  return '000000';
};

const PRST: Record<string, string> = {
  rect: 'rect', round: 'roundRect', ellipse: 'ellipse', triangle: 'triangle', rtriangle: 'rtTriangle', diamond: 'diamond', pentagon: 'pentagon', hexagon: 'hexagon',
  star: 'star5', arrowR: 'rightArrow', arrowL: 'leftArrow', arrowU: 'upArrow', arrowD: 'downArrow', chevron: 'chevron', callout: 'wedgeRoundRectCallout', heart: 'heart', plus: 'plus', parallelogram: 'parallelogram',
};

function solid(c: string, opacity = 1) {
  return `<a:solidFill><a:srgbClr val="${hex(c)}">${opacity < 1 ? `<a:alpha val="${Math.round(opacity * 100000)}"/>` : ''}</a:srgbClr></a:solidFill>`;
}

// ---------------- text: HTML → odseky DrawingML ----------------
type Run = { t: string; b?: boolean; i?: boolean; u?: boolean; s?: boolean; color?: string; size?: number; font?: string; sup?: boolean; sub?: boolean; br?: boolean };
type Para = { runs: Run[]; align?: string; lvl: number; bullet?: 'ul' | 'ol'; ns?: string };

function parseHtml(html: string, base: Run, baseAlign: string): Para[] {
  const d = document.createElement('div');
  d.innerHTML = html || '';
  const paras: Para[] = [];
  const walkInline = (n: Node, st: Run, out: Run[]) => {
    if (n.nodeType === 3) {
      const t = (n.textContent ?? '').replace(/\u00a0/g, ' ');
      if (t) out.push({ ...st, t });
      return;
    }
    if (n.nodeType !== 1) return;
    const el = n as HTMLElement;
    const tag = el.tagName;
    if (tag === 'BR') return void out.push({ ...st, t: '', br: true });
    if (tag === 'UL' || tag === 'OL' || tag === 'P' || tag === 'LI' || tag === 'DIV') return; // bloky rieši walkBlock
    const s: Run = { ...st };
    if (tag === 'B' || tag === 'STRONG') s.b = true;
    if (tag === 'I' || tag === 'EM') s.i = true;
    if (tag === 'U') s.u = true;
    if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') s.s = true;
    if (tag === 'SUP') s.sup = true;
    if (tag === 'SUB') s.sub = true;
    const cs = el.style;
    if (cs.fontWeight) s.b = cs.fontWeight === 'bold' || +cs.fontWeight >= 600;
    if (cs.fontStyle) s.i = cs.fontStyle === 'italic';
    const td = cs.textDecorationLine || cs.textDecoration;
    if (td) {
      if (td.includes('underline')) s.u = true;
      if (td.includes('line-through')) s.s = true;
    }
    if (cs.color) s.color = cs.color;
    if (cs.fontSize && /px$/.test(cs.fontSize)) s.size = parseFloat(cs.fontSize);
    else if (cs.fontSize && /em$/.test(cs.fontSize)) s.size = (st.size ?? 18) * parseFloat(cs.fontSize);
    if (cs.fontFamily) s.font = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
    if (cs.verticalAlign === 'super') s.sup = true;
    if (cs.verticalAlign === 'sub') s.sub = true;
    el.childNodes.forEach((c) => walkInline(c, s, out));
  };
  const walkBlock = (n: Node, lvl: number, bullet?: 'ul' | 'ol', ns?: string) => {
    if (n.nodeType === 3) {
      if ((n.textContent ?? '').trim()) paras.push({ runs: [{ ...base, t: n.textContent! }], lvl, align: baseAlign, bullet });
      return;
    }
    if (n.nodeType !== 1) return;
    const el = n as HTMLElement;
    const tag = el.tagName;
    if (tag === 'UL' || tag === 'OL') {
      el.childNodes.forEach((c) => walkBlock(c, bullet ? lvl + 1 : lvl, tag === 'UL' ? 'ul' : 'ol', el.dataset.ns));
      return;
    }
    if (tag === 'LI') {
      // obsah položky: odsek(y) + vnorené zoznamy
      const inl: Run[] = [];
      let align = baseAlign;
      el.childNodes.forEach((c) => {
        if (c.nodeType === 1 && ((c as HTMLElement).tagName === 'P' || (c as HTMLElement).tagName === 'DIV')) {
          if ((c as HTMLElement).style.textAlign) align = (c as HTMLElement).style.textAlign;
          c.childNodes.forEach((x) => walkInline(x, base, inl));
        } else if (c.nodeType === 1 && ((c as HTMLElement).tagName === 'UL' || (c as HTMLElement).tagName === 'OL')) return;
        else walkInline(c, base, inl);
      });
      paras.push({ runs: inl, lvl, bullet, align, ns });
      el.childNodes.forEach((c) => { if (c.nodeType === 1 && /^(UL|OL)$/.test((c as HTMLElement).tagName)) walkBlock(c, lvl, bullet); });
      return;
    }
    if (tag === 'P' || tag === 'DIV' || /^H\d$/.test(tag)) {
      const inl: Run[] = [];
      el.childNodes.forEach((c) => walkInline(c, base, inl));
      paras.push({ runs: inl, lvl, align: el.style.textAlign || baseAlign });
      return;
    }
    const inl: Run[] = [];
    walkInline(el, base, inl);
    if (inl.length) paras.push({ runs: inl, lvl, align: baseAlign });
  };
  d.childNodes.forEach((c) => walkBlock(c, 0));
  if (!paras.length) paras.push({ runs: [], lvl: 0, align: baseAlign });
  return paras;
}

const ALG: Record<string, string> = { left: 'l', center: 'ctr', right: 'r', justify: 'just', l: 'l', c: 'ctr', r: 'r', j: 'just' };
const NUMS: Record<string, string> = { 'lower-alpha': 'alphaLcParenR', 'upper-alpha': 'alphaUcPeriod', 'upper-roman': 'romanUcPeriod', 'lower-roman': 'romanLcPeriod' };

function rPr(r: Run, lang = 'sk-SK') {
  const a = [`lang="${lang}"`];
  if (r.size) a.push(`sz="${Math.round(r.size * 100)}"`);
  if (r.b) a.push('b="1"');
  if (r.i) a.push('i="1"');
  if (r.u) a.push('u="sng"');
  if (r.s) a.push('strike="sngStrike"');
  if (r.sup) a.push('baseline="30000"');
  if (r.sub) a.push('baseline="-25000"');
  const inner = (r.color ? solid(r.color) : '') + (r.font ? `<a:latin typeface="${esc(r.font)}"/><a:cs typeface="${esc(r.font)}"/>` : '');
  return `<a:rPr ${a.join(' ')} dirty="0">${inner}</a:rPr>`;
}

export function txBody(e: El, t: Theme, alt: boolean, fs: number, opts: { anchor?: string; ins?: number[] } = {}) {
  const fam = fontOf(e, t).split(',')[0].replace(/["']/g, '');
  const base: Run = { t: '', size: e.size ?? 20, color: col(e.color ?? (e.type === 'shape' ? '#FFFFFF' : 'tx'), t, alt), font: fam, b: !!e.bold };
  const align = e.align ?? (e.type === 'shape' ? 'c' : 'l');
  const paras = parseHtml(e.html ?? '', base, align);
  const lh = e.lh ?? 1.2;
  const ins = opts.ins ?? [7, 4, 7, 4];
  const anchor = opts.anchor ?? { t: 't', m: 'ctr', b: 'b' }[e.va ?? (e.type === 'shape' ? 'm' : 't')];
  const fit = e.fit ? `<a:normAutofit${fs < 100 ? ` fontScale="${fs * 1000}" lnSpcReduction="${fs < 80 ? 20000 : 10000}"` : ''}/>` : '';
  let out = `<p:txBody><a:bodyPr wrap="square" lIns="${E(ins[0])}" tIns="${E(ins[1])}" rIns="${E(ins[2])}" bIns="${E(ins[3])}" rtlCol="0" anchor="${anchor}">${fit}</a:bodyPr><a:lstStyle/>`;
  for (const p of paras) {
    const al = ALG[p.align ?? align] ?? 'l';
    const sz = p.runs.find((r) => r.size)?.size ?? base.size!;
    let ppr = `algn="${al}"`;
    let bu = '<a:buNone/>';
    if (p.bullet) {
      const mar = 0.9 * sz + p.lvl * 1.4 * sz;
      ppr += ` marL="${E(mar)}" indent="${-E(0.9 * sz)}"${p.lvl ? ` lvl="${Math.min(8, p.lvl)}"` : ''}`;
      bu = p.bullet === 'ul' ? `<a:buClr><a:srgbClr val="${hex(t.acc)}"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="${['•', '–', '•'][p.lvl % 3]}"/>` : `<a:buFont typeface="+mj-lt"/><a:buAutoNum type="${NUMS[p.ns ?? ''] ?? 'arabicPeriod'}"/>`;
    }
    out += `<a:p><a:pPr ${ppr}><a:lnSpc><a:spcPct val="${Math.round((lh / 1.2) * 100000)}"/></a:lnSpc>${bu}</a:pPr>`;
    for (const r of p.runs) out += r.br ? `<a:br>${rPr(r)}</a:br>` : `<a:r>${rPr(r)}<a:t>${esc(r.t)}</a:t></a:r>`;
    out += `<a:endParaRPr lang="sk-SK" sz="${Math.round(sz * 100)}" dirty="0"/></a:p>`;
  }
  return out + '</p:txBody>';
}

// ---------------- obrázky ----------------
type Media = { name: string; data: Uint8Array; ext: string };
function dataUrlBytes(u: string): { data: Uint8Array; ext: string } | null {
  const m = /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,(.*)$/i.exec(u);
  if (!m) return null;
  const bin = atob(m[2]);
  const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  const ext = m[1].toLowerCase().replace('jpeg', 'jpg');
  return { data: a, ext: ext === 'svg+xml' ? 'svg' : ext };
}

/** SVG (graf) → PNG pre PowerPoint. */
export async function svgToPng(svg: string, w: number, h: number, scale = 2): Promise<string> {
  const img = new Image();
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.includes('xmlns=') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'));
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('svg')); img.src = src; });
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const x = c.getContext('2d')!;
  x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

/** Webp/gif → PNG (PowerPoint ich nepozná). */
async function toPng(u: string): Promise<string> {
  const img = new Image();
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('img')); img.src = u; });
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext('2d')!.drawImage(img, 0, 0);
  return c.toDataURL('image/png');
}

function bgXml(b: Bg, t: Theme, alt: boolean, rel: (u: string) => string | null) {
  if (b.type === 'color') return `<p:bg><p:bgPr>${solid(col(b.color, t, alt))}<a:effectLst/></p:bgPr></p:bg>`;
  if (b.type === 'grad') {
    const ang = Math.round(((b.angle - 90 + 360) % 360) * 60000);
    return `<p:bg><p:bgPr><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:srgbClr val="${hex(col(b.from, t, alt))}"/></a:gs><a:gs pos="100000"><a:srgbClr val="${hex(col(b.to, t, alt))}"/></a:gs></a:gsLst><a:lin ang="${ang}" scaled="0"/></a:gradFill><a:effectLst/></p:bgPr></p:bg>`;
  }
  const r = rel(b.src);
  return r ? `<p:bg><p:bgPr><a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${r}"/><a:srcRect/><a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg>` : '';
}

function xfrm(e: El, tag = 'a:xfrm') {
  const a = [e.rot ? `rot="${Math.round(e.rot * 60000)}"` : '', e.flipH ? 'flipH="1"' : '', e.flipV ? 'flipV="1"' : ''].filter(Boolean).join(' ');
  return `<${tag}${a ? ' ' + a : ''}><a:off x="${E(e.x)}" y="${E(e.y)}"/><a:ext cx="${E(Math.max(0, e.w))}" cy="${E(Math.max(0, e.h))}"/></${tag}>`;
}
function lnXml(e: El, t: Theme, alt: boolean) {
  if (!e.stroke) return '<a:ln><a:noFill/></a:ln>';
  const dash = e.dash === 'dash' ? '<a:prstDash val="dash"/>' : e.dash === 'dot' ? '<a:prstDash val="sysDot"/>' : '';
  return `<a:ln w="${E(e.sw ?? 1.5)}">${solid(col(e.stroke, t, alt))}${dash}</a:ln>`;
}
const shadowXml = (e: El) => (e.shadow ? '<a:effectLst><a:outerShdw blurRad="152400" dist="76200" dir="5400000" algn="t" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="28000"/></a:srgbClr></a:outerShdw></a:effectLst>' : '');

// ---------------- animácie ----------------
const ANIM_PRESET: Record<string, [number, number]> = { appear: [1, 0], fade: [10, 0], fly: [2, 4], zoom: [53, 16], wipe: [22, 8], rise: [42, 0] };
const FLY_SUB: Record<string, number> = { b: 4, t: 1, l: 8, r: 2 };
function timingXml(items: { spid: number; e: El; isSp: boolean }[]) {
  if (!items.length) return '';
  let id = 3;
  const eff = items
    .map(({ spid, e }) => {
      const a = e.anim!;
      const dur = Math.round((a.dur ?? 0.6) * 1000);
      let [preset, sub] = ANIM_PRESET[a.type] ?? [10, 0];
      if (a.type === 'fly') sub = FLY_SUB[a.dir ?? 'b'];
      const tg = `<p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl>`;
      const c0 = id++, c1 = id++, c2 = id++, cs = id++;
      let fx = `<p:set><p:cBhvr><p:cTn id="${cs}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>${tg}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>`;
      const anim = (attr: string, from: string, to: string) => `<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base"><p:cTn id="${id++}" dur="${dur}" fill="hold"/>${tg}<p:attrNameLst><p:attrName>${attr}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val><p:strVal val="${from}"/></p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="${to}"/></p:val></p:tav></p:tavLst></p:anim>`;
      if (a.type === 'fade') fx += `<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${id++}" dur="${dur}"/>${tg}</p:cBhvr></p:animEffect>`;
      else if (a.type === 'wipe') fx += `<p:animEffect transition="in" filter="wipe(left)"><p:cBhvr><p:cTn id="${id++}" dur="${dur}"/>${tg}</p:cBhvr></p:animEffect>`;
      else if (a.type === 'fly') {
        const d = a.dir ?? 'b';
        fx += d === 'l' || d === 'r' ? anim('ppt_x', d === 'l' ? '0-#ppt_w/2' : '1+#ppt_w/2', '#ppt_x') + anim('ppt_y', '#ppt_y', '#ppt_y') : anim('ppt_x', '#ppt_x', '#ppt_x') + anim('ppt_y', d === 't' ? '0-#ppt_h/2' : '1+#ppt_h/2', '#ppt_y');
      } else if (a.type === 'zoom') fx += anim('ppt_w', '0', '#ppt_w') + anim('ppt_h', '0', '#ppt_h') + `<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${id++}" dur="${dur}"/>${tg}</p:cBhvr></p:animEffect>`;
      else if (a.type === 'rise') fx += anim('ppt_y', '#ppt_y+.1', '#ppt_y') + `<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${id++}" dur="${dur}"/>${tg}</p:cBhvr></p:animEffect>`;
      return `<p:par><p:cTn id="${c0}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="${c1}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="${c2}" presetID="${preset}" presetClass="entr" presetSubtype="${sub}" fill="hold" grpId="0" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${fx}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`;
    })
    .join('');
  const bld = items.filter((i) => i.isSp).map((i) => `<p:bldP spid="${i.spid}" grpId="0" animBg="1"/>`).join('');
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${eff}</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst>${bld ? `<p:bldLst>${bld}</p:bldLst>` : ''}</p:timing>`;
}

function transXml(s: Slide) {
  const tr = s.trans;
  if (!tr || tr.type === 'none') return '';
  const spd = tr.dur <= 0.5 ? 'fast' : tr.dur >= 1.2 ? 'slow' : 'med';
  const dir = { l: 'l', r: 'r', t: 'u', b: 'd' }[tr.dir ?? 'l'];
  const inner =
    tr.type === 'fade' ? '<p:fade/>'
    : tr.type === 'push' ? `<p:push dir="${dir}"/>`
    : tr.type === 'wipe' ? `<p:wipe dir="${dir}"/>`
    : tr.type === 'cover' ? `<p:cover dir="${dir}"/>`
    : tr.type === 'split' ? '<p:split orient="vert" dir="out"/>'
    : '<p:zoom/>';
  return `<p:transition spd="${spd}">${inner}</p:transition>`;
}

// ---------------- hlavný export ----------------
export async function toPptx(d: Deck, name: string, fitScale: Record<string, number>): Promise<string> {
  const zip = new JSZip();
  const t = d.theme;
  const media: Media[] = [];
  const mediaIdx = new Map<string, string>();
  const addMedia = (u: string): string | null => {
    if (mediaIdx.has(u)) return mediaIdx.get(u)!;
    const b = dataUrlBytes(u);
    if (!b) return null;
    const nm = `image${media.length + 1}.${b.ext === 'jpg' ? 'jpeg' : b.ext}`;
    media.push({ name: nm, data: b.data, ext: b.ext });
    mediaIdx.set(u, nm);
    return nm;
  };
  const tree = `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>`;
  const hasNotes = d.slides.some((s) => s.notes.trim());

  for (let si = 0; si < d.slides.length; si++) {
    const s = d.slides[si];
    const alt = !!s.alt;
    const rels: string[] = [`<Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`];
    const relOf = (u: string) => {
      const nm = addMedia(u);
      if (!nm) return null;
      const id = `rId${rels.length + 1}`;
      rels.push(`<Relationship Id="${id}" Type="${REL}/image" Target="../media/${nm}"/>`);
      return id;
    };
    let body = '';
    let sid = 2;
    const animItems: { spid: number; e: El; isSp: boolean }[] = [];
    const bgx = bgXml(slideBg(s, t), t, alt, relOf);
    for (const e of s.els) {
      const id = sid++;
      const nm = esc(e.ph === 'title' ? `Nadpis ${id}` : e.ph ? `Text ${id}` : `${{ text: 'Text', shape: 'Tvar', image: 'Obrázok', table: 'Tabuľka', chart: 'Graf', line: 'Čiara' }[e.type]} ${id}`);
      if (e.anim) animItems.push({ spid: id, e, isSp: e.type === 'text' || e.type === 'shape' });
      const op = e.opacity ?? 1;
      if (e.type === 'text') {
        const fill = e.fill ? solid(col(e.fill, t, alt), op) : '<a:noFill/>';
        const geom = e.radius ? `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${Math.min(50000, Math.round((e.radius / Math.min(e.w, e.h)) * 100000))}"/></a:avLst></a:prstGeom>` : '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
        body += `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${nm}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(e)}${geom}${fill}${lnXml(e, t, alt)}${shadowXml(e)}</p:spPr>${txBody(e, t, alt, fitScale[e.id] ?? 100)}</p:sp>`;
      } else if (e.type === 'shape') {
        const fill = e.fill ? solid(col(e.fill, t, alt), op) : '<a:noFill/>';
        const prst = PRST[e.shape ?? 'rect'] ?? 'rect';
        const av = e.shape === 'round' && e.radius ? `<a:gd name="adj" fmla="val ${Math.min(50000, Math.round((e.radius / Math.min(e.w, e.h)) * 100000))}"/>` : '';
        const ln = e.stroke ? lnXml(e, t, alt) : '<a:ln><a:noFill/></a:ln>';
        const tb = e.html ? txBody(e, t, alt, fitScale[e.id] ?? 100, { ins: [10, 6, 10, 6] }) : `<p:txBody><a:bodyPr rtlCol="0" anchor="ctr"/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:endParaRPr lang="sk-SK" dirty="0"/></a:p></p:txBody>`;
        body += `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${nm}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(e)}<a:prstGeom prst="${prst}"><a:avLst>${av}</a:avLst></a:prstGeom>${fill}${ln}${shadowXml(e)}</p:spPr>${tb}</p:sp>`;
      } else if (e.type === 'line') {
        const c = col(e.stroke ?? 'tx', t, alt);
        const dash = e.dash === 'dash' ? '<a:prstDash val="dash"/>' : e.dash === 'dot' ? '<a:prstDash val="sysDot"/>' : '';
        const ln = `<a:ln w="${E(e.sw ?? 2)}" cap="rnd">${solid(c)}${dash}${e.arrowStart ? '<a:headEnd type="triangle"/>' : ''}${e.arrowEnd ? '<a:tailEnd type="triangle"/>' : ''}</a:ln>`;
        body += `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id}" name="${nm}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>${xfrm({ ...e, flipV: e.lineDown === false })}<a:prstGeom prst="line"><a:avLst/></a:prstGeom>${ln}</p:spPr></p:cxnSp>`;
      } else if (e.type === 'image' || e.type === 'chart') {
        let src = e.src ?? '';
        if (e.type === 'chart' && e.chart) src = await svgToPng(chartSvg(e.chart, e.w, e.h, t, alt, fontOf(e, t).split(',')[0].replace(/["']/g, '')), e.w, e.h);
        if (src && /^data:image\/(webp|gif)/.test(src)) src = await toPng(src).catch(() => '');
        if (!src) continue;
        const rid = relOf(src);
        if (!rid) continue;
        // orezanie ako „vyplniť“ v editore
        let crop = '';
        if (e.type === 'image' && e.iw && e.ih) {
          const ri = e.iw / e.ih, rb = e.w / Math.max(1, e.h);
          if (ri > rb) { const c = Math.round(((1 - rb / ri) / 2) * 100000); crop = `<a:srcRect l="${c}" r="${c}"/>`; }
          else if (ri < rb) { const c = Math.round(((1 - ri / rb) / 2) * 100000); crop = `<a:srcRect t="${c}" b="${c}"/>`; }
        }
        const geom = e.radius ? `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${Math.min(50000, Math.round((e.radius / Math.min(e.w, e.h)) * 100000))}"/></a:avLst></a:prstGeom>` : '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
        body += `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${nm}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}">${op < 1 ? `<a:alphaModFix amt="${Math.round(op * 100000)}"/>` : ''}</a:blip>${crop}<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(e)}${geom}${e.stroke ? lnXml(e, t, alt) : ''}${shadowXml(e)}</p:spPr></p:pic>`;
      } else if (e.type === 'table') {
        body += tableXml(e, id, nm, t, alt);
      }
    }
    const shown = s.hidden ? ' show="0"' : '';
    zip.file(
      `ppt/slides/slide${si + 1}.xml`,
      `${X}<p:sld ${NS}${shown}><p:cSld>${bgx}<p:spTree>${tree}${body}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>${transXml(s)}${timingXml(animItems)}</p:sld>`,
    );
    if (hasNotes) {
      rels.push(`<Relationship Id="rId${rels.length + 1}" Type="${REL}/notesSlide" Target="../notesSlides/notesSlide${si + 1}.xml"/>`);
      const paras = (s.notes || '').split('\n').map((l) => `<a:p><a:r><a:rPr lang="sk-SK" dirty="0"/><a:t>${esc(l)}</a:t></a:r></a:p>`).join('') || '<a:p><a:endParaRPr lang="sk-SK"/></a:p>';
      zip.file(
        `ppt/notesSlides/notesSlide${si + 1}.xml`,
        `${X}<p:notes ${NS}><p:cSld><p:spTree>${tree}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Obrázok snímky"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Poznámky"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${paras}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`,
      );
      zip.file(`ppt/notesSlides/_rels/notesSlide${si + 1}.xml.rels`, `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/notesMaster" Target="../notesMasters/notesMaster1.xml"/><Relationship Id="rId2" Type="${REL}/slide" Target="../slides/slide${si + 1}.xml"/></Relationships>`);
    }
    zip.file(`ppt/slides/_rels/slide${si + 1}.xml.rels`, `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`);
  }

  for (const m of media) zip.file(`ppt/media/${m.name}`, m.data);
  const n = d.slides.length;
  const exts = [...new Set(media.map((m) => (m.ext === 'jpg' ? 'jpeg' : m.ext)))];
  const mime: Record<string, string> = { jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp' };
  zip.file(
    '[Content_Types].xml',
    `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${exts.map((e) => `<Default Extension="${e}" ContentType="${mime[e]}"/>`).join('')}<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${hasNotes ? '<Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/>' : ''}<Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/><Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>${d.slides
      .map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>${hasNotes ? `<Override PartName="/ppt/notesSlides/notesSlide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>` : ''}`)
      .join('')}</Types>`,
  );
  zip.file('_rels/.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/></Relationships>`);
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  zip.file('docProps/core.xml', `${X}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(name)}</dc:title><dc:creator>SCANKO</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  zip.file('docProps/app.xml', `${X}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>SCANKO Slides – Developed by Matúš Bereš</Application><Slides>${n}</Slides><PresentationFormat>${d.w / d.h > 1.5 ? 'Širokouhlá' : 'Na obrazovke (4:3)'}</PresentationFormat></Properties>`);
  const masterRel = hasNotes ? `<Relationship Id="rId${n + 6}" Type="${REL}/notesMaster" Target="notesMasters/notesMaster1.xml"/>` : '';
  zip.file(
    'ppt/presentation.xml',
    `${X}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>${hasNotes ? `<p:notesMasterIdLst><p:notesMasterId r:id="rId${n + 6}"/></p:notesMasterIdLst>` : ''}<p:sldIdLst>${d.slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 5}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${E(d.w)}" cy="${E(d.h)}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle><a:defPPr><a:defRPr lang="sk-SK"/></a:defPPr></p:defaultTextStyle></p:presentation>`,
  );
  // rId1 master, rId2 theme, rId3 presProps, rId4 viewProps, rId5+ snímky, potom tableStyles a notesMaster
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="${REL}/theme" Target="theme/theme1.xml"/><Relationship Id="rId3" Type="${REL}/presProps" Target="presProps.xml"/><Relationship Id="rId4" Type="${REL}/viewProps" Target="viewProps.xml"/>${d.slides
      .map((_, i) => `<Relationship Id="rId${i + 5}" Type="${REL}/slide" Target="slides/slide${i + 1}.xml"/>`)
      .join('')}<Relationship Id="rId${n + 5}" Type="${REL}/tableStyles" Target="tableStyles.xml"/>${masterRel}</Relationships>`,
  );
  zip.file('ppt/presProps.xml', `${X}<p:presentationPr ${NS}/>`);
  zip.file('ppt/viewProps.xml', `${X}<p:viewPr ${NS}><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>`);
  zip.file('ppt/tableStyles.xml', `${X}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`);
  zip.file(
    'ppt/slideMasters/slideMaster1.xml',
    `${X}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${tree}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="4400"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mj-lt"/></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr><a:defRPr sz="2400"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>`,
  );
  zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="${REL}/theme" Target="../theme/theme1.xml"/></Relationships>`);
  zip.file('ppt/slideLayouts/slideLayout1.xml', `${X}<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Prázdna"><p:spTree>${tree}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
  zip.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`);
  zip.file('ppt/theme/theme1.xml', themeXml(t));
  if (hasNotes) {
    zip.file('ppt/theme/theme2.xml', themeXml(t));
    zip.file(
      'ppt/notesMasters/notesMaster1.xml',
      `${X}<p:notesMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${tree}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Obrázok snímky"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="381000" y="685800"/><a:ext cx="6096000" cy="3429000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln></p:spPr></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Poznámky"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4343400"/><a:ext cx="5486400" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="sk-SK"/></a:p></p:txBody></p:sp></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:notesStyle><a:lvl1pPr marL="0" algn="l" defTabSz="914400"><a:defRPr sz="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr></p:notesStyle></p:notesMaster>`,
    );
    zip.file('ppt/notesMasters/_rels/notesMaster1.xml.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/theme" Target="../theme/theme2.xml"/></Relationships>`);
  }
  return zip.generateAsync({ type: 'base64', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

function tableXml(e: El, id: number, nm: string, t: Theme, alt: boolean) {
  const rows = e.rows ?? [['']];
  const st = e.tbl ?? { head: true, band: true, color: 'acc', size: 16 };
  const c = col(st.color, t, alt);
  const cw = e.colW ?? rows[0].map(() => 1);
  const sum = cw.reduce((a, b) => a + b, 0);
  const rh = E(e.h / rows.length);
  const mixc = (k: number) => {
    const p = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    return p.map((v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join('').toUpperCase();
  };
  const line = mixc(0.6);
  const fam = fontOf(e, t).split(',')[0].replace(/["']/g, '');
  const txt = hex(col('tx', t, false));
  const brd = (s: string) => `<a:${s} w="12700"><a:solidFill><a:srgbClr val="${line}"/></a:solidFill></a:${s}>`;
  const body = rows
    .map((r, i) => {
      const head = st.head && i === 0;
      const fill = head ? hex(c) : st.band && i % 2 === (st.head ? 0 : 1) ? mixc(0.86) : 'FFFFFF';
      return `<a:tr h="${rh}">${r
        .map((v) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${String(v ?? '').split('\n').map((l) => `<a:p><a:r><a:rPr lang="sk-SK" sz="${Math.round(st.size * 100)}"${head ? ' b="1"' : ''} dirty="0"><a:solidFill><a:srgbClr val="${head ? 'FFFFFF' : txt}"/></a:solidFill><a:latin typeface="${esc(fam)}"/></a:rPr><a:t>${esc(l)}</a:t></a:r></a:p>`).join('')}</a:txBody><a:tcPr marL="${E(8)}" marR="${E(8)}" marT="${E(5)}" marB="${E(5)}" anchor="ctr">${brd('lnL')}${brd('lnR')}${brd('lnT')}${brd('lnB')}<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill></a:tcPr></a:tc>`)
        .join('')}</a:tr>`;
    })
    .join('');
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="${nm}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${E(e.x)}" y="${E(e.y)}"/><a:ext cx="${E(e.w)}" cy="${E(e.h)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="${st.head ? 1 : 0}" bandRow="${st.band ? 1 : 0}"/><a:tblGrid>${cw.map((w) => `<a:gridCol w="${E((w / sum) * e.w)}"/>`).join('')}</a:tblGrid>${body}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
}

function themeXml(t: Theme) {
  const h = (c: string) => hex(c);
  return `${X}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${esc(t.name)}"><a:themeElements><a:clrScheme name="${esc(t.name)}"><a:dk1><a:srgbClr val="${h(t.tx)}"/></a:dk1><a:lt1><a:srgbClr val="${h(t.bg)}"/></a:lt1><a:dk2><a:srgbClr val="${h(t.bg2)}"/></a:dk2><a:lt2><a:srgbClr val="${h(t.tx2)}"/></a:lt2><a:accent1><a:srgbClr val="${h(t.acc)}"/></a:accent1><a:accent2><a:srgbClr val="${h(t.acc2)}"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="${h(t.acc)}"/></a:hlink><a:folHlink><a:srgbClr val="${h(t.acc2)}"/></a:folHlink></a:clrScheme><a:fontScheme name="${esc(t.name)}"><a:majorFont><a:latin typeface="${esc(t.tfont)}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${esc(t.font)}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="SCANKO"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
}

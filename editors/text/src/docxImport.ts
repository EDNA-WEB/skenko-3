// Načítanie .docx so zachovaním formátovania (písmo, farby, zarovnanie, odsadenie, zoznamy,
// tabuľky s farbami a zlúčením, obrázky v správnej veľkosti, zlomy strán, hlavička, päta, okraje).
import JSZip from 'jszip';
import type { PageSettings } from './page';
import { PAGE_SIZES } from './page';

type Props = Record<string, any>;
type StyleDef = { name: string; basedOn?: string; type: string; pPr?: Element; rPr?: Element; numId?: string; ilvl?: number };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const kids = (el: Element | null | undefined, tag?: string) => (el ? [...el.children].filter((c) => !tag || c.tagName === tag) : []);
const kid = (el: Element | null | undefined, tag: string) => kids(el, tag)[0] as Element | undefined;
const att = (el: Element | undefined | null, name: string) => (el ? el.getAttribute(name) : null);
const val = (el: Element | undefined | null) => att(el, 'w:val');
const on = (el: Element | undefined) => !!el && !['0', 'false', 'none'].includes(val(el) ?? '');
const twCm = (tw: number) => Math.round((tw / 567) * 100) / 100;

const HL: Record<string, string> = {
  yellow: '#FFFF00', green: '#00FF00', cyan: '#00FFFF', magenta: '#FF00FF', blue: '#0000FF', red: '#FF0000', darkBlue: '#00008B', darkCyan: '#008B8B',
  darkGreen: '#006400', darkMagenta: '#8B008B', darkRed: '#8B0000', darkYellow: '#808000', darkGray: '#A9A9A9', lightGray: '#D3D3D3', black: '#000000', white: '#FFFFFF',
};
const UL: Record<string, string> = { double: 'double', thick: 'thick', dotted: 'dotted', dottedHeavy: 'dotted', dash: 'dashed', dashedHeavy: 'dashed', dashLong: 'dashed', wave: 'wavy', wavyHeavy: 'wavy', wavyDouble: 'wavy' };
const NUMFMT: Record<string, string> = { decimal: 'decimal', lowerLetter: 'lower-alpha', upperLetter: 'upper-alpha', lowerRoman: 'lower-roman', upperRoman: 'upper-roman' };

export async function docxToHtml(buf: ArrayBuffer): Promise<{ html: string; page: Partial<PageSettings> }> {
  const zip = await JSZip.loadAsync(buf);
  const xml = async (p: string) => {
    const f = zip.file(p);
    return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null;
  };
  const doc = await xml('word/document.xml');
  if (!doc) throw new Error('Súbor nie je dokument Word (.docx).');
  const rels = await loadRels('word/_rels/document.xml.rels');
  const styles = await xml('word/styles.xml');
  const numbering = await xml('word/numbering.xml');

  async function loadRels(p: string) {
    const r = await xml(p);
    const m: Record<string, { target: string; type: string; external: boolean }> = {};
    r?.querySelectorAll('Relationship').forEach((e) => {
      m[e.getAttribute('Id')!] = { target: e.getAttribute('Target') ?? '', type: e.getAttribute('Type') ?? '', external: e.getAttribute('TargetMode') === 'External' };
    });
    return m;
  }

  // ---------- štýly ----------
  const S: Record<string, StyleDef> = {};
  let defRPr: Element | undefined;
  let defPPr: Element | undefined;
  let defaultPara = '';
  if (styles) {
    const dd = kid(styles.documentElement, 'w:docDefaults');
    defRPr = kid(kid(dd, 'w:rPrDefault'), 'w:rPr');
    defPPr = kid(kid(dd, 'w:pPrDefault'), 'w:pPr');
    for (const st of kids(styles.documentElement, 'w:style')) {
      const id = att(st, 'w:styleId') ?? '';
      const pPr = kid(st, 'w:pPr');
      const numPr = kid(pPr, 'w:numPr');
      S[id] = {
        name: (val(kid(st, 'w:name')) ?? id).toLowerCase(),
        basedOn: val(kid(st, 'w:basedOn')) ?? undefined,
        type: att(st, 'w:type') ?? '',
        pPr,
        rPr: kid(st, 'w:rPr'),
        numId: val(kid(numPr, 'w:numId')) ?? undefined,
        ilvl: numPr ? +(val(kid(numPr, 'w:ilvl')) ?? 0) : undefined,
      };
      if (att(st, 'w:type') === 'paragraph' && att(st, 'w:default') === '1') defaultPara = id;
    }
  }
  const chain = (id: string | null | undefined) => {
    const out: StyleDef[] = [];
    let cur = id ? S[id] : undefined;
    let guard = 0;
    while (cur && guard++ < 20) {
      out.unshift(cur);
      cur = cur.basedOn ? S[cur.basedOn] : undefined;
    }
    return out;
  };

  // ---------- číslovanie ----------
  const numFmt = (numId: string, ilvl: number): string => {
    if (!numbering) return 'bullet';
    const num = [...numbering.getElementsByTagName('w:num')].find((n) => att(n, 'w:numId') === numId);
    const absId = val(kid(num, 'w:abstractNumId'));
    const abs = [...numbering.getElementsByTagName('w:abstractNum')].find((a) => att(a, 'w:abstractNumId') === absId);
    const lvl = kids(abs, 'w:lvl').find((l) => att(l, 'w:ilvl') === String(ilvl)) ?? kids(abs, 'w:lvl')[0];
    return val(kid(lvl, 'w:numFmt')) ?? 'bullet';
  };
  /** Odsadenie úrovne zoznamu v cm (podľa definície číslovania). */
  const lvlLeft = (numId: string, ilvl: number): number => {
    const num = numbering && [...numbering.getElementsByTagName('w:num')].find((n) => att(n, 'w:numId') === numId);
    const absId = val(kid(num, 'w:abstractNumId'));
    const abs = numbering && [...numbering.getElementsByTagName('w:abstractNum')].find((a) => att(a, 'w:abstractNumId') === absId);
    const lvl = kids(abs, 'w:lvl').find((l) => att(l, 'w:ilvl') === String(ilvl));
    const ind = kid(kid(lvl, 'w:pPr'), 'w:ind');
    const l = att(ind, 'w:left') ?? att(ind, 'w:start');
    return l ? twCm(+l) : 0.63 * (ilvl + 1);
  };
  const bulletChar = (numId: string, ilvl: number) => {
    const num = numbering && [...numbering.getElementsByTagName('w:num')].find((n) => att(n, 'w:numId') === numId);
    const absId = val(kid(num, 'w:abstractNumId'));
    const abs = numbering && [...numbering.getElementsByTagName('w:abstractNum')].find((a) => att(a, 'w:abstractNumId') === absId);
    const lvl = kids(abs, 'w:lvl').find((l) => att(l, 'w:ilvl') === String(ilvl));
    const t = val(kid(lvl, 'w:lvlText')) ?? '';
    return t === 'o' || t === '◦' ? 'circle' : t === '' || t === '▪' || t === '■' ? 'square' : t === '–' || t === '-' ? 'dash' : t === '✓' || t === '' ? 'check' : t === '➢' || t === '' ? 'arrow' : 'disc';
  };

  // ---------- vlastnosti behu (písmo) ----------
  const runProps = (rPr: Element | undefined, into: Props) => {
    if (!rPr) return into;
    for (const c of kids(rPr)) {
      switch (c.tagName) {
        case 'w:b': into.b = on(c); break;
        case 'w:i': into.i = on(c); break;
        case 'w:strike': into.s = on(c); break;
        case 'w:dstrike': into.ds = on(c); break;
        case 'w:caps': into.caps = on(c); break;
        case 'w:vanish': into.hidden = on(c); break;
        case 'w:u': { const v = val(c) ?? 'single'; into.u = v === 'none' ? null : v; break; }
        case 'w:color': { const v = val(c); into.color = v && v !== 'auto' ? '#' + v : null; break; }
        case 'w:sz': into.size = +(val(c) ?? 22) / 2; break;
        case 'w:rFonts': { const f = att(c, 'w:ascii') ?? att(c, 'w:hAnsi'); if (f) into.font = f; break; }
        case 'w:highlight': { const v = val(c) ?? ''; into.hl = v === 'none' ? null : HL[v] ?? null; break; }
        case 'w:shd': { const f = att(c, 'w:fill'); if (f && f !== 'auto') into.hl = '#' + f; break; }
        case 'w:vertAlign': into.va = val(c); break;
        case 'w:spacing': { const v = +(val(c) ?? 0); into.sp = v ? Math.round((v / 20) * 10) / 10 : null; break; }
      }
    }
    return into;
  };
  // predvolené písmo dokumentu
  const base: Props = {};
  runProps(defRPr, base);
  for (const s of chain(defaultPara)) runProps(s.rPr, base);
  const defFont = base.font ?? 'Calibri';
  const defSize = base.size ?? 11;

  // ---------- vlastnosti odseku ----------
  const paraProps = (pPr: Element | undefined, into: Props) => {
    if (!pPr) return into;
    for (const c of kids(pPr)) {
      switch (c.tagName) {
        case 'w:jc': { const v = val(c); into.align = v === 'both' || v === 'distribute' ? 'justify' : v === 'center' ? 'center' : v === 'right' || v === 'end' ? 'right' : 'left'; break; }
        case 'w:spacing': {
          if (att(c, 'w:before')) into.before = +att(c, 'w:before')! / 20;
          if (att(c, 'w:after')) into.after = +att(c, 'w:after')! / 20;
          const line = att(c, 'w:line'), rule = att(c, 'w:lineRule');
          if (line && (!rule || rule === 'auto')) into.line = Math.round((+line / 240) * 100) / 100;
          break;
        }
        case 'w:ind': {
          const l = att(c, 'w:left') ?? att(c, 'w:start'), r = att(c, 'w:right') ?? att(c, 'w:end');
          if (l != null) into.left = twCm(+l);
          if (r != null) into.right = twCm(+r);
          if (att(c, 'w:firstLine')) into.first = twCm(+att(c, 'w:firstLine')!);
          if (att(c, 'w:hanging')) into.first = -twCm(+att(c, 'w:hanging')!);
          break;
        }
        case 'w:shd': { const f = att(c, 'w:fill'); into.shade = f && f !== 'auto' ? '#' + f : null; break; }
        // rámček iba ak má odsek aspoň tri strany (samotná čiara pod nadpisom nie je rámček)
        case 'w:pBdr': into.border = kids(c).filter((b) => (val(b) ?? 'none') !== 'none' && (val(b) ?? '') !== 'nil').length >= 3; break;
        case 'w:pageBreakBefore': into.pbb = on(c); break;
        case 'w:numPr': { const id = val(kid(c, 'w:numId')); into.numId = id && id !== '0' ? id : null; into.ilvl = +(val(kid(c, 'w:ilvl')) ?? 0); break; }
      }
    }
    return into;
  };

  // ---------- obrázky ----------
  const media: Record<string, string> = {};
  async function imgSrc(rid: string, relMap: typeof rels, dir = 'word/') {
    const r = relMap[rid];
    if (!r || r.external) return null;
    const path = (dir + r.target).replace(/[^/]+\/\.\.\//g, '').replace(/^word\/\//, 'word/');
    const p = r.target.startsWith('/') ? r.target.slice(1) : path;
    if (media[p]) return media[p];
    const f = zip.file(p);
    if (!f) return null;
    const ext = p.split('.').pop()!.toLowerCase();
    const mime = ext === 'png' ? 'image/png' : ext === 'gif' ? 'image/gif' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : ext === 'bmp' ? 'image/bmp' : null;
    if (!mime) return null; // EMF/WMF prehliadač nevie zobraziť
    media[p] = `data:${mime};base64,${await f.async('base64')}`;
    return media[p];
  }

  // ---------- prevod tela ----------
  type Block = { kind: 'p'; html: string; list?: { numId: string; ilvl: number; left?: number } } | { kind: 'raw'; html: string };

  async function runsHtml(parent: Element, relMap: typeof rels, pStyleRun: Props): Promise<{ html: string; breaks: number; images: string[] }> {
    let html = '';
    let breaks = 0;
    const images: string[] = [];
    const doRun = async (r: Element) => {
      const p: Props = { ...pStyleRun };
      const rPr = kid(r, 'w:rPr');
      const rs = val(kid(rPr, 'w:rStyle'));
      for (const s of chain(rs)) runProps(s.rPr, p);
      runProps(rPr, p);
      let text = '';
      for (const c of kids(r)) {
        if (c.tagName === 'w:t') text += esc(c.textContent ?? '');
        else if (c.tagName === 'w:tab') text += '\t';
        else if (c.tagName === 'w:br') {
          if (att(c, 'w:type') === 'page') breaks++;
          else text += '<br>';
        } else if (c.tagName === 'w:noBreakHyphen') text += '‑';
        else if (c.tagName === 'w:sym') text += '•';
        else if (c.tagName === 'w:drawing' || c.tagName === 'mc:AlternateContent') {
          const ext = c.getElementsByTagName('wp:extent')[0];
          const blip = c.getElementsByTagName('a:blip')[0];
          const rid = blip?.getAttribute('r:embed');
          if (rid) {
            const src = await imgSrc(rid, relMap);
            if (src) {
              const w = ext ? Math.round(+(ext.getAttribute('cx') ?? 0) / 9525) : 0;
              const h = ext ? Math.round(+(ext.getAttribute('cy') ?? 0) / 9525) : 0;
              images.push(`<img src="${src}"${w ? ` width="${w}"` : ''}${h ? ` height="${h}"` : ''}>`);
            }
          }
          // text z textových polí
          for (const tb of [...c.getElementsByTagName('w:txbxContent')].slice(0, 1)) for (const tp of kids(tb, 'w:p')) images.push(`<p>${(await runsHtml(tp, relMap, {})).html}</p>`);
        } else if (c.tagName === 'w:pict') {
          const im = c.getElementsByTagName('v:imagedata')[0];
          const rid = im?.getAttribute('r:id');
          if (rid) {
            const src = await imgSrc(rid, relMap);
            if (src) images.push(`<img src="${src}">`);
          }
        }
      }
      if (!text) return;
      html += wrap(text, p);
    };
    for (const c of kids(parent)) {
      if (c.tagName === 'w:r') await doRun(c);
      else if (c.tagName === 'w:hyperlink') {
        const rid = att(c, 'r:id');
        const href = rid ? rels[rid]?.target : att(c, 'w:anchor') ? '#' + att(c, 'w:anchor') : null;
        const inner = await runsHtml(c, relMap, pStyleRun);
        html += href ? `<a href="${esc(href)}">${inner.html}</a>` : inner.html;
        images.push(...inner.images);
      } else if (['w:fldSimple', 'w:smartTag', 'w:ins', 'w:customXml', 'w:sdt', 'w:sdtContent', 'w:bdo', 'w:dir'].includes(c.tagName)) {
        const inner = await runsHtml(c.tagName === 'w:sdt' ? kid(c, 'w:sdtContent') ?? c : c, relMap, pStyleRun);
        html += inner.html;
        breaks += inner.breaks;
        images.push(...inner.images);
      }
    }
    return { html, breaks, images };
  }

  function wrap(text: string, p: Props) {
    let t = text;
    const css: string[] = [];
    const attrs: string[] = [];
    if (p.color && p.color.toLowerCase() !== '#000000') css.push(`color:${p.color}`);
    if (p.size && Math.abs(p.size - (p.inHeading ? p.size : defSize)) > 0.01 && !p.inHeading) css.push(`font-size:${p.size}pt`);
    if (p.font && p.font !== defFont && !p.inHeading) css.push(`font-family:${p.font.includes(' ') ? `'${p.font}'` : p.font}`);
    if (p.ds) attrs.push('data-dstrike="1"');
    if (p.caps) attrs.push('data-upper="1"');
    if (p.hidden) attrs.push('data-hidden="1"');
    if (p.sp) attrs.push(`data-spacing="${p.sp}"`);
    if (p.u && UL[p.u]) attrs.push(`data-ul="${UL[p.u]}"`);
    if (css.length || attrs.length) t = `<span${css.length ? ` style="${css.join(';')}"` : ''}${attrs.length ? ' ' + attrs.join(' ') : ''}>${t}</span>`;
    if (p.hl) t = `<mark data-color="${p.hl}" style="background-color:${p.hl}">${t}</mark>`;
    if (p.va === 'superscript') t = `<sup>${t}</sup>`;
    if (p.va === 'subscript') t = `<sub>${t}</sub>`;
    if (p.s) t = `<s>${t}</s>`;
    if (p.u && !UL[p.u]) t = `<u>${t}</u>`;
    if (p.i) t = `<em>${t}</em>`;
    if (p.b) t = `<strong>${t}</strong>`;
    return t;
  }

  async function paragraph(pEl: Element, relMap: typeof rels): Promise<Block[]> {
    const pPr = kid(pEl, 'w:pPr');
    const sid = val(kid(pPr, 'w:pStyle')) ?? defaultPara;
    const ch = chain(sid);
    const sname = S[sid]?.name ?? '';
    const pp: Props = {};
    paraProps(defPPr, pp);
    let styleNum: { numId?: string; ilvl?: number } = {};
    for (const s of ch) {
      paraProps(s.pPr, pp);
      if (s.numId) styleNum = { numId: s.numId, ilvl: s.ilvl ?? 0 };
    }
    paraProps(pPr, pp);
    const heading = /^heading ([1-9])$/.exec(sname);
    const lvl = heading ? Math.min(3, +heading[1]) : 0;
    const isTitle = sname === 'title';
    const isSubtitle = sname === 'subtitle';
    // písmo zo štýlu odseku (okrem nadpisov – tie majú vlastný vzhľad editora)
    const runBase: Props = {};
    if (!lvl && !isTitle) for (const s of ch) runProps(s.rPr, runBase);
    if (lvl || isTitle) runBase.inHeading = true;
    const { html, breaks, images } = await runsHtml(pEl, relMap, runBase);
    const out: Block[] = [];
    if (pp.pbb) out.push({ kind: 'raw', html: '<div data-page-break="1"></div>' });
    const css: string[] = [];
    const attrs: string[] = [];
    if (pp.align && pp.align !== 'left') css.push(`text-align:${pp.align}`);
    if (pp.line && Math.abs(pp.line - 1.08) > 0.03 && Math.abs(pp.line - 1.15) > 0.03) css.push(`line-height:${pp.line}`);
    if (pp.before) css.push(`margin-top:${pp.before}pt`);
    if (pp.after != null && pp.after !== 8 && pp.after !== 10) css.push(`margin-bottom:${pp.after}pt`);
    const numId = pp.numId === undefined ? styleNum.numId : pp.numId;
    const isList = !!numId && !lvl;
    if (!isList) {
      if (pp.left) css.push(`margin-left:${pp.left}cm`);
      if (pp.first) css.push(`text-indent:${pp.first}cm`);
    }
    if (pp.right) css.push(`margin-right:${pp.right}cm`);
    if (pp.shade) attrs.push(`data-shade="${pp.shade}"`);
    if (pp.border) attrs.push('data-border="1"');
    if (isTitle) attrs.push('data-style="title"');
    else if (isSubtitle) attrs.push('data-style="subtitle"');
    else if (sname === 'no spacing') attrs.push('data-style="nospacing"');
    const a = `${css.length ? ` style="${css.join(';')}"` : ''}${attrs.length ? ' ' + attrs.join(' ') : ''}`;
    const tag = lvl ? `h${lvl}` : 'p';
    const content = html.replace(/\t/g, '&emsp;&emsp;');
    if (content || !images.length) out.push({ kind: 'p', html: `<${tag}${a}>${content}</${tag}>`, list: isList ? { numId: numId!, ilvl: pp.ilvl ?? styleNum.ilvl ?? 0, left: pp.left } : undefined });
    for (const im of images) out.push({ kind: 'raw', html: im.startsWith('<img') ? `<p${pp.align && pp.align !== 'left' ? ` style="text-align:${pp.align}"` : ''}>${im}</p>` : im });
    for (let k = 0; k < breaks; k++) out.push({ kind: 'raw', html: '<div data-page-break="1"></div>' });
    return out;
  }

  async function table(t: Element, relMap: typeof rels): Promise<string> {
    const grid = kids(kid(t, 'w:tblGrid'), 'w:gridCol').map((g) => Math.round(+(att(g, 'w:w') ?? 0) / 15));
    const rows = kids(t, 'w:tr');
    // zvislé zlúčenie: počítanie rowspan
    type C = { el: Element; col: number; span: number; vm: string | null; rowspan: number; skip: boolean };
    const R: C[][] = rows.map((tr) => {
      let col = 0;
      return kids(tr, 'w:tc').map((tc) => {
        const tcPr = kid(tc, 'w:tcPr');
        const span = +(val(kid(tcPr, 'w:gridSpan')) ?? 1);
        const vmEl = kid(tcPr, 'w:vMerge');
        const vm = vmEl ? val(vmEl) ?? 'continue' : null;
        const c = { el: tc, col, span, vm, rowspan: 1, skip: false };
        col += span;
        return c;
      });
    });
    R.forEach((row, ri) =>
      row.forEach((c) => {
        if (c.vm !== 'continue') return;
        c.skip = true;
        for (let k = ri - 1; k >= 0; k--) {
          const up = R[k].find((x) => x.col === c.col);
          if (up && !up.skip) {
            up.rowspan++;
            break;
          }
        }
      }),
    );
    let html = '<table><tbody>';
    for (let ri = 0; ri < R.length; ri++) {
      const isHead = !!kid(kid(rows[ri], 'w:trPr'), 'w:tblHeader');
      html += '<tr>';
      for (const c of R[ri]) {
        if (c.skip) continue;
        const tcPr = kid(c.el, 'w:tcPr');
        const fill = att(kid(tcPr, 'w:shd'), 'w:fill');
        const w = grid.slice(c.col, c.col + c.span);
        const tag = isHead ? 'th' : 'td';
        const inner = await blocks(kids(c.el), relMap);
        html += `<${tag}${c.span > 1 ? ` colspan="${c.span}"` : ''}${c.rowspan > 1 ? ` rowspan="${c.rowspan}"` : ''}${w.length && w.every(Boolean) ? ` colwidth="${w.join(',')}"` : ''}${fill && fill !== 'auto' ? ` data-bg="#${fill}"` : ''}>${inner || '<p></p>'}</${tag}>`;
      }
      html += '</tr>';
    }
    return html + '</tbody></table>';
  }

  async function blocks(els: Element[], relMap: typeof rels): Promise<string> {
    const out: Block[] = [];
    for (const el of els) {
      if (el.tagName === 'w:p') out.push(...(await paragraph(el, relMap)));
      else if (el.tagName === 'w:tbl') out.push({ kind: 'raw', html: await table(el, relMap) });
      else if (el.tagName === 'w:sdt') out.push({ kind: 'raw', html: await blocks(kids(kid(el, 'w:sdtContent')), relMap) });
      else if (el.tagName === 'w:customXml') out.push({ kind: 'raw', html: await blocks(kids(el), relMap) });
    }
    return listify(out);
  }

  /** Odseky s číslovaním → vnorené zoznamy. */
  function listify(items: Block[]): string {
    let html = '';
    const stack: { tag: string; level: number }[] = [];
    const indents: number[] = [];
    const close = (toLevel: number) => {
      while (stack.length && stack[stack.length - 1].level > toLevel) html += `</li></${stack.pop()!.tag}>`;
    };
    for (const b of items) {
      const list = b.kind === 'p' ? b.list : undefined;
      if (!list) {
        close(-1);
        indents.length = 0;
        html += b.html;
        continue;
      }
      const fmt = numFmt(list.numId, list.ilvl);
      const ordered = fmt !== 'bullet' && fmt !== 'none';
      const tag = ordered ? 'ol' : 'ul';
      // úroveň vnorenia podľa skutočného odsadenia (rôzne štýly „Odrážka“, „Odrážka 2“ majú vlastné číslovanie)
      const left = list.left ?? lvlLeft(list.numId, list.ilvl);
      let lvl = 0;
      if (indents.length) {
        if (left > indents[indents.length - 1] + 0.1) lvl = indents.length;
        else {
          lvl = 0;
          for (let i = indents.length - 1; i >= 0; i--) if (indents[i] <= left + 0.1) { lvl = i; break; }
        }
      }
      lvl = Math.min(8, lvl);
      indents.length = lvl;
      indents[lvl] = left;
      const top = stack[stack.length - 1];
      if (top && top.level > lvl) close(lvl);
      const cur = stack[stack.length - 1];
      if (!cur || cur.level < lvl) {
        const attr = ordered ? ` data-ns="${NUMFMT[fmt] ?? 'decimal'}"` : ` data-ls="${bulletChar(list.numId, lvl)}"`;
        html += `<${tag}${attr}><li>`;
        stack.push({ tag, level: lvl });
      } else if (cur.tag !== tag) {
        html += `</li></${stack.pop()!.tag}>`;
        html += `<${tag}${ordered ? ` data-ns="${NUMFMT[fmt] ?? 'decimal'}"` : ` data-ls="${bulletChar(list.numId, lvl)}"`}><li>`;
        stack.push({ tag, level: lvl });
      } else html += '</li><li>';
      html += b.html;
    }
    close(-1);
    return html;
  }

  const body = kid(doc.documentElement, 'w:body');
  const html = await blocks(kids(body), rels);

  // ---------- strana, hlavička, päta ----------
  const page: Partial<PageSettings> = { defaultFont: defFont, defaultSize: defSize };
  const sect = kid(body, 'w:sectPr') ?? [...doc.getElementsByTagName('w:sectPr')].pop();
  if (sect) {
    const sz = kid(sect, 'w:pgSz');
    if (sz) {
      let w = +(att(sz, 'w:w') ?? 11906), h = +(att(sz, 'w:h') ?? 16838);
      const land = att(sz, 'w:orient') === 'landscape' || w > h;
      if (w > h) [w, h] = [h, w];
      const mmW = w / 56.7, mmH = h / 56.7;
      const found = Object.entries(PAGE_SIZES).find(([, d]) => Math.abs(d.w - mmW) < 3 && Math.abs(d.h - mmH) < 3);
      if (found) page.size = found[0];
      page.orientation = land ? 'landscape' : 'portrait';
    }
    const mar = kid(sect, 'w:pgMar');
    if (mar) page.margins = { top: twCm(+(att(mar, 'w:top') ?? 1417)), bottom: twCm(+(att(mar, 'w:bottom') ?? 1417)), left: twCm(+(att(mar, 'w:left') ?? 1417)), right: twCm(+(att(mar, 'w:right') ?? 1417)) };
    const cols = +(att(kid(sect, 'w:cols'), 'w:num') ?? 1);
    if (cols > 1) page.columns = Math.min(3, cols);
    const hf = async (tag: string) => {
      const ref = kids(sect, tag).find((r) => att(r, 'w:type') === 'default') ?? kids(sect, tag)[0];
      const rid = att(ref, 'r:id');
      const target = rid ? rels[rid]?.target : null;
      if (!target) return { text: '', page: false };
      const x = await xml('word/' + target.replace(/^\//, ''));
      if (!x) return { text: '', page: false };
      const hasPage = [...x.getElementsByTagName('w:instrText'), ...x.getElementsByTagName('w:fldSimple')].some((e) => /PAGE\b/.test(e.textContent + ' ' + (e.getAttribute('w:instr') ?? '')));
      // text bez výsledkov polí (číslo strany)
      const lines = [...x.getElementsByTagName('w:p')].map((p) => {
        let t = '';
        let inField = 0;
        for (const r of p.getElementsByTagName('*')) {
          if (r.tagName === 'w:fldChar') {
            const tp = att(r, 'w:fldCharType');
            if (tp === 'begin') inField++;
            else if (tp === 'end') inField = Math.max(0, inField - 1);
          } else if (r.tagName === 'w:t' && !inField && !r.closest('w\\:fldSimple') && r.parentElement?.parentElement?.tagName !== 'w:fldSimple') t += r.textContent;
          else if (r.tagName === 'w:tab' && !inField) t += '   ';
        }
        return t.trim();
      });
      let text = lines.filter(Boolean).join('\n');
      if (hasPage) text = text.replace(/\s*(Strana|Page|Stránka|Seite)\s*(z|of|von)?\s*$/i, '').trim();
      return { text, page: hasPage };
    };
    const hd = await hf('w:headerReference');
    const ft = await hf('w:footerReference');
    page.header = hd.text;
    page.footer = ft.text;
    page.pageNumbers = hd.page || ft.page;
  }
  return { html: html || '<p></p>', page };
}

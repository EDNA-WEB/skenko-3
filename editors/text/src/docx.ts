// Prevod dokumentu z editora (ProseMirror JSON) do skutočného .docx
import {
  AlignmentType,
  BorderStyle,
  CommentRangeEnd,
  CommentRangeStart,
  CommentReference,
  Textbox,
  Document,
  ExternalHyperlink,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  LineRuleType,
  Packer,
  PageBreak,
  PageNumber,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import type { PageSettings } from './page';
import { PAGE_SIZES } from './page';

type J = { type: string; attrs?: any; content?: J[]; text?: string; marks?: { type: string; attrs?: any }[] };

const cmTw = (cm: number) => Math.round(cm * 567);
const hex = (c?: string | null) => {
  if (!c) return undefined;
  if (c.startsWith('#')) return c.slice(1).padEnd(6, '0').slice(0, 6).toUpperCase();
  const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (m) return [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase();
  return undefined;
};
const ptFrom = (s?: string | null) => {
  if (!s) return undefined;
  const n = parseFloat(s);
  if (isNaN(n)) return undefined;
  return s.endsWith('px') ? n * 0.75 : n;
};

const UL: Record<string, (typeof UnderlineType)[keyof typeof UnderlineType]> = {
  double: UnderlineType.DOUBLE,
  thick: UnderlineType.THICK,
  dotted: UnderlineType.DOTTED,
  dashed: UnderlineType.DASH,
  wavy: UnderlineType.WAVE,
};

// komentáre k textu (značka „comment“ v editore) → komentáre Wordu
let comments: { id: number; text: string }[] = [];

function runs(nodes: J[] | undefined, base: any = {}): any[] {
  const out: any[] = [];
  for (const n of nodes ?? []) {
    if (n.type === 'hardBreak') {
      out.push(new TextRun({ break: 1 }));
      continue;
    }
    if (n.type === 'image') {
      const r = imageRun(n);
      if (r) out.push(r);
      continue;
    }
    if (n.type !== 'text') continue;
    const o: any = { text: n.text ?? '', ...base };
    let link: string | null = null;
    for (const m of n.marks ?? []) {
      const a = m.attrs ?? {};
      switch (m.type) {
        case 'bold':
          o.bold = true;
          break;
        case 'italic':
          o.italics = true;
          break;
        case 'underline':
          o.underline = { type: UnderlineType.SINGLE };
          break;
        case 'strike':
          o.strike = true;
          break;
        case 'subscript':
          o.subScript = true;
          break;
        case 'superscript':
          o.superScript = true;
          break;
        case 'highlight':
          if (a.color) o.shading = { type: ShadingType.CLEAR, color: 'auto', fill: hex(a.color) };
          else o.highlight = 'yellow';
          break;
        case 'link':
          link = a.href;
          break;
        case 'textStyle':
          if (a.fontFamily) o.font = a.fontFamily.replace(/["']/g, '').split(',')[0].trim();
          if (a.fontSize) {
            const p = ptFrom(a.fontSize);
            if (p) o.size = Math.round(p * 2);
          }
          if (a.color) o.color = hex(a.color);
          if (a.backgroundColor) o.shading = { type: ShadingType.CLEAR, color: 'auto', fill: hex(a.backgroundColor) };
          if (a.ulStyle) o.underline = { type: UL[a.ulStyle] ?? UnderlineType.SINGLE };
          if (a.dstrike) o.doubleStrike = true;
          if (a.caps === 'small-caps') o.smallCaps = true;
          if (a.upper) o.allCaps = true;
          if (a.hidden) o.vanish = true;
          if (a.spacing) o.characterSpacing = Math.round(parseFloat(a.spacing) * 20);
          break;
      }
    }
    const cm = (n.marks ?? []).find((m) => m.type === 'comment');
    let cid = -1;
    if (cm) {
      const prev = comments[comments.length - 1];
      // susedné kúsky toho istého komentára spojíme do jedného
      if (prev && prev.text === (cm.attrs?.text ?? '') && (out as any).__lastComment === prev.id) {
        out.splice(out.length - 2, 2);
        cid = prev.id;
      } else {
        cid = comments.length;
        comments.push({ id: cid, text: cm.attrs?.text ?? '' });
        out.push(new CommentRangeStart(cid));
      }
    }
    if (link) out.push(new ExternalHyperlink({ link, children: [new TextRun({ ...o, style: 'Hyperlink' })] }));
    else out.push(new TextRun(o));
    if (cid >= 0) {
      out.push(new CommentRangeEnd(cid), new TextRun({ children: [new CommentReference(cid)] }));
      (out as any).__lastComment = cid;
    } else (out as any).__lastComment = -1;
  }
  return out;
}

/** Rozmery PNG, JPEG alebo GIF z hlavičky súboru. */
function imageSize(b: Uint8Array): { w: number; h: number } | null {
  if (b[0] === 0x89 && b[1] === 0x50) return { w: (b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19], h: (b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23] };
  if (b[0] === 0x47 && b[1] === 0x49) return { w: b[6] | (b[7] << 8), h: b[8] | (b[9] << 8) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const mk = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
      if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
      i += 2 + len;
    }
  }
  return null;
}

function imageRun(n: J) {
  const src: string = n.attrs?.src ?? '';
  const m = src.match(/^data:image\/(png|jpe?g|gif);base64,(.*)$/);
  if (!m) return null;
  const type = m[1] === 'png' ? 'png' : m[1] === 'gif' ? 'gif' : 'jpg';
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  // skutočný pomer strán obrázka – inak by sa v .docx zdeformoval
  const nat = imageSize(bytes);
  const w0 = n.attrs?.width ? parseInt(n.attrs.width) : Math.min(nat?.w ?? 400, 600);
  const h0 = n.attrs?.height ? parseInt(n.attrs.height) : nat ? Math.round((w0 * nat.h) / nat.w) : Math.round(w0 * 0.66);
  const k = w0 > 600 ? 600 / w0 : 1;
  const w = Math.round(w0 * k),
    h = Math.round(h0 * k);
  return new ImageRun({ type: type as any, data: bytes, transformation: { width: w, height: h } });
}

const ALIGN: Record<string, any> = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
};

function paraOpts(a: any = {}) {
  const o: any = {};
  if (a.textAlign && ALIGN[a.textAlign]) o.alignment = ALIGN[a.textAlign];
  const sp: any = {};
  if (a.spaceBefore != null) sp.before = Math.round(a.spaceBefore * 20);
  if (a.spaceAfter != null) sp.after = Math.round(a.spaceAfter * 20);
  if (a.lineHeight) {
    sp.line = Math.round(parseFloat(a.lineHeight) * 240);
    sp.lineRule = LineRuleType.AUTO;
  }
  if (Object.keys(sp).length) o.spacing = sp;
  const ind: any = {};
  if (a.indentLeft) ind.left = cmTw(a.indentLeft);
  if (a.indentRight) ind.right = cmTw(a.indentRight);
  if (a.firstLine > 0) ind.firstLine = cmTw(a.firstLine);
  if (a.firstLine < 0) {
    ind.hanging = cmTw(-a.firstLine);
    ind.left = (ind.left ?? 0) + cmTw(-a.firstLine);
  }
  if (Object.keys(ind).length) o.indent = ind;
  if (a.shade) o.shading = { type: ShadingType.CLEAR, color: 'auto', fill: hex(a.shade) };
  if (a.border) {
    const b = { style: BorderStyle.SINGLE, size: 6, color: '7F7F7F', space: 4 };
    o.border = { top: b, bottom: b, left: b, right: b };
  }
  if (a.pStyle === 'title') o.style = 'Title';
  if (a.pStyle === 'subtitle') o.style = 'Subtitle';
  if (a.pStyle === 'nospacing') o.style = 'NoSpacing';
  return o;
}

const BULLETS: Record<string, string> = { disc: '•', circle: '○', square: '■', arrow: '➤', check: '✓', dash: '–' };
const NUMS: Record<string, [any, string]> = {
  decimal: [LevelFormat.DECIMAL, '%1.'],
  'decimal-paren': [LevelFormat.DECIMAL, '%1)'],
  'lower-alpha': [LevelFormat.LOWER_LETTER, '%1)'],
  'upper-roman': [LevelFormat.UPPER_ROMAN, '%1.'],
  'upper-alpha': [LevelFormat.UPPER_LETTER, '%1.'],
  'lower-roman': [LevelFormat.LOWER_ROMAN, '%1.'],
};

export async function toDocx(doc: J, page: PageSettings, title: string): Promise<string> {
  const numbering: any[] = [];
  let listId = 0;

  function blocks(nodes: J[] | undefined, ctx: { list?: string; level?: number; quote?: boolean } = {}): any[] {
    const out: any[] = [];
    for (const n of nodes ?? []) {
      const a = n.attrs ?? {};
      switch (n.type) {
        case 'paragraph': {
          const o: any = { ...paraOpts(a), children: runs(n.content) };
          if (ctx.list) o.numbering = { reference: ctx.list, level: ctx.level ?? 0 };
          if (ctx.quote) {
            o.indent = { left: 720 };
            o.border = { left: { style: BorderStyle.SINGLE, size: 18, color: 'C9CED6', space: 8 } };
            o.children = runs(n.content, { italics: true, color: '4B5058' });
          }
          out.push(new Paragraph(o));
          break;
        }
        case 'heading': {
          const lv = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4][(a.level ?? 1) - 1];
          out.push(new Paragraph({ ...paraOpts(a), heading: lv, children: runs(n.content) }));
          break;
        }
        case 'bulletList':
        case 'orderedList': {
          const ref = `list${listId++}`;
          if (n.type === 'bulletList') {
            const ch = BULLETS[a.listStyle] ?? '•';
            numbering.push({
              reference: ref,
              levels: [0, 1, 2, 3].map((l) => ({
                level: l,
                format: LevelFormat.BULLET,
                text: l === 0 ? ch : l === 1 ? '○' : '▪',
                alignment: AlignmentType.LEFT,
                style: { paragraph: { indent: { left: 720 * (l + 1), hanging: 360 } } },
              })),
            });
          } else {
            const [fmt, txt] = NUMS[a.numStyle] ?? NUMS.decimal;
            numbering.push({
              reference: ref,
              levels: [0, 1, 2, 3].map((l) => ({
                level: l,
                format: l === 0 ? fmt : l === 1 ? LevelFormat.LOWER_LETTER : LevelFormat.LOWER_ROMAN,
                text: l === 0 ? txt.replace('%1', `%${l + 1}`) : `%${l + 1}.`,
                start: l === 0 ? a.start ?? 1 : 1,
                alignment: AlignmentType.LEFT,
                style: { paragraph: { indent: { left: 720 * (l + 1), hanging: 360 } } },
              })),
            });
          }
          for (const li of n.content ?? []) {
            for (const c of li.content ?? []) {
              if (c.type === 'bulletList' || c.type === 'orderedList') out.push(...blocks([c], { level: (ctx.level ?? 0) + 1 }));
              else out.push(...blocks([c], { list: ref, level: ctx.level ?? 0 }));
            }
          }
          break;
        }
        case 'taskList':
          for (const li of n.content ?? []) {
            const mark = li.attrs?.checked ? '☑ ' : '☐ ';
            for (const c of li.content ?? []) {
              if (c.type === 'paragraph') out.push(new Paragraph({ ...paraOpts(c.attrs), children: [new TextRun(mark), ...runs(c.content)] }));
              else out.push(...blocks([c]));
            }
          }
          break;
        case 'blockquote':
          out.push(...blocks(n.content, { ...ctx, quote: true }));
          break;
        case 'codeBlock':
          out.push(
            new Paragraph({
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F3F4F6' },
              children: runs(n.content, { font: 'Courier New', size: 20 }),
            }),
          );
          break;
        case 'horizontalRule':
          out.push(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'A0A4AB', space: 1 } }, children: [] }));
          break;
        case 'pageBreak':
          out.push(new Paragraph({ children: [new PageBreak()] }));
          break;
        case 'image': {
          const r = imageRun(n);
          if (r) out.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [r] }));
          break;
        }
        case 'textBox': {
          const inner = blocks(n.content);
          out.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [new TableRow({ children: [new TableCell({ children: inner.length ? inner : [new Paragraph('')], margins: { top: 120, bottom: 120, left: 160, right: 160 } })] })],
            }),
          );
          break;
        }
        case 'table': {
          const rows = (n.content ?? []).map((r, ri) =>
            new TableRow({
              tableHeader: ri === 0 && (r.content ?? []).some((c) => c.type === 'tableHeader'),
              children: (r.content ?? []).map((c) => {
                const ca = c.attrs ?? {};
                const kids = blocks(c.content).map((p) => p);
                return new TableCell({
                  columnSpan: ca.colspan > 1 ? ca.colspan : undefined,
                  rowSpan: ca.rowspan > 1 ? ca.rowspan : undefined,
                  shading: ca.bg ? { type: ShadingType.CLEAR, color: 'auto', fill: hex(ca.bg) } : c.type === 'tableHeader' ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F2F4F7' } : undefined,
                  margins: { top: 60, bottom: 60, left: 100, right: 100 },
                  children: kids.length ? kids : [new Paragraph('')],
                });
              }),
            }),
          );
          if (rows.length) out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
          out.push(new Paragraph(''));
          break;
        }
        default:
          if (n.content) out.push(...blocks(n.content, ctx));
      }
    }
    return out;
  }

  comments = [];
  const children = blocks(doc.content);
  const size = PAGE_SIZES[page.size] ?? PAGE_SIZES.A4;
  const land = page.orientation === 'landscape';
  const hdr = page.header?.trim();
  const ftr = page.footer?.trim();
  const footerKids: any[] = [];
  if (ftr) footerKids.push(new TextRun(ftr + (page.pageNumbers ? '   ' : '')));
  if (page.pageNumbers) footerKids.push(new TextRun({ children: ['Strana ', PageNumber.CURRENT, ' z ', PageNumber.TOTAL_PAGES] }));
  const pb = page.border ? { style: BorderStyle.SINGLE, size: 8, color: '7F7F7F', space: 24 } : undefined;

  const d = new Document({
    background: page.color ? { color: hex(page.color) } : undefined,
    comments: comments.length ? { children: comments.map((c) => ({ id: c.id, author: 'SCANKO', initials: 'SK', date: new Date(), children: [new Paragraph(c.text || ' ')] })) } : undefined,
    creator: 'SCANKO Text',
    title,
    description: 'Developed by Matúš Bereš',
    styles: {
      default: { document: { run: { font: page.defaultFont || 'Calibri', size: Math.round((page.defaultSize || 11) * 2) }, paragraph: { spacing: { after: 160, line: 276, lineRule: LineRuleType.AUTO } } } },
      paragraphStyles: [
        { id: 'Title', name: 'Title', basedOn: 'Normal', next: 'Normal', run: { font: 'Cambria', size: 52, color: '1F3864' }, paragraph: { spacing: { after: 120 } } },
        { id: 'Subtitle', name: 'Subtitle', basedOn: 'Normal', next: 'Normal', run: { color: '5B6B85', size: 24 }, paragraph: { spacing: { after: 160 } } },
        { id: 'NoSpacing', name: 'No Spacing', basedOn: 'Normal', next: 'NoSpacing', paragraph: { spacing: { after: 0, line: 240, lineRule: LineRuleType.AUTO } } },
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', run: { font: 'Cambria', size: 32, color: '2F5496' }, paragraph: { spacing: { before: 240, after: 80 } } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', run: { font: 'Cambria', size: 26, color: '2F5496' }, paragraph: { spacing: { before: 200, after: 60 } } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', run: { font: 'Cambria', size: 24, color: '1F3763' }, paragraph: { spacing: { before: 160, after: 40 } } },
      ],
    },
    numbering: { config: numbering },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: convertMillimetersToTwip(land ? size.h : size.w),
              height: convertMillimetersToTwip(land ? size.w : size.h),
              orientation: land ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: { top: cmTw(page.margins.top), bottom: cmTw(page.margins.bottom), left: cmTw(page.margins.left), right: cmTw(page.margins.right) },
            borders: pb ? { pageBorderTop: pb, pageBorderBottom: pb, pageBorderLeft: pb, pageBorderRight: pb } : undefined,
          },
          column: page.columns > 1 ? { count: page.columns, space: 708 } : undefined,
        },
        headers:
          hdr || page.watermark
            ? {
                default: new Header({
                  children: [
                    new Paragraph({ alignment: AlignmentType.RIGHT, children: hdr ? [new TextRun({ text: hdr, color: '6B7079', size: 18 })] : [] }),
                    ...(page.watermark ? [watermark(page.watermark, land ? size.h : size.w)] : []),
                  ],
                }),
              }
            : undefined,
        footers: footerKids.length
          ? { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: footerKids.map((r) => r) })] }) }
          : undefined,
        children: children.length ? children : [new Paragraph('')],
      },
    ],
  });
  return Packer.toBase64String(d);
}

/** Vodoznak – šikmý svetlosivý text cez stred každej strany (v hlavičke, za textom). */
function watermark(text: string, pageWmm: number) {
  const len = Math.max(4, text.length);
  const pt = Math.min(90, Math.round(((pageWmm * 2.2) / len) * 1.6));
  return new Paragraph({
    children: [
      new Textbox({
        style: { position: 'absolute', width: `${Math.round(pageWmm * 1.1)}mm`, height: `${Math.round(pt * 1.5)}pt`, rotation: -45, zIndex: -1, positionHorizontal: 'center', positionHorizontalRelative: 'page', positionVertical: 'center', positionVerticalRelative: 'page', wrapStyle: 'none' } as any,
        children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text, size: pt * 2, bold: true, color: 'D9D9D9' })] })],
      }) as any,
    ],
  });
}
